import { Lock, ShieldCheck } from 'lucide-react';
import { requireAdmin } from '@/lib/admin';
import { prisma } from '@/lib/prisma';
import { NAV_ROUTES, CONFIGURABLE_ROLES, ROLE_LABELS } from '@/lib/nav-config';
import { PermissionToggle } from '@/components/dashboard/permission-toggle';
import type { UserRole } from '@prisma/client';

interface PageProps {
  searchParams: { role?: string };
}

export default async function SettingsPage({ searchParams }: PageProps) {
  await requireAdmin();

  const rawRole = searchParams.role?.toUpperCase();
  const selectedRole: UserRole =
    rawRole && CONFIGURABLE_ROLES.includes(rawRole as (typeof CONFIGURABLE_ROLES)[number])
      ? (rawRole as UserRole)
      : CONFIGURABLE_ROLES[0];

  // Fetch stored permissions for the selected role
  const storedPermissions = await prisma.navPermission.findMany({
    where: { role: selectedRole },
    select: { route: true, enabled: true },
  });
  const permMap = new Map(storedPermissions.map((p) => [p.route, p.enabled]));

  const configurableRoutes = NAV_ROUTES.filter((r) => !r.alwaysEnabled);
  const alwaysOnRoutes = NAV_ROUTES.filter((r) => r.alwaysEnabled);

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="pb-6 border-b border-gray-200">
        <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Settings</h1>
        <p className="text-sm text-gray-500 mt-1">
          Configure which navigation routes each role can access.
        </p>
      </div>

      {/* Role tabs */}
      <div className="flex items-center gap-1 border-b border-gray-200 -mb-px">
        {/* Admin tab — always locked */}
        <a
          href="/dashboard/settings"
          className={[
            'px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap',
            !CONFIGURABLE_ROLES.includes(selectedRole as (typeof CONFIGURABLE_ROLES)[number]) && searchParams.role === undefined
              ? 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-200'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-200',
          ].join(' ')}
        >
          {ROLE_LABELS['ADMIN']}
        </a>

        {CONFIGURABLE_ROLES.map((role) => {
          const isActive = selectedRole === role;
          return (
            <a
              key={role}
              href={`/dashboard/settings?role=${role.toLowerCase()}`}
              className={[
                'px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap',
                isActive
                  ? 'border-[var(--dept)] text-gray-900'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-200',
              ].join(' ')}
            >
              {ROLE_LABELS[role]}
            </a>
          );
        })}
      </div>

      {/* Admin full-access notice */}
      {searchParams.role === undefined && (
        <div className="flex items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 p-5">
          <ShieldCheck className="w-5 h-5 mt-0.5 shrink-0" style={{ color: 'var(--dept)' }} />
          <div>
            <p className="text-sm font-medium text-gray-900">Admins have full access</p>
            <p className="text-xs text-gray-500 mt-1">
              Admin access cannot be restricted. Select a role tab above to configure its navigation permissions.
            </p>
          </div>
        </div>
      )}

      {/* Configurable role permission table */}
      {searchParams.role !== undefined && (
        <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 bg-gray-50/60">
            <p className="text-sm font-medium text-gray-700">
              Navigation access for <span className="font-semibold">{ROLE_LABELS[selectedRole]}</span>
            </p>
            <p className="text-xs text-gray-500 mt-0.5">
              Toggle which routes this role can see in the navigation. Changes apply immediately.
            </p>
          </div>

          <ul className="divide-y divide-gray-50">
            {/* Always-on routes */}
            {alwaysOnRoutes.map((route) => (
              <li key={route.route} className="flex items-center justify-between px-5 py-4">
                <div>
                  <p className="text-sm font-medium text-gray-900">{route.label}</p>
                  <p className="text-xs text-gray-400 font-mono mt-0.5">{route.route}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 text-gray-300" />
                  <PermissionToggle
                    role={selectedRole}
                    route={route.route}
                    enabled={true}
                    disabled={true}
                  />
                </div>
              </li>
            ))}

            {/* Configurable routes */}
            {configurableRoutes.length === 0 ? (
              <li className="px-5 py-8 text-center">
                <p className="text-sm text-gray-400">
                  No configurable routes yet. Add routes to{' '}
                  <code className="font-mono text-xs bg-gray-100 px-1 py-0.5 rounded">
                    src/lib/nav-config.ts
                  </code>
                </p>
              </li>
            ) : (
              configurableRoutes.map((route) => {
                const enabled = permMap.has(route.route) ? permMap.get(route.route)! : true;
                return (
                  <li key={route.route} className="flex items-center justify-between px-5 py-4">
                    <div>
                      <p className="text-sm font-medium text-gray-900">{route.label}</p>
                      <p className="text-xs text-gray-400 font-mono mt-0.5">{route.route}</p>
                    </div>
                    <PermissionToggle
                      role={selectedRole}
                      route={route.route}
                      enabled={enabled}
                    />
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
