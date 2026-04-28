# cron.md — Vercel Cron Patterns Reference

> Load this file when building scheduled tasks, background jobs, or time-based automation.
> Vercel Cron is the default. Use Inngest for complex multi-step or durable workflows.

---

## VERCEL CRON vs INNGEST — WHEN TO USE EACH

| Use case | Tool |
|----------|------|
| Simple scheduled task (sync data, send digest email, cleanup) | Vercel Cron |
| Long-running job (up to 800s) | Vercel Cron with streaming response |
| Multi-step workflow with retries | Inngest |
| Event-triggered background job | Inngest |
| Fan-out (one event triggers many tasks) | Inngest |
| Durable job that must survive server restarts | Inngest |

---

## VERCEL CRON SETUP

### vercel.json configuration

```json
{
  "crons": [
    {
      "path": "/api/cron/sync-inventory",
      "schedule": "0 */6 * * *"
    },
    {
      "path": "/api/cron/send-daily-digest",
      "schedule": "0 8 * * *"
    },
    {
      "path": "/api/cron/cleanup-expired-sessions",
      "schedule": "0 2 * * *"
    }
  ]
}
```

### Common schedules

```
"0 */6 * * *"     → Every 6 hours
"0 8 * * *"       → Daily at 8 AM UTC
"0 8 * * 1"       → Every Monday at 8 AM
"*/15 * * * *"    → Every 15 minutes
"0 0 1 * *"       → First of every month
"0 2 * * *"       → Daily at 2 AM UTC (good for cleanup jobs)
```

---

## CRON ROUTE HANDLER — FULL PRODUCTION PATTERN

```typescript
// app/api/cron/sync-inventory/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logError } from '@/lib/log-error';

// CRON_SECRET set in Vercel env — prevents unauthorized triggering
function verifyCronSecret(req: NextRequest): boolean {
  const authHeader = req.headers.get('authorization');
  return authHeader === `Bearer ${process.env.CRON_SECRET}`;
}

export const maxDuration = 800; // Vercel max — set explicitly

export async function GET(req: NextRequest) {
  // 1. Verify this is a legitimate Vercel Cron invocation
  if (!verifyCronSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const jobId = `sync-inventory-${new Date().toISOString().slice(0, 16)}`; // idempotency key
  const startedAt = Date.now();

  console.log(`[cron] ${jobId} started`);

  try {
    // 2. Check idempotency — skip if already ran in this window
    const alreadyRan = await prisma.cronLog.findFirst({
      where: {
        jobName: 'sync-inventory',
        idempotencyKey: jobId,
        status: 'SUCCESS',
      },
    });

    if (alreadyRan) {
      console.log(`[cron] ${jobId} already completed — skipping`);
      return NextResponse.json({ skipped: true, reason: 'already_ran' });
    }

    // 3. Mark job as started
    await prisma.cronLog.create({
      data: {
        jobName: 'sync-inventory',
        idempotencyKey: jobId,
        status: 'RUNNING',
        startedAt: new Date(),
      },
    });

    // 4. Do the actual work
    const result = await runInventorySync();

    // 5. Mark success
    await prisma.cronLog.update({
      where: { idempotencyKey: jobId },
      data: {
        status: 'SUCCESS',
        completedAt: new Date(),
        durationMs: Date.now() - startedAt,
        metadata: result,
      },
    });

    console.log(`[cron] ${jobId} completed in ${Date.now() - startedAt}ms`);
    return NextResponse.json({ success: true, jobId, durationMs: Date.now() - startedAt });

  } catch (error) {
    const durationMs = Date.now() - startedAt;

    // Log to DB
    await prisma.cronLog.update({
      where: { idempotencyKey: jobId },
      data: {
        status: 'FAILED',
        completedAt: new Date(),
        durationMs,
        error: error instanceof Error ? error.message : String(error),
      },
    }).catch(() => {}); // don't throw if log update fails

    await logError(error, {
      type: 'CRON',
      url: '/api/cron/sync-inventory',
      metadata: { jobId, durationMs },
    });

    return NextResponse.json(
      { error: 'Cron job failed', jobId },
      { status: 500 }
    );
  }
}

// Actual work is in a separate function — keeps the handler clean
async function runInventorySync(): Promise<Record<string, unknown>> {
  // Example: paginated processing to stay within 800s
  let processed = 0;
  let cursor: string | undefined;

  while (true) {
    const batch = await prisma.inventoryItem.findMany({
      where: { needsSync: true },
      take: 100,
      cursor: cursor ? { id: cursor } : undefined,
      orderBy: { id: 'asc' },
      select: { id: true, sku: true, quantity: true },
    });

    if (batch.length === 0) break;

    // Process batch
    await Promise.all(batch.map(item => syncItem(item)));

    // Mark as synced
    await prisma.inventoryItem.updateMany({
      where: { id: { in: batch.map(b => b.id) } },
      data: { needsSync: false, lastSyncedAt: new Date() },
    });

    processed += batch.length;
    cursor = batch[batch.length - 1]?.id;

    if (batch.length < 100) break; // no more items
  }

  return { processed };
}
```

---

## IDEMPOTENCY — REQUIRED FOR ALL CRON JOBS

Every cron job must be safe to run multiple times. Vercel may invoke a cron more than once if the first invocation times out.

