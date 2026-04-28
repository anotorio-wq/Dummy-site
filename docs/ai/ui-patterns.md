# ui-patterns.md — UI Patterns Reference

> Load this file when implementing loading states, skeleton loaders, image optimization, error boundaries, or optimistic UI.
> Light mode only — no dark mode variants needed.

---

## LOADING STATE DECISION TREE

```
Button action (submit, save, delete):
  → useTransition() + isPending on the button

Data fetching (lists, detail views):
  → TanStack Query isLoading + <Skeleton> components

Page / route transition:
  → loading.tsx in App Router (auto Suspense boundary)
  → <Suspense fallback={<Skeleton />}> for nested async components

Heavy component (charts, editors, maps):
  → dynamic() import with { loading: () => <Skeleton /> }

Optimistic update (toggle, reorder, quick edit):
  → useMutation onMutate + rollback on error

Route transitions:
  → Proveli top-bar sweep loader (3px line, proveli-500 color)
```

**Rule: Never show a blank white area. Always show skeleton structure.**

---

## BUTTON PENDING STATE

```typescript
'use client';
import { useTransition } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function SaveButton({ onSave }: { onSave: () => Promise<void> }) {
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      onClick={() => startTransition(async () => { await onSave(); })}
      disabled={isPending}
      aria-busy={isPending}
    >
      {isPending ? (
        <><Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />Saving...</>
      ) : 'Save'}
    </Button>
  );
}

// Destructive — always confirm first
export function DeleteButton({ onDelete }: { onDelete: () => Promise<void> }) {
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      variant="destructive"
      onClick={() => {
        if (!confirm('Are you sure? This cannot be undone.')) return;
        startTransition(async () => { await onDelete(); });
      }}
      disabled={isPending}
      aria-busy={isPending}
    >
      {isPending ? (
        <><Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />Deleting...</>
      ) : 'Delete'}
    </Button>
  );
}
```

---

## SKELETON COMPONENTS

Mirror the real component layout exactly — prevents layout shift on load.

```typescript
// components/skeletons/resource-card-skeleton.tsx
import { Skeleton } from '@/components/ui/skeleton';

export function ResourceCardSkeleton() {
  return (
    <div className="rounded-xl border border-gray-100 bg-white p-4 space-y-3">
      <div className="flex items-center gap-3">
        <Skeleton className="h-10 w-10 rounded-full" />
        <div className="space-y-1.5 flex-1">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      </div>
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-4/5" />
      <Skeleton className="h-8 w-24 mt-2" />
    </div>
  );
}

export function ResourceListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, i) => <ResourceCardSkeleton key={i} />)}
    </div>
  );
}
```

---

## LOADING.TSX — Route-Level Suspense

```typescript
// app/(dashboard)/resources/loading.tsx
import { ResourceListSkeleton } from '@/components/skeletons/resource-card-skeleton';
import { Skeleton } from '@/components/ui/skeleton';

export default function Loading() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between pb-6 border-b border-gray-100">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-9 w-28" />
      </div>
      <ResourceListSkeleton count={5} />
    </div>
  );
}
```

---

## SUSPENSE BOUNDARY — Nested Async Components

```typescript
import { Suspense } from 'react';
import { ResourceListSkeleton } from '@/components/skeletons/resource-card-skeleton';
import { ResourceList } from '@/components/features/resource-list';

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Dashboard</h1>
      <Suspense fallback={<ResourceListSkeleton count={4} />}>
        <ResourceList />
      </Suspense>
    </div>
  );
}
```

---

## DYNAMIC IMPORT — Heavy Components

```typescript
import dynamic from 'next/dynamic';
import { Skeleton } from '@/components/ui/skeleton';

const RevenueChart = dynamic(() => import('@/components/features/revenue-chart'), {
  loading: () => <Skeleton className="h-[320px] w-full rounded-xl" />,
  ssr: false,
});

const RichTextEditor = dynamic(() => import('@/components/features/rich-text-editor'), {
  loading: () => <Skeleton className="h-[400px] w-full rounded-xl" />,
  ssr: false,
});
```

---

## OPTIMISTIC UI

