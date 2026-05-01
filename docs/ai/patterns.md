# patterns.md — Code Patterns Reference

> Load this file when writing Route Handlers, Server Actions, middleware, forms, or data fetching hooks.

---

## NEXT.JS APP ROUTER: SERVER vs CLIENT

```
Default → Server Component
Use Client Component only when you need:
  - useState, useEffect, useReducer
  - Event handlers (onClick, onChange, etc.)
  - Browser-only APIs (localStorage, window, geolocation)
  - Third-party libs that require browser context
  - Framer Motion interactive animations
```

---

## ROUTE HANDLER — Full Production Pattern

```typescript
// app/api/[resource]/route.ts
import { auth } from '@clerk/nextjs/server';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { standardLimit } from '@/lib/ratelimit';
import { logError } from '@/lib/log-error';

const CreateSchema = z.object({
  name: z.string().min(1).max(255),
});

export async function POST(req: NextRequest) {
  try {
    // 1. Auth
    const { userId, orgId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    // 2. Rate limit
    const { success } = await standardLimit(userId);
    if (!success) return NextResponse.json({ error: 'Too many requests' }, { status: 429 });

    // 3. Validate
    const body = await req.json();
    const parsed = CreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', issues: parsed.error.issues }, { status: 400 });
    }

    // 4. Business logic — always scoped to org
    const record = await prisma.resource.create({
      data: { ...parsed.data, organizationId: orgId!, createdById: userId },
    });

    return NextResponse.json(record, { status: 201 });
  } catch (error) {
    await logError(error, { url: '/api/resource', organizationId: undefined });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const { userId, orgId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const page = Math.max(0, Number(searchParams.get('page') ?? 0));
    const limit = Math.min(100, Number(searchParams.get('limit') ?? 20));

    const [records, total] = await prisma.$transaction([
      prisma.resource.findMany({
        where: { organizationId: orgId! },
        select: { id: true, name: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: page * limit,
        cacheStrategy: { ttl: 60, swr: 30 },
      }),
      prisma.resource.count({ where: { organizationId: orgId! } }),
    ]);

    return NextResponse.json({ records, total, page, limit });
  } catch (error) {
    await logError(error, { url: '/api/resource' });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
```

---

## SERVER ACTION — Full Production Pattern

```typescript
// app/actions/resource.ts
'use server';

import { auth } from '@clerk/nextjs/server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';

const schema = z.object({
  name: z.string().min(1).max(255),
});

export type ActionState = {
  error?: string | Record<string, string[]>;
  success?: boolean;
};

export async function createResource(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { userId, orgId } = await auth();
  if (!userId) return { error: 'Unauthorized' };

  const parsed = schema.safeParse({ name: formData.get('name') });
  if (!parsed.success) return { error: parsed.error.flatten().fieldErrors };

  try {
    await prisma.resource.create({
      data: { ...parsed.data, organizationId: orgId!, createdById: userId },
    });
  } catch (error) {
    console.error('[createResource]', error);
    return { error: 'Failed to create resource' };
  }

  revalidatePath('/dashboard/resources');
  redirect('/dashboard/resources');
}
```

---

## MIDDLEWARE — Auth + Admin Protection

```typescript
// middleware.ts
import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';

const isPublicRoute = createRouteMatcher([
  '/',
  '/sign-in(.*)',
  '/sign-up(.*)',
  '/api/webhooks(.*)',
  '/api/errors',        // error logging endpoint must be reachable
]);

const isAdminRoute = createRouteMatcher(['/admin(.*)']);

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS ?? '')
  .split(',')
  .map(e => e.trim().toLowerCase());

export default clerkMiddleware(async (auth, req) => {
  if (!isPublicRoute(req)) await auth.protect();

  if (isAdminRoute(req)) {
    const { userId, sessionClaims } = await auth();
    if (!userId) return NextResponse.redirect(new URL('/sign-in', req.url));

    const email = (sessionClaims?.email as string)?.toLowerCase();
    const meta = sessionClaims?.metadata as { role?: string } | undefined;
    const isAdmin = (email && ADMIN_EMAILS.includes(email)) || meta?.role === 'admin';

    if (!isAdmin) return NextResponse.redirect(new URL('/dashboard', req.url));
  }
});

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
};
```

