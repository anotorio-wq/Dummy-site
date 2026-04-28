# admin.md — Admin Pattern Reference

> Load this file when building the admin section of any app.
> Every Proveli app has an /admin route group. This is non-negotiable.

---

## OVERVIEW

Every app in the Proveli platform ships with a built-in admin section that provides:
1. **User access control** — who can see what based on email
2. **Error logs** — client and server errors in one view
3. **App configuration** — runtime settings without deployments
4. **Audit trail** — who did what and when

Admin access is controlled via Clerk `publicMetadata` and an email allowlist. There is no separate auth system — Clerk handles everything.

---

## CLERK ROLE SETUP

### Setting admin role via Clerk dashboard

1. Go to Clerk Dashboard → Users → Select user
2. Edit `publicMetadata`:
```json
{
  "role": "admin",
  "adminApps": ["inventory", "crm", "all"]
}
```

### Setting admin role programmatically (backend only)

```typescript
// scripts/set-admin.ts — run via tsx, never expose as an API endpoint
import { clerkClient } from '@clerk/nextjs/server';

async function setAdminRole(userId: string, apps: string[] = ['all']) {
  await clerkClient.users.updateUserMetadata(userId, {
    publicMetadata: {
      role: 'admin',
      adminApps: apps,
    },
  });
  console.log(`Admin role set for ${userId}`);
}
```

### Email allowlist approach (simpler, recommended for small teams)

```typescript
// lib/admin.ts
import { auth, currentUser } from '@clerk/nextjs/server';

// ADMIN_EMAILS="alice@company.com,bob@company.com"
// APP_NAME="inventory" — set per app in env
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS ?? '')
  .split(',')
  .map(e => e.trim().toLowerCase())
  .filter(Boolean);

const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME ?? 'app';

export async function isAdmin(): Promise<boolean> {
  const user = await currentUser();
  if (!user) return false;

  const email = user.emailAddresses[0]?.emailAddress?.toLowerCase();
  if (!email) return false;

  // Check email allowlist
  if (ADMIN_EMAILS.includes(email)) return true;

  // Check Clerk metadata (role-based)
  const meta = user.publicMetadata as { role?: string; adminApps?: string[] };
  if (meta.role !== 'admin') return false;

  // Check if this admin has access to this specific app or all apps
  return meta.adminApps?.includes('all') || meta.adminApps?.includes(APP_NAME) || false;
}

export async function requireAdmin(): Promise<void> {
  const admin = await isAdmin();
  if (!admin) {
    throw new Error('Forbidden');
  }
}
```

---

## MIDDLEWARE — PROTECT /admin ROUTES

```typescript
// middleware.ts — add to existing Clerk middleware
import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';

const isPublicRoute = createRouteMatcher([
  '/',
  '/sign-in(.*)',
  '/sign-up(.*)',
  '/api/webhooks(.*)',
]);

const isAdminRoute = createRouteMatcher(['/admin(.*)']);

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS ?? '')
  .split(',')
  .map(e => e.trim().toLowerCase());

export default clerkMiddleware(async (auth, req) => {
  if (!isPublicRoute(req)) {
    await auth.protect();
  }

  if (isAdminRoute(req)) {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.redirect(new URL('/sign-in', req.url));
    }

    // Note: full email check happens in the route/page too.
    // Middleware does a lightweight check — full validation in the handler.
    const { sessionClaims } = await auth();
    const email = (sessionClaims?.email as string)?.toLowerCase();
    const meta = sessionClaims?.metadata as { role?: string } | undefined;

    const isAdminUser =
      (email && ADMIN_EMAILS.includes(email)) ||
      meta?.role === 'admin';

    if (!isAdminUser) {
      return NextResponse.redirect(new URL('/dashboard', req.url));
    }
  }
});
```

---

## ADMIN ROUTE GROUP STRUCTURE

