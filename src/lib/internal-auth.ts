import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { verifyApiKey } from '@/lib/api-keys';

export interface ServiceContext {
  serviceId: string;
  name: string;
  scopes: string[];
  keyId: string;
}

export async function authenticateService(
  req: NextRequest,
  requiredScope?: string,
): Promise<{ context: ServiceContext } | { error: NextResponse }> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return {
      error: NextResponse.json({ error: 'Missing authorization header' }, { status: 401 }),
    };
  }

  const rawKey = authHeader.slice(7);
  const prefix = rawKey.slice(0, 16);

  const keyRecord = await prisma.apiKey.findUnique({
    where: { prefix },
    select: {
      id: true,
      hashedKey: true,
      serviceId: true,
      name: true,
      scopes: true,
      enabled: true,
      revokedAt: true,
      expiresAt: true,
    },
  });

  if (!keyRecord) {
    return { error: NextResponse.json({ error: 'Invalid API key' }, { status: 401 }) };
  }

  if (!keyRecord.enabled) {
    return { error: NextResponse.json({ error: 'API key disabled' }, { status: 401 }) };
  }

  if (keyRecord.revokedAt) {
    return { error: NextResponse.json({ error: 'API key revoked' }, { status: 401 }) };
  }

  if (keyRecord.expiresAt && keyRecord.expiresAt < new Date()) {
    return { error: NextResponse.json({ error: 'API key expired' }, { status: 401 }) };
  }

  if (!verifyApiKey(rawKey, keyRecord.hashedKey)) {
    return { error: NextResponse.json({ error: 'Invalid API key' }, { status: 401 }) };
  }

  if (
    requiredScope &&
    !keyRecord.scopes.includes(requiredScope) &&
    !keyRecord.scopes.includes('all')
  ) {
    return {
      error: NextResponse.json(
        { error: `Insufficient scope — requires: ${requiredScope}` },
        { status: 403 },
      ),
    };
  }

  // Check endpoint registry — fire-and-forget lastUsedAt update
  prisma.apiKey
    .update({ where: { id: keyRecord.id }, data: { lastUsedAt: new Date() } })
    .catch(() => {});

  return {
    context: {
      serviceId: keyRecord.serviceId,
      name: keyRecord.name,
      scopes: keyRecord.scopes,
      keyId: keyRecord.id,
    },
  };
}
