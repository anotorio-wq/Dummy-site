'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/admin';
import { generateApiKey } from '@/lib/api-keys';
import type { HttpMethod } from '@prisma/client';

export type ActionState = {
  error?: string;
  success?: boolean;
};

export type CreateApiKeyState = ActionState & { raw?: string };

const CreateKeySchema = z.object({
  name: z.string().min(1).max(100),
  serviceId: z.string().min(1).max(100).regex(/^[a-z0-9-]+$/, 'Use lowercase letters, numbers, hyphens only'),
  scopes: z.string().default('all'),
  expiresAt: z.string().optional(),
});

const RegisterEndpointSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
  path: z.string().min(1).regex(/^\/api\/internal\//, 'Path must start with /api/internal/'),
  scope: z.string().min(1).max(100).default('all'),
});

export async function createApiKey(formData: FormData): Promise<CreateApiKeyState> {
  await requireAdmin();

  const parsed = CreateKeySchema.safeParse({
    name: formData.get('name'),
    serviceId: formData.get('serviceId'),
    scopes: formData.get('scopes') ?? 'all',
    expiresAt: formData.get('expiresAt') ?? undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Validation failed' };
  }

  const { name, serviceId, scopes, expiresAt } = parsed.data;

  const scopeList = scopes
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const { raw, hashed, prefix } = generateApiKey('live');

  try {
    await prisma.apiKey.create({
      data: {
        name,
        serviceId,
        prefix,
        hashedKey: hashed,
        scopes: scopeList,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
      },
    });
  } catch {
    return { error: 'Failed to create API key' };
  }

  revalidatePath('/admin/api');
  return { success: true, raw };
}

export async function toggleApiKey(id: string, enabled: boolean): Promise<ActionState> {
  await requireAdmin();

  if (!id) return { error: 'Missing key ID' };

  try {
    await prisma.apiKey.update({ where: { id }, data: { enabled } });
  } catch {
    return { error: 'Failed to update key' };
  }

  revalidatePath('/admin/api');
  return { success: true };
}

export async function revokeApiKey(id: string): Promise<ActionState> {
  await requireAdmin();

  if (!id) return { error: 'Missing key ID' };

  try {
    await prisma.apiKey.update({ where: { id }, data: { revokedAt: new Date(), enabled: false } });
  } catch {
    return { error: 'Failed to revoke key' };
  }

  revalidatePath('/admin/api');
  return { success: true };
}

export async function registerEndpoint(formData: FormData): Promise<ActionState> {
  await requireAdmin();

  const parsed = RegisterEndpointSchema.safeParse({
    name: formData.get('name'),
    description: formData.get('description') ?? undefined,
    method: formData.get('method'),
    path: formData.get('path'),
    scope: formData.get('scope') ?? 'all',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Validation failed' };
  }

  try {
    await prisma.apiEndpoint.create({
      data: {
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        method: parsed.data.method as HttpMethod,
        path: parsed.data.path,
        scope: parsed.data.scope,
      },
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.message.includes('Unique constraint')) {
      return { error: 'An endpoint with this method + path already exists' };
    }
    return { error: 'Failed to register endpoint' };
  }

  revalidatePath('/admin/api');
  return { success: true };
}

export async function toggleEndpoint(id: string, enabled: boolean): Promise<ActionState> {
  await requireAdmin();

  if (!id) return { error: 'Missing endpoint ID' };

  try {
    await prisma.apiEndpoint.update({ where: { id }, data: { enabled } });
  } catch {
    return { error: 'Failed to update endpoint' };
  }

  revalidatePath('/admin/api');
  return { success: true };
}

export async function deleteEndpoint(id: string): Promise<ActionState> {
  await requireAdmin();

  if (!id) return { error: 'Missing endpoint ID' };

  try {
    await prisma.apiEndpoint.delete({ where: { id } });
  } catch {
    return { error: 'Failed to delete endpoint' };
  }

  revalidatePath('/admin/api');
  return { success: true };
}
