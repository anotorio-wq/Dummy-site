# security.md — Security Patterns Reference

> Load this file when working on auth flows, rate limiting, file uploads, webhooks, Vercel Firewall, or multi-tenancy.
> For service-to-service auth, see `docs/ai/internal-api.md`.

---

## AUTH RULES

```
server-side:  auth() before EVERY data operation — no exceptions
client-side:  useUser() / useAuth() for UI state ONLY — never gate data here
multi-tenant: read orgId from auth() — never trust client-supplied orgId
admin:        check publicMetadata.role === 'admin' AND email in allowlist
```

---

## RATE LIMITING — VERCEL KV (default)

Use Vercel KV for rate limiting. No Upstash needed unless Vercel KV is unavailable.

```typescript
// lib/ratelimit.ts
import { kv } from '@vercel/kv';

interface RateLimitResult {
  success: boolean;
  remaining: number;
  reset: number;
}

async function rateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const now = Math.floor(Date.now() / 1000);
  const window = Math.floor(now / windowSeconds);
  const kvKey = `rl:${key}:${window}`;

  const count = await kv.incr(kvKey);
  if (count === 1) {
    // Set expiry on first request in window
    await kv.expire(kvKey, windowSeconds + 1);
  }

  return {
    success: count <= limit,
    remaining: Math.max(0, limit - count),
    reset: (window + 1) * windowSeconds,
  };
}

// Standard endpoints — 10 req / 10 sec per user
export async function standardLimit(userId: string): Promise<RateLimitResult> {
  return rateLimit(`standard:${userId}`, 10, 10);
}

// Auth endpoints — 5 req / 60 sec per IP (stricter)
export async function authLimit(ip: string): Promise<RateLimitResult> {
  return rateLimit(`auth:${ip}`, 5, 60);
}

// File uploads — 20 req / hour per user
export async function uploadLimit(userId: string): Promise<RateLimitResult> {
  return rateLimit(`upload:${userId}`, 20, 3600);
}

// Internal API — 100 req / 10 sec per service
export async function serviceLimit(serviceId: string): Promise<RateLimitResult> {
  return rateLimit(`service:${serviceId}`, 100, 10);
}
```

### Using rate limits in Route Handlers

```typescript
import { standardLimit } from '@/lib/ratelimit';
import { headers } from 'next/headers';

export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { success, remaining } = await standardLimit(userId);
  if (!success) {
    return NextResponse.json(
      { error: 'Too many requests' },
      {
        status: 429,
        headers: { 'X-RateLimit-Remaining': '0', 'Retry-After': '10' },
      }
    );
  }
  // ...
}
```

### Middleware-based rate limiting (Edge, no DB needed)

For simple cases, use Vercel's built-in middleware rate limiting:

```typescript
// middleware.ts — add to existing Clerk middleware
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Simple in-memory rate limit for Edge (resets per edge node restart)
// Use KV approach above for persistent, distributed rate limiting
const rateLimitMap = new Map<string, { count: number; reset: number }>();

function edgeRateLimit(ip: string, limit = 30, windowMs = 60_000): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  if (!entry || now > entry.reset) {
    rateLimitMap.set(ip, { count: 1, reset: now + windowMs });
    return true;
  }

  if (entry.count >= limit) return false;
  entry.count++;
  return true;
}
```

---

## VERCEL FIREWALL

### Default configuration (always enabled)

Vercel's default firewall rules block:
- Known malicious IPs and botnets
- Common exploit patterns (SQLi, XSS attempts in headers)
- Credential stuffing patterns

**Never disable the default firewall.** Enable it in Vercel project settings → Firewall.

### Custom firewall rules to add for every app

Add these in Vercel dashboard → Firewall → Custom Rules:

```
Rule 1 — Block non-browser API access without user-agent
  Condition: path starts with /api/ AND user-agent is empty
  Action: Block

Rule 2 — Challenge suspicious auth patterns
  Condition: path starts with /api/auth/ AND rate > 10/min per IP
  Action: Challenge (Vercel managed challenge)

Rule 3 — Block common scanner paths
  Condition: path matches /.env OR /wp-admin OR /phpMyAdmin
  Action: Block (404)

Rule 4 — Allow internal service IPs on /api/internal/
  Condition: path starts with /api/internal/ AND IP NOT IN [allowlist]
  Action: Block
```

### IP allowlisting for internal APIs

```typescript
// lib/ip-allowlist.ts
const INTERNAL_SERVICE_IPS = (process.env.INTERNAL_SERVICE_IPS ?? '')
  .split(',')
  .map(ip => ip.trim())
  .filter(Boolean);

export function isAllowedServiceIP(ip: string | null): boolean {
  if (!ip) return false;
  if (INTERNAL_SERVICE_IPS.length === 0) return false; // fail closed
  return INTERNAL_SERVICE_IPS.includes(ip);
}

// Usage in internal API route:
export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0] ?? null;
  if (!isAllowedServiceIP(ip)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  // ...
}
```