```
app/
  (admin)/
    layout.tsx          → Admin shell — sidebar, header, admin check
    page.tsx            → Admin overview / dashboard
    errors/
      page.tsx          → Client + server error log viewer — REQUIRED
    users/
      page.tsx          → User list, role management
    config/
      page.tsx          → App runtime configuration
    audit/
      page.tsx          → Audit log viewer
```

### Admin layout

```typescript
// app/(admin)/layout.tsx
import { redirect } from 'next/navigation';
import { isAdmin } from '@/lib/admin';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Double-check here even though middleware already checked
  // Defense in depth — never rely on middleware alone
  const admin = await isAdmin();
  if (!admin) redirect('/dashboard');

  return (
    <div className="flex min-h-screen">
      <AdminSidebar />
      <main className="flex-1 p-6">
        <AdminHeader />
        {children}
      </main>
    </div>
  );
}
```

---

## ERROR LOG SYSTEM

### API endpoint — receives client errors

```typescript
// app/api/errors/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@clerk/nextjs/server';
import { prisma } from '@/lib/prisma';

const ErrorSchema = z.object({
  type: z.enum(['CLIENT', 'SERVER', 'CRON']),
  code: z.string().max(100).optional(),
  message: z.string().max(2000),
  stack: z.string().max(10000).optional(),
  url: z.string().max(500),
  userAgent: z.string().max(500).optional(),
  metadata: z.record(z.unknown()).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const { userId, orgId } = await auth();
    const body = await req.json();
    const parsed = ErrorSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
    }

    await prisma.errorLog.create({
      data: {
        ...parsed.data,
        organizationId: orgId ?? null,
        userId: userId ?? null,
        userAgent: req.headers.get('user-agent') ?? parsed.data.userAgent ?? null,
        metadata: parsed.data.metadata ?? undefined,
      },
    });

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    // Don't let error logging itself cause infinite loops
    console.error('[POST /api/errors]', error);
    return NextResponse.json({ ok: true }, { status: 201 }); // always 201 to client
  }
}
```

### Client error boundary — catches React errors

```typescript
// components/error-boundary.tsx
'use client';

import React from 'react';

interface Props {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // Post to our error logging endpoint
    fetch('/api/errors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'CLIENT',
        code: error.name,
        message: error.message,
        stack: error.stack,
        url: window.location.href,
        userAgent: navigator.userAgent,
        metadata: {
          componentStack: info.componentStack,
        },
      }),
    }).catch(() => {}); // fire and forget — never throw from error boundary
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback ?? (
        <div className="flex flex-col items-center justify-center min-h-[400px] p-8 text-center">
          <p className="text-lg font-medium text-foreground">Something went wrong</p>
          <p className="text-sm text-muted-foreground mt-2">
            This error has been logged. Please refresh the page.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="mt-4 px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
          >
            Refresh page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
```

### Global unhandled error catcher (layout.tsx)

```typescript
// app/layout.tsx — add this script to catch unhandled errors
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ErrorBoundary>
          {children}
        </ErrorBoundary>
        <GlobalErrorHandler />
      </body>
    </html>
  );
}
```

```typescript
// components/global-error-handler.tsx
'use client';

import { useEffect } from 'react';

export function GlobalErrorHandler() {
  useEffect(() => {
    function handleError(event: ErrorEvent) {
      fetch('/api/errors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'CLIENT',
          code: 'UnhandledError',
          message: event.message,
          stack: event.error?.stack,
          url: window.location.href,
          userAgent: navigator.userAgent,
          metadata: { filename: event.filename, lineno: event.lineno },
        }),
      }).catch(() => {});
    }

    function handleUnhandledRejection(event: PromiseRejectionEvent) {
      fetch('/api/errors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'CLIENT',
          code: 'UnhandledPromiseRejection',
          message: String(event.reason),
          url: window.location.href,
          userAgent: navigator.userAgent,
        }),
      }).catch(() => {});
    }

    window.addEventListener('error', handleError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);

    return () => {
      window.removeEventListener('error', handleError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, []);

  return null;
}
```

