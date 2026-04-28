# database.md — Database Patterns Reference

> Load this file when designing schemas, writing Prisma queries, handling migrations, or optimizing query performance.

---

## PRISMA CLIENT SINGLETON

```typescript
// lib/prisma.ts
import { PrismaClient } from '@prisma/client';
import { withAccelerate } from '@prisma/extension-accelerate';

const globalForPrisma = globalThis as unknown as {
  prisma: ReturnType<typeof createPrismaClient> | undefined;
};

function createPrismaClient() {
  return new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  }).$extends(withAccelerate());
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
```

---

## ENVIRONMENT VARIABLES

```env
DATABASE_URL="prisma://accelerate.prisma-data.net/?api_key=..."  # Accelerate (runtime)
DATABASE_URL_DIRECT="postgresql://user:pass@host/db?sslmode=require"  # Neon direct (migrations)
```

```prisma
datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")         // Accelerate URL — runtime
  directUrl = env("DATABASE_URL_DIRECT")  // Neon direct — migrations only
}
```

---

## SCHEMA DESIGN CHECKLIST

Every model must have:
- `String @id @default(cuid())` — cuid for IDs, never auto-increment integers
- `createdAt DateTime @default(now())`
- `updatedAt DateTime @updatedAt`
- `organizationId String` — on all multi-tenant models
- Indexes planned **before** writing the model — think queries first

```prisma
model Resource {
  id             String   @id @default(cuid())
  organizationId String
  name           String
  status         Status   @default(DRAFT)
  createdById    String
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  organization   Organization @relation(fields: [organizationId], references: [id], onDelete: Cascade)

  // Index every FK — prevents full table scan on relation queries
  @@index([organizationId])

  // Composite index matching the most common query: filtered list, sorted by date
  // Rule: put the equality filter columns first, range/sort columns last
  @@index([organizationId, status])
  @@index([organizationId, createdAt(sort: Desc)])

  // If you query by status alone across all orgs (e.g. admin dashboard):
  @@index([status, createdAt(sort: Desc)])
}

enum Status {
  DRAFT
  ACTIVE
  ARCHIVED
}
```

---

## INDEXING STRATEGY — READ THIS CAREFULLY

Poor indexes are the #1 cause of slow queries in production. Design indexes around your actual queries, not your schema shape.

### The Query-First Rule

Before writing a model, write the 3–5 most common queries it will serve. Then design indexes to match.

```
Query: "All active resources for org X, sorted newest first"
→ WHERE organizationId = X AND status = 'ACTIVE' ORDER BY createdAt DESC
→ Index: @@index([organizationId, status, createdAt(sort: Desc)])

Query: "Find resource by ID within an org" (ownership check)
→ WHERE id = X AND organizationId = Y
→ Index: @id already covers id; org-scoped lookup uses @@index([organizationId])

Query: "Search resources by name within an org"
→ WHERE organizationId = X AND name ILIKE '%search%'
→ Full-text search: consider @@index([organizationId]) + GIN index via raw migration
```

### Composite Index Column Order

**Rule: equality columns first, range/sort columns last.**

```
-- ✓ Correct — equality (organizationId, status) then range (createdAt)
@@index([organizationId, status, createdAt(sort: Desc)])

-- ✗ Wrong — range column in the middle breaks index use for status filter
@@index([organizationId, createdAt, status])
```

### Partial Indexes (via raw migration)

Use when only a subset of rows is ever queried. Smaller, faster than a full index.

```sql
-- Only index ACTIVE resources — ARCHIVED ones are never listed
CREATE INDEX idx_resources_active
  ON "Resource"("organizationId", "createdAt" DESC)
  WHERE status = 'ACTIVE';

-- Only index unprocessed jobs
CREATE INDEX idx_jobs_pending
  ON "Job"("createdAt")
  WHERE processed_at IS NULL;
```

Add these in a Prisma migration file directly:
```typescript
// prisma/migrations/TIMESTAMP_add_partial_indexes/migration.sql
CREATE INDEX CONCURRENTLY idx_resources_active
  ON "Resource"("organizationId", "createdAt" DESC)
  WHERE status = 'ACTIVE';
```

