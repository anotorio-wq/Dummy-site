# internal-api.md — Internal API Patterns Reference

> Load this file when building APIs that communicate between Proveli internal apps or services.
> These patterns are for server-to-server communication — not user-facing APIs.

---

## OVERVIEW

Internal APIs connect Proveli micro apps to each other (e.g. Hub calling Inventory, CRM calling the notification service). They must be:
- **Authenticated** — only trusted services can call them
- **Identifiable** — every request carries a service identity
- **Traceable** — request IDs propagate across services for debugging
- **Rate limited** — separately from user-facing limits

Never expose internal API routes publicly without authentication. Never use Clerk user auth for service-to-service calls.

---

## API KEY AUTHENTICATION

### Key structure

```
Format:  {prefix}_{environment}_{random}
Example: proveli_live_a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6
         proveli_test_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

Prefix:  always "proveli" — identifies key origin
Env:     "live" or "test"
Random:  32 random bytes, hex or base58 encoded
```

### Generating and storing keys

```typescript
// lib/api-keys.ts
import crypto from 'crypto';

export function generateApiKey(env: 'live' | 'test' = 'live'): {
  raw: string;      // shown once to the service owner — never stored
  hashed: string;   // stored in DB — bcrypt or SHA-256
  prefix: string;   // stored in DB for lookup — first 12 chars
} {
  const random = crypto.randomBytes(32).toString('hex');
  const raw = `proveli_${env}_${random}`;
  const hashed = crypto.createHash('sha256').update(raw).digest('hex');
  const prefix = raw.slice(0, 16); // "proveli_live_a1b2" — enough to identify, not enough to reconstruct

  return { raw, hashed, prefix };
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

export function verifyApiKey(rawKey: string, storedHash: string): boolean {
  const hash = hashApiKey(rawKey);
  // Constant-time comparison prevents timing attacks
  return crypto.timingSafeEqual(
    Buffer.from(hash, 'hex'),
    Buffer.from(storedHash, 'hex')
  );
}
```

### API key model

```prisma
model ApiKey {
  id          String    @id @default(cuid())
  name        String                         // e.g. "Inventory Service", "CRM App"
  prefix      String    @unique              // first 16 chars — for lookup
  hashedKey   String    @unique              // SHA-256 hash — never store raw
  serviceId   String                         // which service this key belongs to
  scopes      String[]                       // what this key can do: ["read:inventory", "write:transfers"]
  lastUsedAt  DateTime?
  expiresAt   DateTime?
  revokedAt   DateTime?
  createdAt   DateTime  @default(now())

  @@index([prefix])   // fast lookup by prefix
  @@index([serviceId])
}
```

### Middleware for internal API routes

```typescript
// lib/internal-auth.ts
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { verifyApiKey } from '@/lib/api-keys';

export interface ServiceContext {
  serviceId: string;
  name: string;
  scopes: string[];
  keyId: string;
}

export async function authenticateService(
  req: NextRequest,
  requiredScope?: string
): Promise<{ context: ServiceContext } | { error: NextResponse }> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return {
      error: NextResponse.json({ error: 'Missing authorization header' }, { status: 401 }),
    };
  }

  const rawKey = authHeader.slice(7);

  // Extract prefix for DB lookup (avoids full table scan)
  const prefix = rawKey.slice(0, 16);

  const keyRecord = await prisma.apiKey.findUnique({
    where: { prefix },
    select: {
      id: true,
      hashedKey: true,
      serviceId: true,
      name: true,
      scopes: true,
      revokedAt: true,
      expiresAt: true,
    },
  });

  if (!keyRecord) {
    return { error: NextResponse.json({ error: 'Invalid API key' }, { status: 401 }) };
  }

  if (keyRecord.revokedAt) {
    return { error: NextResponse.json({ error: 'API key revoked' }, { status: 401 }) };
  }

  if (keyRecord.expiresAt && keyRecord.expiresAt < new Date()) {
    return { error: NextResponse.json({ error: 'API key expired' }, { status: 401 }) };
  }

  if (!verifyApiKey(rawKey, keyRecord.hashedKey)) {
    return { error: NextResponse.json({ error: 'Invalid API key' }, { status: 401 }) };
  }

  // Check scope if required
  if (requiredScope && !keyRecord.scopes.includes(requiredScope)) {
    return {
      error: NextResponse.json(
        { error: `Insufficient scope — requires: ${requiredScope}` },
        { status: 403 }
      ),
    };
  }

  // Update last used (fire and forget — don't await)
  prisma.apiKey.update({
    where: { id: keyRecord.id },
    data: { lastUsedAt: new Date() },
  }).catch(() => {}); // non-critical, never let it fail the request

  return {
    context: {
      serviceId: keyRecord.serviceId,
      name: keyRecord.name,
      scopes: keyRecord.scopes,
      keyId: keyRecord.id,
    },
  };
}
```

