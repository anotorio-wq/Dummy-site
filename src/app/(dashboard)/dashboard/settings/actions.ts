'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { UserRole } from '@prisma/client';
import { requireAdmin } from '@/lib/admin';
import { prisma } from '@/lib/prisma';
import { NAV_ROUTES, CONFIGURABLE_ROLES } from '@/lib/nav-config';
import type { ActionState } from '@/types';

const toggleSchema = z.object({
  role: z.enum(CONFIGURABLE_ROLES),
  route: z.string().min(1),
  enabled: z.boolean(),
});

export async function toggleNavPermission(
  role: UserRole,
  route: string,
  enabled: boolean,
): Promise<ActionState> {
  try {
    await requireAdmin();

    const parsed = toggleSchema.safeParse({ role, route, enabled });
    if (!parsed.success) return { success: false, error: 'Invalid input' };

    // Verify the route is a known configurable route
    const routeConfig = NAV_ROUTES.find((r) => r.route === route && !r.alwaysEnabled);
    if (!routeConfig) return { success: false, error: 'Route is not configurable' };

    await prisma.navPermission.upsert({
      where: { role_route: { role: parsed.data.role, route: parsed.data.route } },
      create: { role: parsed.data.role, route: parsed.data.route, enabled: parsed.data.enabled },
      update: { enabled: parsed.data.enabled },
    });

    revalidatePath('/dashboard/settings');
    revalidatePath('/dashboard');

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to save permission',
    };
  }
}