### Server-side error logging utility

```typescript
// lib/log-error.ts
import { prisma } from '@/lib/prisma';
import * as Sentry from '@sentry/nextjs';

interface LogErrorOptions {
  type?: 'SERVER' | 'CRON';
  code?: string;
  url: string;
  organizationId?: string;
  userId?: string;
  metadata?: Record<string, unknown>;
}

export async function logError(error: unknown, options: LogErrorOptions): Promise<void> {
  const err = error instanceof Error ? error : new Error(String(error));

  // Log to Sentry
  Sentry.captureException(err, {
    extra: options,
  });

  // Log to DB for in-app viewing
  try {
    await prisma.errorLog.create({
      data: {
        type: options.type ?? 'SERVER',
        code: options.code ?? err.name,
        message: err.message,
        stack: err.stack,
        url: options.url,
        organizationId: options.organizationId ?? null,
        userId: options.userId ?? null,
        metadata: options.metadata ?? undefined,
      },
    });
  } catch {
    // Never let DB logging failure swallow the original error
    console.error('[logError] Failed to persist error log');
  }
}

// Usage in Route Handlers:
// } catch (error) {
//   await logError(error, { url: '/api/resource', organizationId: orgId });
//   return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
// }
```

---

## /admin/errors PAGE

```typescript
// app/(admin)/errors/page.tsx
import { requireAdmin } from '@/lib/admin';
import { prisma } from '@/lib/prisma';
import { ErrorLogTable } from '@/components/admin/error-log-table';

export default async function AdminErrorsPage({
  searchParams,
}: {
  searchParams: { type?: string; page?: string; resolved?: string };
}) {
  await requireAdmin();

  const type = searchParams.type as 'CLIENT' | 'SERVER' | 'CRON' | undefined;
  const page = Math.max(0, Number(searchParams.page ?? 0));
  const showResolved = searchParams.resolved === 'true';
  const limit = 50;

  const [errors, total] = await prisma.$transaction([
    prisma.errorLog.findMany({
      where: {
        ...(type && { type }),
        ...(!showResolved && { resolvedAt: null }),
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
      skip: page * limit,
    }),
    prisma.errorLog.count({
      where: {
        ...(type && { type }),
        ...(!showResolved && { resolvedAt: null }),
      },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Error Logs</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {total} unresolved errors
          </p>
        </div>
      </div>
      <ErrorLogTable errors={errors} total={total} page={page} limit={limit} />
    </div>
  );
}
```

---

## AUDIT LOG MODEL

Track significant user actions for every admin-facing app:

```prisma
model AuditLog {
  id             String   @id @default(cuid())
  organizationId String
  userId         String   // Clerk userId
  userEmail      String   // denormalized for quick display
  action         String   // e.g. "resource.created", "user.role_changed"
  resourceType   String   // e.g. "Resource", "User", "Order"
  resourceId     String?
  metadata       Json?    // before/after state for edits
  ipAddress      String?
  userAgent      String?
  createdAt      DateTime @default(now())

  @@index([organizationId, createdAt(sort: Desc)])
  @@index([userId, createdAt(sort: Desc)])
  @@index([action, createdAt(sort: Desc)])
}
```

```typescript
// lib/audit.ts
import { prisma } from '@/lib/prisma';

export async function auditLog(params: {
  organizationId: string;
  userId: string;
  userEmail: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}): Promise<void> {
  await prisma.auditLog.create({ data: params }).catch(() => {
    console.error('[auditLog] Failed to write audit log');
  });
}
```

---

## REQUIRED ENV VARS

```env
ADMIN_EMAILS="alice@company.com,bob@company.com"  # comma-separated admin emails
NEXT_PUBLIC_APP_NAME="inventory"                   # used for Clerk adminApps check
```