```typescript
'use client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

export function useToggleResource() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      const res = await fetch(`/api/resources/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive }),
      });
      if (!res.ok) throw new Error('Failed to update');
      return res.json();
    },
    onMutate: async ({ id, isActive }) => {
      await queryClient.cancelQueries({ queryKey: ['resources'] });
      const previous = queryClient.getQueryData(['resources']);
      queryClient.setQueryData(['resources'], (old: any[]) =>
        old?.map((r) => (r.id === id ? { ...r, isActive } : r)) ?? []
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(['resources'], context.previous);
      toast.error('Failed to update — changes reverted');
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['resources'] }),
  });
}
```

---

## LOADING + ERROR + EMPTY STATES — Always Handle All Three

```typescript
export function ResourceList({ orgId }: { orgId: string }) {
  const { data, isLoading, isError, error } = useResources(orgId);

  if (isLoading) return <ResourceListSkeleton />;

  if (isError) return (
    <div className="rounded-xl border border-red-100 bg-red-50/50 p-4 text-sm text-red-700">
      {error.message}
    </div>
  );

  if (!data || data.length === 0) return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed
                    border-gray-200 bg-gradient-to-br from-white to-gray-50/50 p-12 text-center">
      <p className="text-sm font-medium text-gray-900">No resources yet</p>
      <p className="text-xs text-gray-500 mt-1">Get started by creating your first one.</p>
    </div>
  );

  return (
    <ul className="space-y-2">
      {data.map((resource) => <li key={resource.id}>{resource.name}</li>)}
    </ul>
  );
}
```

---

## ERROR BOUNDARY

See `docs/ai/admin.md` for the full ErrorBoundary class component and GlobalErrorHandler.

### Wrapping the app

```typescript
// app/layout.tsx
import { ErrorBoundary } from '@/components/error-boundary';
import { GlobalErrorHandler } from '@/components/global-error-handler';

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

### Error fallback UI (Proveli-styled)

```typescript
export function ErrorFallback({ onRetry }: { onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] p-8 text-center">
      <div className="p-3 rounded-full bg-red-50 mb-4">
        <AlertCircle className="w-6 h-6 text-red-500" />
      </div>
      <h3 className="text-base font-semibold text-gray-900">Something went wrong</h3>
      <p className="text-sm text-gray-500 mt-2 max-w-sm">
        This error has been logged. Try refreshing or contact support if it persists.
      </p>
      <div className="flex gap-3 mt-6">
        {onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>
        )}
        <Button size="sm" onClick={() => window.location.reload()}>Refresh page</Button>
      </div>
    </div>
  );
}
```

---

## IMAGE PATTERNS

### Rule
```
Above-the-fold (hero, banner, header avatar):
  priority={true} loading="eager"

Below-the-fold (cards, lists, feeds):
  loading="lazy" placeholder="blur" blurDataURL={...} sizes={...}
```

### Fallback blur (1×1 gray pixel)
```typescript
const FALLBACK_BLUR = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
```

### Content image
```typescript
<Image
  src={src}
  alt={alt}
  width={width}
  height={height}
  loading="lazy"
  placeholder="blur"
  blurDataURL={blurDataURL ?? FALLBACK_BLUR}
  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
  className="object-cover rounded-xl"
/>
```

### Hero image
```typescript
<div className="relative h-[480px] w-full overflow-hidden rounded-2xl">
  <Image src={src} alt={alt} fill priority loading="eager"
         sizes="100vw" quality={90} className="object-cover" />
</div>
```

### next.config
```typescript
images: {
  remotePatterns: [
    { protocol: 'https', hostname: '*.public.blob.vercel-storage.com' },
  ],
  formats: ['image/avif', 'image/webp'],
},
```

---

## SPINNER COMPONENT

```typescript
// components/primitives/spinner.tsx
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const SIZE_CLASSES = { sm: 'h-3 w-3', md: 'h-4 w-4', lg: 'h-6 w-6', xl: 'h-8 w-8' } as const;

export function Spinner({ size = 'md', className }: { size?: keyof typeof SIZE_CLASSES; className?: string }) {
  return (
    <Loader2
      className={cn('animate-spin text-gray-400', SIZE_CLASSES[size], className)}
      aria-hidden
    />
  );
}

export function PageSpinner() {
  return (
    <div className="flex h-[50vh] w-full items-center justify-center">
      <Spinner size="xl" />
    </div>
  );
}
```

---

## RESPONSIVE LAYOUT PATTERNS

**Rule: Mobile-first always. Build for 375px, enhance upward.**