---

## FILE UPLOAD VALIDATION — VERCEL BLOB

### Config (shared server + client)

```typescript
// lib/upload-config.ts
export const IMAGE_TYPES = {
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/png':  [0x89, 0x50, 0x4e, 0x47],
  'image/webp': [0x52, 0x49, 0x46, 0x46],
  'image/gif':  [0x47, 0x49, 0x46, 0x38],
  'image/svg+xml': null, // text-based, no magic bytes
} as const;

export const DOCUMENT_TYPES = {
  'application/pdf': [0x25, 0x50, 0x44, 0x46],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    [0x50, 0x4b, 0x03, 0x04],
  'text/csv':   null,
  'text/plain': null,
} as const;

export const UPLOAD_LIMITS = {
  image:    { maxSizeBytes: 5 * 1024 * 1024,  maxSizeMB: 5,  allowedTypes: Object.keys(IMAGE_TYPES) },
  document: { maxSizeBytes: 20 * 1024 * 1024, maxSizeMB: 20, allowedTypes: Object.keys(DOCUMENT_TYPES) },
  avatar:   { maxSizeBytes: 2 * 1024 * 1024,  maxSizeMB: 2,  allowedTypes: ['image/jpeg', 'image/png', 'image/webp'] },
} as const;

export type UploadCategory = keyof typeof UPLOAD_LIMITS;

export async function validateMagicBytes(buffer: ArrayBuffer, mimeType: string): Promise<boolean> {
  const bytes = new Uint8Array(buffer.slice(0, 8));
  const allTypes = { ...IMAGE_TYPES, ...DOCUMENT_TYPES };
  const magicBytes = allTypes[mimeType as keyof typeof allTypes];
  if (magicBytes === null) return true;
  if (magicBytes === undefined) return false;
  return magicBytes.every((byte, i) => bytes[i] === byte);
}

export function sanitizeFilename(filename: string): string {
  return filename
    .replace(/[/\\?%*:|"<>]/g, '-')
    .replace(/\.\./g, '-')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .slice(0, 255);
}
```

### Upload Route Handler — Security Steps (in order)

```
1. auth()                    — always first
2. uploadLimit(userId)       — per-user rate limit via Vercel KV
3. validate query params     — Zod safeParse
4. read body as ArrayBuffer  — never trust client stream
5. validate file size        — buffer.byteLength, never Content-Length header
6. validate MIME type        — against allowedTypes allowlist
7. validate magic bytes      — server-side, never trust client Content-Type alone
8. sanitize filename         — strip path traversal and control chars
9. build org-scoped path     — {orgId}/{category}/{timestamp}-{uuid}.{ext}
10. put() to Vercel Blob     — server-side only, token never exposed to client
11. persist to ErrorLog DB   — enables ownership checks + audit trail
```

### Delete — Always verify ownership first

```typescript
const file = await prisma.uploadedFile.findFirst({
  where: { url: parsed.data.url, organizationId: orgId! },
});
if (!file) return NextResponse.json({ error: 'File not found' }, { status: 404 });
await del(parsed.data.url);
await prisma.uploadedFile.delete({ where: { id: file.id } });
```

---

## WEBHOOK SIGNATURE VERIFICATION

**Always verify before processing. Never skip.**

```typescript
// Clerk webhooks — Svix
const wh = new Webhook(process.env.CLERK_WEBHOOK_SECRET!);
try {
  event = wh.verify(body, {
    'svix-id': svix_id,
    'svix-timestamp': svix_timestamp,
    'svix-signature': svix_signature,
  }) as WebhookEvent;
} catch {
  return new NextResponse('Invalid signature', { status: 400 });
}
```

---

## MULTI-TENANCY IDOR PREVENTION

```typescript
// ✓ Always scope to org — read from auth(), never from client
const { orgId } = await auth();

// ✓ Every query includes orgId — ownership verified in DB
const record = await prisma.resource.findFirst({
  where: { id: resourceId, organizationId: orgId! },
});
if (!record) return NextResponse.json({ error: 'Not found' }, { status: 404 });

// ✗ Never trust client-supplied resourceId alone
const record = await prisma.resource.findFirst({
  where: { id: req.body.resourceId }, // IDOR vulnerability
});
```

---

## ENVIRONMENT VARIABLE RULES

```
✓ Server-only:    CLERK_SECRET_KEY, DATABASE_URL, BLOB_READ_WRITE_TOKEN
✓ Safe to expose: NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, NEXT_PUBLIC_APP_URL
✗ Never NEXT_PUBLIC_: API keys, DB URLs, blob tokens, webhook secrets
✗ Never hardcode: any secret or environment-varying URL
✗ Never commit:   .env.local, any .env with real values
✓ Always commit:  .env.example with all keys, no values
```