### Idempotency strategies

```typescript
// Strategy 1: Time-window key (most common)
// Same key within the same 15-minute window → skip
const idempotencyKey = `job-name-${new Date().toISOString().slice(0, 15)}`;
// "2026-04-28T14:1" — changes every 10 minutes

// Strategy 2: Date-based for daily jobs
const idempotencyKey = `daily-digest-${new Date().toISOString().slice(0, 10)}`;
// "2026-04-28" — one run per calendar day

// Strategy 3: Explicit upsert (for data sync jobs)
await prisma.resource.upsert({
  where: { externalId: item.id },   // natural key prevents duplicates
  create: { ...item },
  update: { ...item },
});
```

### CronLog model

```prisma
model CronLog {
  id             String    @id @default(cuid())
  jobName        String
  idempotencyKey String    @unique  // prevents duplicate runs
  status         CronStatus
  startedAt      DateTime
  completedAt    DateTime?
  durationMs     Int?
  metadata       Json?     // job-specific result data
  error          String?
  createdAt      DateTime  @default(now())

  @@index([jobName, createdAt(sort: Desc)])
  @@index([status, createdAt(sort: Desc)])
}

enum CronStatus {
  RUNNING
  SUCCESS
  FAILED
  SKIPPED
}
```

---

## LONG-RUNNING JOBS (up to 800s)

For jobs that need the full 800s, use batched processing with progress tracking:

```typescript
export const maxDuration = 800; // must be set explicitly

export async function GET(req: NextRequest) {
  if (!verifyCronSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Use streaming response to prevent timeout on Vercel's HTTP layer
  const stream = new TransformStream();
  const writer = stream.writable.getWriter();
  const encoder = new TextEncoder();

  const write = (data: object) =>
    writer.write(encoder.encode(JSON.stringify(data) + '\n'));

  // Run job in background while streaming keep-alive
  (async () => {
    try {
      let processed = 0;

      // Send progress updates to prevent connection timeout
      const progressInterval = setInterval(async () => {
        await write({ status: 'running', processed });
      }, 10_000); // every 10 seconds

      // Do work in batches
      let hasMore = true;
      while (hasMore) {
        const batch = await processBatch();
        processed += batch.count;
        hasMore = batch.hasMore;
      }

      clearInterval(progressInterval);
      await write({ status: 'complete', processed });
    } catch (error) {
      await write({ status: 'error', message: String(error) });
    } finally {
      await writer.close();
    }
  })();

  return new Response(stream.readable, {
    headers: { 'Content-Type': 'application/x-ndjson' },
  });
}
```

---

## INNGEST — COMPLEX WORKFLOWS

Use Inngest when the job has multiple steps, needs retries, or is event-triggered.

```typescript
// inngest/functions/process-order.ts
import { inngest } from '@/lib/inngest';
import { prisma } from '@/lib/prisma';

export const processOrder = inngest.createFunction(
  {
    id: 'process-order',
    retries: 3,                // auto-retry on failure
    throttle: { limit: 10, period: '1m' }, // max 10 concurrent
  },
  { event: 'order/created' },
  async ({ event, step }) => {
    // Each step is independently retried if it fails
    const order = await step.run('fetch-order', async () => {
      return prisma.order.findUniqueOrThrow({
        where: { id: event.data.orderId },
      });
    });

    await step.run('reserve-inventory', async () => {
      // This step retries independently — won't re-run fetch-order
      await prisma.inventory.update({
        where: { productId: order.productId },
        data: { reserved: { increment: order.quantity } },
      });
    });

    await step.run('send-confirmation', async () => {
      await sendOrderConfirmationEmail(order);
    });

    // Wait for an event (e.g. payment confirmed) before continuing
    const payment = await step.waitForEvent('payment/confirmed', {
      match: 'data.orderId',
      timeout: '24h',
    });

    if (!payment) {
      await step.run('cancel-reservation', async () => {
        await cancelReservation(order);
      });
      return { cancelled: true };
    }

    return { processed: true, orderId: order.id };
  }
);
```

---

## SECURITY

```typescript
// Verify Vercel Cron requests — CRON_SECRET in env
function verifyCronSecret(req: NextRequest): boolean {
  // Vercel sends the secret in Authorization header
  return req.headers.get('authorization') === `Bearer ${process.env.CRON_SECRET}`;
}

// Also verify the request is from Vercel's cron service (optional extra check)
function isVercelCronRequest(req: NextRequest): boolean {
  return req.headers.get('x-vercel-cron') === '1';
}
```

---

## ENVIRONMENT VARIABLES

```env
CRON_SECRET=your-random-secret-here   # used to verify cron invocations
                                       # generate with: openssl rand -hex 32
```

---

## CRON CHECKLIST

```
✓ CRON_SECRET set and verified in every cron handler
✓ maxDuration = 800 set explicitly
✓ Idempotency key used — safe to run multiple times
✓ CronLog entry created before work starts
✓ CronLog updated on success AND failure
✓ Errors logged via logError() — shows in /admin/errors
✓ Batched processing for large datasets — never process all at once
✓ Streaming response for jobs > 30s to prevent HTTP timeout
✓ vercel.json has cron paths configured
✓ Cron only hits GET endpoints — never POST
```