---

## FORM PATTERN — React Hook Form + Zod

```typescript
'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTransition } from 'react';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

const schema = z.object({
  name: z.string().min(2, 'At least 2 characters'),
  email: z.string().email('Invalid email'),
});

type FormValues = z.infer<typeof schema>;

export function ResourceForm() {
  const [isPending, startTransition] = useTransition();

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '' },
  });

  function onSubmit(values: FormValues) {
    startTransition(async () => {
      try {
        const res = await fetch('/api/resource', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(values),
        });
        if (!res.ok) {
          const data = await res.json();
          toast.error(data.error ?? 'Something went wrong');
          return;
        }
        toast.success('Created successfully');
        form.reset();
      } catch {
        toast.error('Network error — please try again');
      }
    });
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField control={form.control} name="name" render={({ field }) => (
          <FormItem>
            <FormLabel>Name</FormLabel>
            <FormControl><Input placeholder="Enter name" {...field} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
        <Button type="submit" disabled={isPending}>
          {isPending ? 'Saving...' : 'Save'}
        </Button>
      </form>
    </Form>
  );
}
```

---

## TANSTACK QUERY — Data Fetching Hook Pattern

```typescript
// hooks/use-resource.ts
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

export function useResources(orgId: string) {
  return useQuery({
    queryKey: ['resources', orgId],
    queryFn: async () => {
      const res = await fetch(`/api/resources?orgId=${orgId}`);
      if (!res.ok) throw new Error('Failed to fetch');
      return res.json();
    },
    staleTime: 1000 * 60,
    enabled: !!orgId,
  });
}

export function useCreateResource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { name: string }) => {
      const res = await fetch('/api/resources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? 'Failed to create');
      }
      return res.json();
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['resources'] }),
  });
}
```

---

## WEBHOOK HANDLER PATTERN

```typescript
// app/api/webhooks/clerk/route.ts
import { headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { Webhook } from 'svix';
import { WebhookEvent } from '@clerk/nextjs/server';
import { prisma } from '@/lib/prisma';

export async function POST(req: Request) {
  const WEBHOOK_SECRET = process.env.CLERK_WEBHOOK_SECRET;
  if (!WEBHOOK_SECRET) throw new Error('CLERK_WEBHOOK_SECRET not set');

  const headerPayload = headers();
  const svix_id = headerPayload.get('svix-id');
  const svix_timestamp = headerPayload.get('svix-timestamp');
  const svix_signature = headerPayload.get('svix-signature');

  if (!svix_id || !svix_timestamp || !svix_signature) {
    return new NextResponse('Missing svix headers', { status: 400 });
  }

  const payload = await req.json();
  const wh = new Webhook(WEBHOOK_SECRET);
  let event: WebhookEvent;

  try {
    event = wh.verify(JSON.stringify(payload), {
      'svix-id': svix_id,
      'svix-timestamp': svix_timestamp,
      'svix-signature': svix_signature,
    }) as WebhookEvent;
  } catch {
    return new NextResponse('Invalid signature', { status: 400 });
  }

  try {
    switch (event.type) {
      case 'user.created':
        await prisma.user.create({
          data: {
            clerkUserId: event.data.id,
            email: event.data.email_addresses[0]?.email_address ?? '',
            name: `${event.data.first_name ?? ''} ${event.data.last_name ?? ''}`.trim(),
          },
        });
        break;
    }
  } catch (error) {
    console.error('[webhook/clerk]', error);
    return new NextResponse('Processing failed', { status: 500 });
  }

  return new NextResponse('OK', { status: 200 });
}
```

---

## Nav Registration Pattern

Whenever you add a new dashboard route to the sidebar or top-nav, you **must** register it in `src/lib/nav-config.ts`. The settings page reads this registry to show role-permission toggles, and the dashboard layout reads it to filter each user's nav.

### Checklist — adding a new route