```
375px  → base styles (no prefix)   — iPhone SE, smallest target
640px  → sm: prefix                — large phones landscape, small tablets
768px  → md: prefix                — tablets portrait
1024px → lg: prefix                — desktop, sidebar becomes visible
1280px → xl: prefix                — wide desktop
```

---

### DASHBOARD SHELL — Sidebar + Main Content

The sidebar is always a **hidden drawer on mobile**, visible sidebar on desktop.
Never show the sidebar inline on small screens — it eats the entire viewport.

```typescript
// app/(dashboard)/layout.tsx
'use client';

import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { ProveliBar } from '@/components/layouts/proveli-bar';
import { Sidebar } from '@/components/layouts/sidebar';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen bg-gradient-to-br from-white via-blue-50/10 to-white">
      <ProveliBar onMenuClick={() => setSidebarOpen(true)} />

      <div className="flex">
        {/* Desktop sidebar — always visible lg+ */}
        <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 lg:top-[54px]
                          border-r border-gray-100 bg-white/80 backdrop-blur-sm">
          <Sidebar />
        </aside>

        {/* Mobile drawer — slides in, overlays content */}
        {sidebarOpen && (
          <>
            {/* Backdrop */}
            <div
              className="fixed inset-0 z-40 bg-black/30 lg:hidden"
              onClick={() => setSidebarOpen(false)}
            />
            {/* Drawer panel */}
            <div className="fixed inset-y-0 left-0 z-50 w-72 bg-white shadow-xl lg:hidden
                            flex flex-col">
              <div className="flex items-center justify-between p-4 border-b border-gray-100">
                <span className="font-medium text-sm text-gray-700">Menu</span>
                <button
                  onClick={() => setSidebarOpen(false)}
                  className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
                  aria-label="Close menu"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <Sidebar onNavigate={() => setSidebarOpen(false)} />
            </div>
          </>
        )}

        {/* Main content — full width mobile, offset on desktop */}
        <main className="flex-1 lg:pl-64 min-w-0">
          <div className="px-4 py-6 sm:px-6 lg:px-8 max-w-7xl mx-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
```

### ProveliBar — Mobile Collapse

```typescript
// components/layouts/proveli-bar.tsx
// On mobile (< sm): show logo + app name + hamburger + avatar only
// On desktop (lg+): show full bar with dept pill, brand pill, app switcher

export function ProveliBar({ onMenuClick }: { onMenuClick?: () => void }) {
  return (
    <nav className="sticky top-0 z-50 bg-white border-b border-gray-100 h-[54px]
                    px-4 sm:px-6 flex items-center justify-between relative">
      <div className="flex items-center gap-3">
        {/* Hamburger — mobile only */}
        {onMenuClick && (
          <button
            onClick={onMenuClick}
            className="lg:hidden p-2 -ml-2 rounded-lg hover:bg-gray-100 transition-colors
                       min-w-[44px] min-h-[44px] flex items-center justify-center"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5 text-gray-600" />
          </button>
        )}

        <a href="https://proveli-app.com" className="flex items-center gap-2">
          <ProveliOrbitalMark className="w-7 h-7 shrink-0" />
          <span className="text-xs font-bold tracking-widest uppercase hidden sm:block">
            <span style={{ color: '#1A3A6E' }}>PRO</span>
            <span style={{ color: '#8A9CB5' }}>VELI</span>
          </span>
        </a>

        <div className="hidden sm:block w-px h-5 bg-gray-200" />
        <span className="text-sm font-medium text-gray-700 truncate max-w-[140px] sm:max-w-none">
          {appName}
        </span>

        {/* Dept + brand pills — hidden on mobile */}
        <div className="hidden sm:flex items-center gap-2">
          {dept && <DeptPill dept={dept} />}
          {brand && <BrandPill brand={brand} />}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div className="hidden md:block"><AppSwitcher /></div>
        <UserAvatar user={user} dept={dept} />
      </div>

      {/* Dept accent — bottom edge */}
      <div className="absolute bottom-0 left-0 right-0 h-[2.5px]"
           style={{ background: 'var(--dept)' }} />
    </nav>
  );
}
```

---

### DATA TABLE — Responsive Pattern

Wide tables break on mobile. Use this pattern: **table on desktop, card list on mobile.**

