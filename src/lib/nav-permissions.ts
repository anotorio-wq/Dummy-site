import type { UserRole } from '@prisma/client';
import { prisma } from './prisma';
import { NAV_ROUTES } from './nav-config';

/**
 * Returns the set of routes the given role is permitted to access.
 * ADMIN always receives every route.
 * For other roles: always-enabled routes are included unconditionally;
 * configurable routes are included only if a NavPermission record says enabled=true.
 * If no record exists for a configurable route, it defaults to enabled.
 */
export async function getPermittedRoutes(role: UserRole): Promise<Set<string>> {
  const allRoutes = new Set(NAV_ROUTES.map((r) => r.route));

  if (role === 'ADMIN') return allRoutes;

  // Start with always-enabled routes
  const permitted = new Set(
    NAV_ROUTES.filter((r) => r.alwaysEnabled).map((r) => r.route),
  );

  // Configurable routes
  const configurable = NAV_ROUTES.filter((r) => !r.alwaysEnabled);

  // Fetch stored permissions for this role
  const stored = await prisma.navPermission.findMany({
    where: { role },
    select: { route: true, enabled: true },
  });
  const storedMap = new Map(stored.map((p) => [p.route, p.enabled]));

  // If no record exists → default enabled
  for (const { route } of configurable) {
    const enabled = storedMap.has(route) ? storedMap.get(route)! : true;
    if (enabled) permitted.add(route);
  }

  return permitted;
}