Use `CONCURRENTLY` in production — it builds the index without locking the table.

### What Always Needs an Index

| Column type | Index? | Why |
|-------------|--------|-----|
| Foreign keys | ✓ Always | Relation queries, cascade deletes |
| `organizationId` | ✓ Always | Every multi-tenant query filters by this |
| `userId` | ✓ Always | User-scoped queries |
| `status` / `type` enum | ✓ Usually | Common filter column |
| `createdAt` / `updatedAt` | ✓ Usually | Sort column in list views |
| `email` | ✓ Always (unique) | Lookup by email, uniqueness constraint |
| `externalId` / `clerkUserId` | ✓ Always (unique) | Cross-system lookups |
| Boolean flags (`isActive`, `isDeleted`) | ✗ Usually not | Low cardinality — full scan often faster |
| Free-text `name`/`description` | ✗ Usually not | Use full-text search instead |

### Indexes to Avoid

```
✗ Don't index every column "just in case" — indexes slow down writes
✗ Don't index low-cardinality boolean columns — query planner ignores them
✗ Don't add indexes without EXPLAIN ANALYZE confirming they're needed
✗ Don't create redundant indexes — (a, b) covers queries on (a) alone
```

---

## EXPLAIN ANALYZE — REQUIRED FOR COMPLEX QUERIES

Run this before shipping any non-trivial query. Never guess whether an index is used.

### How to run via Prisma

```typescript
// In a migration or seed file, or via prisma db execute:
const result = await prisma.$queryRaw`
  EXPLAIN ANALYZE
  SELECT * FROM "Resource"
  WHERE "organizationId" = 'org_123'
    AND "status" = 'ACTIVE'
  ORDER BY "createdAt" DESC
  LIMIT 20
`;
console.log(result);
```

### What to look for

```
✓ "Index Scan" or "Index Only Scan" — index is being used
✓ "Bitmap Index Scan" — index used for larger result sets
✗ "Seq Scan" on a large table — missing index, query will slow down at scale
✗ "Hash Join" on large tables — might need a better index
✗ rows= very different from actual rows — stale table statistics, run ANALYZE
```

### When to run ANALYZE (refresh statistics)

```sql
-- Run after bulk inserts or significant data changes
ANALYZE "Resource";

-- Or vacuum + analyze together
VACUUM ANALYZE "Resource";
```

---

## QUERY PATTERNS

### Always scope to org (IDOR prevention)
```typescript
const items = await prisma.resource.findMany({
  where: {
    organizationId: orgId, // never omit
    status: 'ACTIVE',
  },
  select: { id: true, name: true, createdAt: true }, // never select *
  orderBy: { createdAt: 'desc' },
  take: limit,   // always paginate
  skip: page * limit,
  cacheStrategy: { ttl: 60, swr: 30 }, // Prisma Accelerate caching
});
```

### Paginated list with total count (single round-trip)
```typescript
const [records, total] = await prisma.$transaction([
  prisma.resource.findMany({
    where: { organizationId: orgId },
    select: { id: true, name: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
    take: limit,
    skip: page * limit,
  }),
  prisma.resource.count({ where: { organizationId: orgId } }),
]);
```

### Transaction for multi-step writes (prevents partial failures)
```typescript
const result = await prisma.$transaction(async (tx) => {
  const order = await tx.order.create({ data: orderData });
  await tx.inventory.update({
    where: { productId: orderData.productId },
    data: { quantity: { decrement: orderData.quantity } },
  });
  return order;
});
```

### Prevent N+1 — always join, never query in a loop
```typescript
// ✓ One query with joins
const orders = await prisma.order.findMany({
  where: { organizationId: orgId },
  include: {
    customer: { select: { name: true, email: true } },
    items: { include: { product: { select: { name: true, price: true } } } },
  },
});

// ✗ N+1 — never do this
const orders = await prisma.order.findMany({ where: { organizationId: orgId } });
for (const order of orders) {
  order.customer = await prisma.customer.findUnique({ where: { id: order.customerId } });
}
```