```typescript
// components/features/resource-table.tsx
// Desktop: full table with all columns
// Mobile: stacked card per row with key fields only

interface Resource { id: string; name: string; status: string; createdAt: string; }

export function ResourceTable({ data }: { data: Resource[] }) {
  return (
    <>
      {/* Desktop table — hidden on mobile */}
      <div className="hidden md:block overflow-hidden rounded-xl border border-gray-100">
        <table className="w-full text-sm">
          <thead className="bg-gray-50/80 border-b border-gray-100">
            <tr>
              <th className="text-left px-4 py-3 font-medium text-gray-600">Name</th>
              <th className="text-left px-4 py-3 font-medium text-gray-600">Status</th>
              <th className="text-left px-4 py-3 font-medium text-gray-600">Created</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {data.map((row) => (
              <tr key={row.id} className="hover:bg-gray-50/50 transition-colors">
                <td className="px-4 py-3 font-medium text-gray-900">{row.name}</td>
                <td className="px-4 py-3"><StatusBadge status={row.status} /></td>
                <td className="px-4 py-3 text-gray-500 font-mono text-xs">
                  {formatDate(row.createdAt)}
                </td>
                <td className="px-4 py-3 text-right"><RowActions id={row.id} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile card list — hidden on desktop */}
      <div className="md:hidden space-y-3">
        {data.map((row) => (
          <div key={row.id}
               className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium text-gray-900 truncate">{row.name}</p>
                <p className="text-xs text-gray-500 mt-0.5 font-mono">
                  {formatDate(row.createdAt)}
                </p>
              </div>
              <StatusBadge status={row.status} />
            </div>
            <div className="flex items-center gap-2 mt-3 pt-3 border-t border-gray-50">
              <RowActions id={row.id} fullWidth />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
```

---

### MODAL — Bottom Sheet on Mobile

```typescript
// components/primitives/responsive-dialog.tsx
// Desktop: centered modal
// Mobile: bottom sheet that slides up

import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ResponsiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
}

export function ResponsiveDialog({
  open, onOpenChange, title, description, children,
}: ResponsiveDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        {/* Backdrop */}
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm
                                   data-[state=open]:animate-in data-[state=closed]:animate-out
                                   data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />

        {/* Panel — bottom sheet on mobile, centered modal on sm+ */}
        <Dialog.Content
          className={cn(
            'fixed z-50 bg-white shadow-xl',
            'focus:outline-none',
            // Mobile: full-width bottom sheet
            'bottom-0 left-0 right-0 rounded-t-2xl max-h-[90dvh] overflow-y-auto',
            'data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom',
            // Desktop: centered modal
            'sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2',
            'sm:rounded-2xl sm:w-full sm:max-w-lg sm:max-h-[85vh]',
            'data-[state=open]:sm:zoom-in-95 data-[state=closed]:sm:zoom-out-95',
            'duration-200 animate-in'
          )}
        >
          {/* Drag handle — mobile only */}
          <div className="sm:hidden flex justify-center pt-3 pb-1">
            <div className="w-10 h-1 rounded-full bg-gray-300" />
          </div>

          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
            <div>
              <Dialog.Title className="text-base font-semibold text-gray-900">
                {title}
              </Dialog.Title>
              {description && (
                <Dialog.Description className="text-sm text-gray-500 mt-0.5">
                  {description}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close
              className="p-2 rounded-lg hover:bg-gray-100 transition-colors
                         min-w-[44px] min-h-[44px] flex items-center justify-center"
              aria-label="Close"
            >
              <X className="h-4 w-4 text-gray-500" />
            </Dialog.Close>
          </div>

          {/* Content */}
          <div className="px-6 py-4">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
```

---

### PAGE LAYOUT — Responsive Grid Patterns

```typescript
// Common responsive grid patterns — pick the right one

// 1. Stat cards row (1 col mobile → 2 col tablet → 4 col desktop)
<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
  {stats.map(s => <StatCard key={s.label} {...s} />)}
</div>

// 2. Content + aside (stacked mobile → side-by-side desktop)
<div className="flex flex-col lg:flex-row gap-6">
  <div className="flex-1 min-w-0">{mainContent}</div>
  <aside className="w-full lg:w-80 shrink-0">{sidebar}</aside>
</div>

// 3. Card grid (1 col → 2 col → 3 col)
<div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
  {items.map(item => <ItemCard key={item.id} item={item} />)}
</div>

// 4. Form layout (full width mobile → constrained desktop)
<div className="w-full max-w-2xl mx-auto">
  <form className="space-y-4">{fields}</form>
</div>

// 5. Page header (stacked mobile → inline desktop)
<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
  <div>
    <h1 className="text-xl sm:text-2xl font-semibold text-gray-900">{title}</h1>
    <p className="text-sm text-gray-500 mt-1">{description}</p>
  </div>
  {/* Buttons stack full-width on mobile */}
  <div className="flex flex-col sm:flex-row gap-2 sm:shrink-0">
    {actions}
  </div>
</div>
```