```
1. Create the page:   src/app/(dashboard)/dashboard/[feature]/page.tsx
2. Add to nav:        src/components/layouts/sidebar.tsx → DEFAULT_GROUPS
                      src/components/layouts/top-nav.tsx → DEFAULT_ITEMS  (if topnav layout)
3. Register route:    src/lib/nav-config.ts → NAV_ROUTES array
```

### Step 3 in detail

```typescript
// src/lib/nav-config.ts
export const NAV_ROUTES: NavRouteConfig[] = [
  { route: '/dashboard',          label: 'Dashboard', alwaysEnabled: true  },
  { route: '/dashboard/settings', label: 'Settings',  alwaysEnabled: false },

  // ↓ Add new routes here
  { route: '/dashboard/reports',  label: 'Reports',   alwaysEnabled: false },
];
```

| `alwaysEnabled` | When to use |
|-----------------|-------------|
| `true`  | Route must be reachable by every authenticated user (e.g. `/dashboard`) |
| `false` | Route access is configurable per role via `dashboard/settings` — **use this for all new routes** |

### What happens automatically

- `dashboard/settings` shows the new route as a toggle for each configurable role
- `getPermittedRoutes(role)` returns it as enabled by default (no DB record = enabled)
- Admins can disable it for MANAGER / MEMBER / VIEWER via the settings page
- The sidebar and top-nav filter it out for users whose role doesn't have access

### Never do

```
✗ Add a nav item without a matching nav-config.ts entry — permissions won't apply
✗ Set alwaysEnabled: true on a feature route — it bypasses the permission system
✗ Hard-code role checks inside nav components — use nav-config.ts + getPermittedRoutes()
```

---

## PROJECT STRUCTURE

```
src/
  app/
    (auth)/                     → Auth route group
      sign-in/[[...sign-in]]/   → Split-screen login page
      sign-up/[[...sign-up]]/
    (dashboard)/                → Protected routes
      layout.tsx                → Auth guard + ProveliBar + shell
      page.tsx
    (admin)/                    → Admin route group — REQUIRED in every app
      layout.tsx                → Admin shell + isAdmin() check
      page.tsx                  → Admin overview
      errors/page.tsx           → Error log viewer — REQUIRED
      users/page.tsx            → User management
    api/
      [resource]/route.ts
      [resource]/[id]/route.ts
      webhooks/clerk/route.ts
      upload/image/route.ts
      upload/document/route.ts
      errors/route.ts           → Receives client error reports — REQUIRED
      internal/                 → Service-to-service APIs (API key auth)
        [resource]/route.ts
    cron/                       → Vercel Cron handlers
      [job-name]/route.ts
    globals.css
    layout.tsx                  → Root layout: ErrorBoundary + GlobalErrorHandler

  components/
    ui/                         → shadcn/ui generated
    primitives/                 → Extended base components + Spinner
    features/                   → Domain-specific components
    layouts/                    → ProveliBar, shells, sidebars
    skeletons/                  → Loading skeleton components
    auth/                       → AuthShapes, login panel components
    admin/                      → Admin-specific components (ErrorLogTable, etc.)
    error-boundary.tsx          → React ErrorBoundary class component
    global-error-handler.tsx    → Window error + unhandledrejection listener

  lib/
    prisma.ts                   → Singleton with Accelerate
    ratelimit.ts                → Vercel KV rate limiter
    admin.ts                    → isAdmin() / requireAdmin() utilities
    log-error.ts                → logError() — Sentry + DB
    upload-config.ts            → MIME types, limits (shared)
    internal-auth.ts            → authenticateService() for internal APIs
    api-keys.ts                 → generateApiKey(), verifyApiKey()
    hmac.ts                     → signRequest(), verifySignature()
    request-id.ts               → generateRequestId()
    utils.ts                    → cn() and shared utilities
    validations/                → Shared Zod schemas

  hooks/                        → Custom React hooks
  store/                        → Zustand stores
  types/                        → Shared TypeScript types
  actions/                      → Server Actions

prisma/
  schema.prisma                 → includes ErrorLog, CronLog, AuditLog, ApiKey models
  migrations/

middleware.ts                   → Clerk auth + admin route protection
vercel.json                     → Cron job schedules
next.config.ts
tailwind.config.ts
tsconfig.json
.env.local
.env.example
```