---

## INTERNAL API ROUTE PATTERN

```typescript
// app/api/internal/inventory/route.ts
// This route is only callable by other Proveli services with a valid API key

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateService } from '@/lib/internal-auth';
import { serviceLimit } from '@/lib/ratelimit';
import { prisma } from '@/lib/prisma';
import { generateRequestId } from '@/lib/request-id';

const QuerySchema = z.object({
  organizationId: z.string(),
  productId: z.string().optional(),
});

export async function GET(req: NextRequest) {
  // 1. Authenticate service — required scope
  const auth = await authenticateService(req, 'read:inventory');
  if ('error' in auth) return auth.error;

  const { context } = auth;

  // 2. Rate limit per service
  const { success } = await serviceLimit(context.serviceId);
  if (!success) {
    return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
  }

  // 3. Validate and trace
  const requestId = req.headers.get('x-request-id') ?? generateRequestId();
  const { searchParams } = new URL(req.url);

  const parsed = QuerySchema.safeParse({
    organizationId: searchParams.get('organizationId'),
    productId: searchParams.get('productId'),
  });

  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid params', issues: parsed.error.issues }, { status: 400 });
  }

  // 4. Business logic
  try {
    const inventory = await prisma.inventory.findMany({
      where: {
        organizationId: parsed.data.organizationId,
        ...(parsed.data.productId && { productId: parsed.data.productId }),
      },
      select: { productId: true, quantity: true, locationId: true, updatedAt: true },
    });

    return NextResponse.json(
      { data: inventory, requestId },
      {
        headers: {
          'X-Request-ID': requestId,
          'X-Service-Name': 'inventory-service',
        },
      }
    );
  } catch (error) {
    console.error(`[internal/inventory GET] requestId=${requestId}`, error);
    return NextResponse.json({ error: 'Internal error', requestId }, { status: 500 });
  }
}
```

---

## REQUEST TRACING

Every internal request must carry a request ID for cross-service debugging.

```typescript
// lib/request-id.ts
import crypto from 'crypto';

export function generateRequestId(): string {
  return `req_${crypto.randomBytes(8).toString('hex')}`;
}

// When calling another internal service — pass the request ID forward
export async function callInternalService<T>(
  url: string,
  options: RequestInit,
  parentRequestId?: string
): Promise<T> {
  const requestId = parentRequestId ?? generateRequestId();

  const res = await fetch(url, {
    ...options,
    headers: {
      ...options.headers,
      'Authorization': `Bearer ${process.env.INTERNAL_API_KEY}`,
      'X-Request-ID': requestId,
      'X-Service-Name': process.env.SERVICE_NAME ?? 'unknown',
      'Content-Type': 'application/json',
    },
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(`Internal service call failed: ${err.error} (requestId: ${requestId})`);
  }

  return res.json() as Promise<T>;
}
```

---

## HMAC REQUEST SIGNING (high-security paths)