---

## NAV LAYOUT PATTERNS

Controlled by `NEXT_PUBLIC_NAV_LAYOUT` in `.env.local`. Read once at the dashboard layout level — never scattered through components.

```
topnav  → ProveliBar only. Content is full-width. Best for: simple apps,
           few sections, data-entry tools, mobile-first apps.

sidenav → ProveliBar + left sidebar. Content offset right. Best for: apps
           with 5+ sections, heavy navigation, complex dashboards.
```

Both layouts share the same ProveliBar. The only difference is whether a sidebar is present below it.

---

### NAV LAYOUT UTILITY

Create this once — used by the dashboard layout to decide which shell to render:

```typescript
// lib/nav-layout.ts
export type NavLayout = 'topnav' | 'sidenav';

export function getNavLayout(): NavLayout {
  const val = process.env.NEXT_PUBLIC_NAV_LAYOUT;
  if (val === 'sidenav') return 'sidenav';
  return 'topnav'; // default — safe fallback
}
```

---

### LAYOUT 1 — TOPNAV (default)

ProveliBar at the top. Full-width content below. No sidebar.
Use for: simple tools, few nav items, mobile-first apps.

```typescript
// app/(dashboard)/layout.tsx — topnav
import { ProveliBar } from '@/components/layouts/proveli-bar';
import { TopNav } from '@/components/layouts/top-nav';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-white via-blue-50/10 to-white">
      {/* Proveli Bar — always present */}
      <ProveliBar />

      {/* App-level sub-navigation — shown when app has multiple sections */}
      <TopNav />

      {/* Full-width content */}
      <main className="px-4 py-6 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
```

### Top Sub-Nav Component

```typescript
// components/layouts/top-nav.tsx
// The secondary navigation bar below the ProveliBar
// Uses dept color for active indicator — consistent with Proveli system

'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

interface NavItem {
  label: string;
  href: string;
  icon?: React.ComponentType<{ className?: string }>;
}

interface TopNavProps {
  items?: NavItem[];
}

// Default items — override per app
const DEFAULT_ITEMS: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard' },
  { label: 'Records', href: '/dashboard/records' },
  { label: 'Reports', href: '/dashboard/reports' },
  { label: 'Settings', href: '/dashboard/settings' },
];

export function TopNav({ items = DEFAULT_ITEMS }: TopNavProps) {
  const pathname = usePathname();

  return (
    <nav className="bg-white border-b border-gray-100 px-4 sm:px-6 lg:px-8"
         aria-label="App navigation">
      <div className="max-w-7xl mx-auto">
        <ul className="flex items-center gap-1 overflow-x-auto scrollbar-none -mb-px">
          {items.map((item) => {
            const isActive = pathname === item.href ||
              (item.href !== '/dashboard' && pathname.startsWith(item.href));

            return (
              <li key={item.href} className="shrink-0">
                <Link
                  href={item.href}
                  className={cn(
                    'flex items-center gap-2 px-4 py-3 text-sm font-medium',
                    'border-b-2 transition-colors whitespace-nowrap',
                    'min-h-[44px]', // touch target
                    isActive
                      ? 'border-[var(--dept)] text-gray-900'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-200'
                  )}
                  aria-current={isActive ? 'page' : undefined}
                >
                  {item.icon && (
                    <item.icon className={cn(
                      'h-4 w-4',
                      isActive ? 'text-[var(--dept)]' : 'text-gray-400'
                    )} />
                  )}
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
```

---

### LAYOUT 2 — SIDENAV

ProveliBar at top. Persistent left sidebar on desktop. Drawer on mobile.
Use for: complex apps with 5+ sections, heavy navigation needs.

