import { type NextRequest, NextResponse } from 'next/server';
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
    const body = await req.json() as unknown;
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
    // Never let error logging itself cause errors — always return 201 to client
    console.error('[POST /api/errors]', error);
    return NextResponse.json({ ok: true }, { status: 201 });
  }
}
