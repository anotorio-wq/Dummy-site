import { prisma } from '@/lib/prisma';

interface LogErrorOptions {
  type?: 'SERVER' | 'CRON';
  code?: string;
  url: string;
  organizationId?: string;
  userId?: string;
  metadata?: Record<string, unknown>;
}

export async function logError(error: unknown, options: LogErrorOptions): Promise<void> {
  const err = error instanceof Error ? error : new Error(String(error));

  // Log to Sentry when configured
  if (process.env['SENTRY_DSN']) {
    try {
      const Sentry = await import('@sentry/nextjs');
      Sentry.captureException(err, { extra: options });
    } catch {
      // Don't let Sentry failure swallow the original error
    }
  }

  // Log to DB for in-app viewing at /admin/errors
  try {
    await prisma.errorLog.create({
      data: {
        type: options.type ?? 'SERVER',
        code: options.code ?? err.name,
        message: err.message,
        stack: err.stack ?? null,
        url: options.url,
        organizationId: options.organizationId ?? null,
        userId: options.userId ?? null,
        metadata: options.metadata ?? undefined,
      },
    });
  } catch {
    console.error('[logError] Failed to persist error log');
  }
}