```typescript
// app/(dashboard)/layout.tsx — sidenav
'use client';

import { useState } from 'react';
import { ProveliBar } from '@/components/layouts/proveli-bar';
import { Sidebar } from '@/components/layouts/sidebar';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="min-h-screen bg-gradient-to-br from-white via-blue-50/10 to-white">
      {/* Proveli Bar — passes hamburger handler for mobile */}
      <ProveliBar onMenuClick={() => setDrawerOpen(true)} />

      <div className="flex">
        {/* ── Desktop sidebar ── always visible lg+ */}
        <aside className="hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:top-[54px]
                          lg:w-60 xl:w-64 border-r border-gray-100
                          bg-white/90 backdrop-blur-sm z-30">
          <Sidebar />
        </aside>

        {/* ── Mobile drawer ── slides in over content */}
        {drawerOpen && (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/25 backdrop-blur-sm lg:hidden"
              onClick={() => setDrawerOpen(false)}
              aria-hidden
            />
            <div className="fixed inset-y-0 left-0 z-50 w-72 bg-white shadow-2xl
                            lg:hidden flex flex-col
                            animate-in slide-in-from-left duration-200">
              <Sidebar onNavigate={() => setDrawerOpen(false)} showCloseButton
                       onClose={() => setDrawerOpen(false)} />
            </div>
          </>
        )}

        {/* ── Main content ── full width mobile, offset on desktop */}
        <main className="flex-1 lg:pl-60 xl:pl-64 min-w-0">
          <div className="px-4 py-6 sm:px-6 lg:px-8 max-w-7xl mx-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
```

### Sidebar Component

```typescript
// components/layouts/sidebar.tsx
// Shared by both the desktop persistent sidebar and the mobile drawer.
// Active state uses dept color — consistent with the Proveli design system.

'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | number; // optional count badge
}

interface NavGroup {
  label?: string; // section divider label — omit for ungrouped items
  items: NavItem[];
}

interface SidebarProps {
  groups?: NavGroup[];
  onNavigate?: () => void;    // called after link click — closes mobile drawer
  showCloseButton?: boolean;  // mobile drawer only
  onClose?: () => void;
}

export function Sidebar({
  groups = DEFAULT_GROUPS,
  onNavigate,
  showCloseButton,
  onClose,
}: SidebarProps) {
  const pathname = usePathname();

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Mobile close button */}
      {showCloseButton && (
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
          <span className="text-sm font-medium text-gray-700">Navigation</span>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-gray-100 transition-colors
                       min-w-[44px] min-h-[44px] flex items-center justify-center"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4 text-gray-500" />
          </button>
        </div>
      )}

      {/* Nav items — scrollable */}
      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-6"
           aria-label="Sidebar navigation">
        {groups.map((group, gi) => (
          <div key={gi}>
            {/* Section label */}
            {group.label && (
              <p className="px-3 mb-1 text-[10px] font-semibold uppercase tracking-widest
                             text-gray-400">
                {group.label}
              </p>
            )}

            {/* Nav items */}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const isActive = pathname === item.href ||
                  (item.href !== '/dashboard' && pathname.startsWith(item.href));

                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      className={cn(
                        'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm',
                        'transition-colors min-h-[44px]', // touch target
                        isActive
                          ? 'font-medium text-gray-900'
                          : 'font-normal text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                      )}
                      style={isActive ? {
                        background: 'color-mix(in srgb, var(--dept) 10%, transparent)',
                        color: 'var(--dept-dark)',
                      } : undefined}
                      aria-current={isActive ? 'page' : undefined}
                    >
                      {/* Active indicator bar */}
                      <span
                        className={cn(
                          'absolute left-0 w-[3px] rounded-r-full h-6 transition-opacity',
                          isActive ? 'opacity-100' : 'opacity-0'
                        )}
                        style={{ background: 'var(--dept)' }}
                      />

                      <item.icon className={cn(
                        'h-4 w-4 shrink-0',
                        isActive ? '' : 'text-gray-400'
                      )}
                        style={isActive ? { color: 'var(--dept)' } : undefined}
                      />

                      <span className="flex-1 truncate">{item.label}</span>

                      {/* Badge — unread count, alerts, etc */}
                      {item.badge !== undefined && (
                        <span className="ml-auto text-xs font-medium px-2 py-0.5
                                         rounded-full bg-gray-100 text-gray-600
                                         min-w-[20px] text-center">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Sidebar footer — user info or app version */}
      <div className="shrink-0 border-t border-gray-100 p-4">
        <p className="text-xs text-gray-400 text-center">
          {process.env.NEXT_PUBLIC_APP_NAME}
        </p>
      </div>
    </div>
  );
}

// Default groups — override per app by passing groups prop
const DEFAULT_GROUPS: NavGroup[] = [
  {
    items: [
      { label: 'Dashboard', href: '/dashboard', icon: HomeIcon },
    ],
  },
  {
    label: 'Manage',
    items: [
      { label: 'Records',  href: '/dashboard/records',  icon: ListIcon },
      { label: 'Reports',  href: '/dashboard/reports',  icon: ChartIcon },
    ],
  },
  {
    label: 'System',
    items: [
      { label: 'Settings', href: '/dashboard/settings', icon: SettingsIcon },
      { label: 'Admin',    href: '/admin',              icon: ShieldIcon },
    ],
  },
];
```