For write operations or sensitive reads, add HMAC signing on top of API key auth.
This proves the request body hasn't been tampered with in transit.

```typescript
// lib/hmac.ts
import crypto from 'crypto';

export function signRequest(body: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(body)
    .digest('hex');
}

export function verifySignature(body: string, signature: string, secret: string): boolean {
  const expected = signRequest(body, secret);
  return crypto.timingSafeEqual(
    Buffer.from(signature, 'hex'),
    Buffer.from(expected, 'hex')
  );
}

// Calling service — sign the request body
const body = JSON.stringify(payload);
const signature = signRequest(body, process.env.SHARED_HMAC_SECRET!);

await fetch('/api/internal/transfers', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${process.env.INTERNAL_API_KEY}`,
    'X-Signature': signature,
    'X-Timestamp': Date.now().toString(), // include timestamp to prevent replay attacks
    'Content-Type': 'application/json',
  },
  body,
});

// Receiving service — verify signature
export async function POST(req: NextRequest) {
  const auth = await authenticateService(req, 'write:transfers');
  if ('error' in auth) return auth.error;

  const body = await req.text(); // read as text for signature verification
  const signature = req.headers.get('x-signature') ?? '';
  const timestamp = parseInt(req.headers.get('x-timestamp') ?? '0');

  // Reject requests older than 5 minutes (replay attack prevention)
  if (Date.now() - timestamp > 5 * 60 * 1000) {
    return NextResponse.json({ error: 'Request expired' }, { status: 401 });
  }

  if (!verifySignature(body, signature, process.env.SHARED_HMAC_SECRET!)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  const parsed = TransferSchema.safeParse(JSON.parse(body));
  // ...
}
```

---

## INTERNAL API CONVENTIONS

### URL structure
```
/api/internal/{resource}          → collection operations
/api/internal/{resource}/{id}     → single resource operations
/api/internal/{service}/{action}  → RPC-style for complex operations
```

### Standard headers
```
Authorization: Bearer {api_key}    → required on all requests
X-Request-ID: req_{hex}            → trace requests across services
X-Service-Name: {service_name}     → identifies calling service
X-Timestamp: {unix_ms}             → required when HMAC signing
X-Signature: {hmac_hex}            → required for write operations
```

### Standard response envelope
```typescript
// Success
{ data: T, requestId: string }

// Error
{ error: string, requestId: string, code?: string }

// Paginated
{ data: T[], total: number, page: number, limit: number, requestId: string }
```

---

## ENVIRONMENT VARIABLES

```env
# Internal service authentication
INTERNAL_API_KEY=proveli_live_xxxxx...        # this app's key to call other services
INTERNAL_HMAC_SECRET=xxxxx...                 # shared HMAC secret for request signing
SERVICE_NAME=inventory-service                # this app's identity
INTERNAL_SERVICE_IPS=1.2.3.4,5.6.7.8         # IP allowlist for internal callers

# Per-service API keys (keys that other services use to call THIS app)
# Store these in DB via ApiKey model — not env vars
# Only store the ADMIN key for provisioning new service keys in env:
INTERNAL_ADMIN_API_KEY=proveli_live_xxxxx...  # used to create/revoke service keys
```

---

## SECURITY CHECKLIST FOR INTERNAL APIS

```
✓ Route is under /api/internal/ — separate from user-facing /api/
✓ authenticateService() called first in every handler
✓ Scope checked — principle of least privilege
✓ Rate limited per serviceId — separately from user limits
✓ Request ID propagated in response headers
✓ HMAC signing used for all write operations
✓ IP allowlist enforced in Vercel Firewall rules
✓ API keys hashed in DB — raw key shown only once at creation
✓ Timestamp checked on HMAC-signed requests (replay prevention)
✓ Service keys rotated on any suspected compromise
✓ lastUsedAt updated — enables detection of stale/compromised keys
```