### Cursor-based pagination (large datasets, infinite scroll)
```typescript
// More efficient than offset pagination for large tables
const items = await prisma.resource.findMany({
  where: { organizationId: orgId },
  take: limit + 1, // fetch one extra to determine hasNextPage
  cursor: cursor ? { id: cursor } : undefined,
  orderBy: { createdAt: 'desc' },
  select: { id: true, name: true, createdAt: true },
});

const hasNextPage = items.length > limit;
const results = hasNextPage ? items.slice(0, -1) : items;
const nextCursor = hasNextPage ? results[results.length - 1]?.id : null;
```

### Upsert (create or update in one query)
```typescript
const record = await prisma.userPreference.upsert({
  where: { userId_key: { userId, key: 'theme' } },
  create: { userId, key: 'theme', value: 'light' },
  update: { value: 'light' },
});
```

---

## PRISMA ACCELERATE CACHING

Use `cacheStrategy` on read-heavy queries to reduce DB load:

```typescript
// ttl: cache for N seconds before fetching fresh
// swr: serve stale data for N seconds while revalidating in background
const data = await prisma.product.findMany({
  where: { organizationId: orgId },
  cacheStrategy: { ttl: 300, swr: 60 },
});
```

| Data type | Recommended strategy |
|-----------|---------------------|
| Static reference data (categories, config) | `ttl: 3600` |
| Dashboard aggregates | `ttl: 300, swr: 60` |
| User-specific feeds | `ttl: 60, swr: 30` |
| Real-time / transactional data | No cacheStrategy |

---

## MIGRATION RULES

| Context | Command |
|---------|---------|
| Local development | `prisma migrate dev` |
| Production deploy | `prisma migrate deploy` — NEVER `dev` |
| After schema change | `prisma generate` |
| Add index without table lock | Use `CREATE INDEX CONCURRENTLY` in raw migration |

### Adding a partial or custom index via migration

```sql
-- prisma/migrations/TIMESTAMP_add_resource_partial_index/migration.sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS "idx_resources_active_org"
  ON "Resource"("organizationId", "createdAt" DESC)
  WHERE "status" = 'ACTIVE';
```

---

## NEON-SPECIFIC PATTERNS

### Branch per preview deployment
Neon + Vercel integration creates a DB branch per preview deployment automatically.
Each preview gets isolated data — no cross-contamination between PRs.

```
Production  → main branch  → DATABASE_URL_DIRECT (prod)
Preview     → pr-123 branch → auto-created by Neon integration
Local dev   → dev branch   → or local Postgres via Docker
```

### Connection behavior in serverless
- Always use Prisma Accelerate URL (`prisma://`) in production — raw Neon connections will exhaust under concurrent Lambda/Edge invocations
- `DATABASE_URL_DIRECT` is for migrations only — never use it at runtime in production
- Accelerate handles connection pooling automatically — no pgBouncer config needed

### Neon autoscaling
Neon scales compute down to zero when idle. The first query after idle has ~500ms cold start.
- Use Prisma Accelerate caching to absorb this on read-heavy paths
- For latency-sensitive paths, consider a lightweight ping on app startup

---

## ERROR LOG MODEL

Every app must have this model for the built-in error logging system:

```prisma
model ErrorLog {
  id             String    @id @default(cuid())
  organizationId String?   // null for unauthenticated errors
  userId         String?   // Clerk userId, null if not logged in
  type           ErrorType
  code           String?   // error code or name
  message        String
  stack          String?   // server errors only
  url            String    // page or API route where it occurred
  userAgent      String?
  metadata       Json?     // any extra context
  resolvedAt     DateTime?
  createdAt      DateTime  @default(now())

  @@index([organizationId, createdAt(sort: Desc)])
  @@index([type, createdAt(sort: Desc)])
  @@index([resolvedAt]) // for filtering unresolved errors
}

enum ErrorType {
  CLIENT   // browser/React errors
  SERVER   // API route / server action errors
  CRON     // background job errors
}
```

---

## UPLOADED FILE TRACKING

Always persist uploaded file metadata — enables ownership checks and audit trail:

```prisma
model UploadedFile {
  id             String         @id @default(cuid())
  organizationId String
  uploadedById   String
  url            String
  pathname       String
  filename       String
  contentType    String
  sizeBytes      Int
  category       UploadCategory
  createdAt      DateTime       @default(now())

  organization   Organization @relation(fields: [organizationId], references: [id], onDelete: Cascade)

  @@index([organizationId])
  @@index([organizationId, category])
  @@index([uploadedById])
}

enum UploadCategory {
  IMAGE
  DOCUMENT
  AVATAR
}
```

---

## AI AGENT MODELS

Add these to any app that enables AI features. See `docs/ai/ai-agents.md` for full context.

```prisma
// Ties a full agent conversation or workflow together
model AgentSession {
  id             String             @id @default(cuid())
  organizationId String
  userId         String
  provider       String             // 'claude' | 'gemini' | 'adk'
  status         AgentSessionStatus @default(ACTIVE)
  systemPrompt   String?
  metadata       Json?

  // ADK-specific fields (only for apps using Google ADK)
  adkSessionId   String?            @unique
  adkUserState   Json?
  adkAppState    Json?
  adkAgentId     String?

  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  actions        AgentActionLog[]
  approvals      AgentApproval[]

  @@index([organizationId, createdAt(sort: Desc)])
  @@index([userId, createdAt(sort: Desc)])
  @@index([adkSessionId])
}

// Every tool call an AI agent makes — full audit trail
model AgentActionLog {
  id             String   @id @default(cuid())
  agentSessionId String
  organizationId String
  userId         String
  toolName       String
  toolCallId     String
  idempotencyKey String?  @unique  // prevents duplicate execution on retry
  arguments      Json
  result         Json?
  success        Boolean
  durationMs     Int
  riskLevel      String   // 'low' | 'medium' | 'high'
  createdAt      DateTime @default(now())

  session        AgentSession @relation(fields: [agentSessionId], references: [id])

  @@index([agentSessionId])
  @@index([organizationId, createdAt(sort: Desc)])
  @@index([toolName, createdAt(sort: Desc)])
  @@index([idempotencyKey])
  @@index([userId, createdAt(sort: Desc)])
}

// Human-in-the-loop: AI requests approval before executing high-risk actions
model AgentApproval {
  id             String         @id @default(cuid())
  agentSessionId String
  organizationId String
  requestedById  String
  toolName       String
  toolArguments  Json
  status         ApprovalStatus @default(PENDING)
  reviewerId     String?
  reviewerNote   String?
  reviewedAt     DateTime?
  expiresAt      DateTime       // 24h default — expired approvals are rejected
  createdAt      DateTime       @default(now())

  session        AgentSession @relation(fields: [agentSessionId], references: [id])

  @@index([organizationId, status, createdAt(sort: Desc)])
  @@index([requestedById, status])
  @@index([expiresAt])           // for expiry cleanup cron
}

// Token usage per AI call — enables cost tracking and per-org limits
model AIUsageLog {
  id               String   @id @default(cuid())
  organizationId   String
  userId           String
  agentSessionId   String?
  provider         String   // 'claude' | 'gemini'
  model            String   // exact model string
  feature          String   // which feature triggered this call
  inputTokens      Int
  outputTokens     Int
  totalTokens      Int
  estimatedCostUsd Float
  createdAt        DateTime @default(now())

  @@index([organizationId, createdAt(sort: Desc)])
  @@index([organizationId, feature, createdAt(sort: Desc)])
  @@index([provider, model, createdAt(sort: Desc)])
}

// Per-org tool permission control — admin can enable/disable tools per org
model OrgToolPermission {
  id             String   @id @default(cuid())
  organizationId String
  toolName       String
  enabled        Boolean  @default(true)
  updatedById    String
  updatedAt      DateTime @updatedAt
  createdAt      DateTime @default(now())

  @@unique([organizationId, toolName])
  @@index([organizationId])
}

enum AgentSessionStatus { ACTIVE COMPLETED FAILED }
enum ApprovalStatus     { PENDING APPROVED REJECTED EXPIRED }
```