---

### SWITCHING BETWEEN LAYOUTS

The dashboard layout reads the env var and renders the correct shell. Because `NEXT_PUBLIC_NAV_LAYOUT` is set at build time, there's no runtime branching cost.

```typescript
// app/(dashboard)/layout.tsx — unified entry point
import { getNavLayout } from '@/lib/nav-layout';
import { TopNavLayout } from '@/components/layouts/top-nav-layout';
import { SideNavLayout } from '@/components/layouts/side-nav-layout';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const layout = getNavLayout();

  if (layout === 'sidenav') {
    return <SideNavLayout>{children}</SideNavLayout>;
  }

  return <TopNavLayout>{children}</TopNavLayout>;
}
```

Extract each layout into its own component file for cleanliness:

```
src/components/layouts/
  top-nav-layout.tsx    ← full topnav shell (ProveliBar + TopNav + main)
  side-nav-layout.tsx   ← full sidenav shell (ProveliBar + Sidebar + main)
  proveli-bar.tsx       ← shared by both
  top-nav.tsx           ← tab-style sub-nav (topnav only)
  sidebar.tsx           ← sidebar nav (sidenav only)
```

---

### NAV LAYOUT VISUAL COMPARISON

```
TOPNAV                          SIDENAV
─────────────────────────────   ──────────────────────────────
[ProveliBar              ]      [ProveliBar              ]
[Dashboard | Records | ...]     ────────────────────────────
                                [Sidebar  ] [              ]
[  full-width content    ]      [          ] [   content   ]
[                        ]      [Dashboard ] [             ]
[                        ]      [Records   ] [             ]
[                        ]      [Reports   ] [             ]
                                [Settings  ] [             ]
```

---

### NAV LAYOUT RULES SUMMARY

```
✓ NEXT_PUBLIC_NAV_LAYOUT set in .env.local and .env.example
✓ getNavLayout() used in dashboard layout — single read point
✓ topnav is the default when env var is missing or invalid
✓ Both layouts use the same ProveliBar component
✓ sidenav sidebar uses dept color for active states
✓ sidenav sidebar always becomes a drawer below lg:
✓ topnav sub-nav uses dept color for active border indicator
✓ Nav items have min-h-[44px] for touch targets
✓ Active state uses dept color — never hardcoded blue

✗ Never conditionally render nav based on anything other than NEXT_PUBLIC_NAV_LAYOUT
✗ Never build only one layout — always scaffold both shells
✗ Never show sidebar inline on mobile — always a drawer
✗ Never use hardcoded colors for active states — always var(--dept)
```

```
✓ All layout containers use fluid widths (w-full, max-w-*, flex-1)
✓ Sidebar hidden on mobile — shown as drawer via hamburger menu
✓ Data tables switch to card list below md: breakpoint
✓ Modals become bottom sheets below sm: breakpoint
✓ Page headers stack vertically on mobile, inline on sm+
✓ Action buttons are full-width on mobile (w-full sm:w-auto)
✓ All tap targets are minimum 44×44px
✓ ProveliBar hides dept/brand pills below sm:
✓ Font sizes use fluid clamp() — never tiny on small screens
✓ Test at 375px before every PR

✗ Never: fixed px widths on containers
✗ Never: overflow-x visible — always scroll or hide
✗ Never: hover-only interactions — always have tap equivalent
✗ Never: text below 14px on mobile
✗ Never: two columns on 375px for anything data-dense
```
