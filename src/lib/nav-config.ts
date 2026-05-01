import type { UserRole } from '@prisma/client';

export interface NavRouteConfig {
  route: string;
  label: string;
  /** If true, all roles always have access — not configurable via settings. */
  alwaysEnabled: boolean;
}

/**
 * Central registry of all dashboard routes available for nav permission control.
 * Add your app's routes here — the settings page and enforcement layer read from this list.
 */
export const NAV_ROUTES: NavRouteConfig[] = [
  { route: '/dashboard', label: 'Dashboard', alwaysEnabled: true },
  { route: '/dashboard/settings', label: 'Settings', alwaysEnabled: false },
];

/** Roles whose nav access is configurable. ADMIN always has full access. */
export const CONFIGURABLE_ROLES = ['MANAGER', 'MEMBER', 'VIEWER'] as const satisfies UserRole[];
export type ConfigurableRole = (typeof CONFIGURABLE_ROLES)[number];

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Admin',
  MANAGER: 'Manager',
  MEMBER: 'Member',
  VIEWER: 'Viewer',
};
