'use server';

import { revalidatePath } from 'next/cache';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { clerkClient } from '@clerk/nextjs/server';
import { requireAdmin } from '@/lib/admin';
import { prisma } from '@/lib/prisma';
import type { ActionState } from '@/types';

const updateRoleSchema = z.object({
  userId: z.string().cuid(),
  role: z.nativeEnum(UserRole),
});

export async function updateUserRole(
  userId: string,
  role: UserRole,
): Promise<ActionState> {
  try {
    await requireAdmin();

    const parsed = updateRoleSchema.safeParse({ userId, role });
    if (!parsed.success) {
      return { success: false, error: 'Invalid input' };
    }

    await prisma.user.update({
      where: { id: parsed.data.userId },
      data: { role: parsed.data.role },
    });

    revalidatePath('/admin/users');
    revalidatePath('/dashboard/users');

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to update role',
    };
  }
}

export async function syncClerkUser(clerkUserId: string): Promise<ActionState> {
  try {
    await requireAdmin();

    const client = await clerkClient();
    const clerkUser = await client.users.getUser(clerkUserId);

    const email = clerkUser.emailAddresses[0]?.emailAddress ?? '';
    const name =
      `${clerkUser.firstName ?? ''} ${clerkUser.lastName ?? ''}`.trim() || null;

    await prisma.user.upsert({
      where: { clerkUserId },
      create: { clerkUserId, email, name, imageUrl: clerkUser.imageUrl ?? null },
      update: { email, name, imageUrl: clerkUser.imageUrl ?? null },
    });

    revalidatePath('/admin/users');
    revalidatePath('/dashboard/users');

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Sync failed',
    };
  }
}
