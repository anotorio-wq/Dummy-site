import { requireAdmin } from '@/lib/admin';
import { prisma } from '@/lib/prisma';
import { ErrorLogTable } from '@/components/admin/error-log-table';
import { Prisma } from '@prisma/client';
import type { ErrorType } from '@prisma/client';

interface SearchParams {
  type?: string;
  page?: string;
  resolved?: string;
}

export default async function AdminErrorsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requireAdmin();

  const validTypes = ['CLIENT', 'SERVER', 'CRON'] as const;
  const type = validTypes.includes(searchParams.type as ErrorType)
    ? (searchParams.type as ErrorType)
    : undefined;
  const page = Math.max(0, Number(searchParams.page ?? 0));
  const showResolved = searchParams.resolved === 'true';
  const limit = 50;

  const where = {
    ...(type && { type }),
    ...(!showResolved && { resolvedAt: null }),
  };

  let errors: Awaited<ReturnType<typeof prisma.errorLog.findMany>> = [];
  let total = 0;
  let dbError: string | null = null;

  try {
    [errors, total] = await prisma.$transaction([
      prisma.errorLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: page * limit,
      }),
      prisma.errorLog.count({ where }),
    ]);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2021') {
      dbError = 'migrations_needed';
    } else {
      dbError = err instanceof Error ? err.message : 'Database unavailable';
    }
  }

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-gray-200">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Error Logs</h1>
          {!dbError && (
            <p className="text-sm text-gray-500 mt-1">
              {total} {showResolved ? 'total' : 'unresolved'} error{total !== 1 ? 's' : ''}
            </p>
          )}
        </div>
      </div>

      {dbError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6">
          {dbError === 'migrations_needed' ? (
            <>
              <p className="text-sm font-medium text-red-800">Database tables not found</p>
              <p className="text-xs text-red-500 mt-2">
                Run <code className="font-mono font-semibold">pnpm db:migrate</code> in your terminal to create the tables, then refresh.
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-red-800">Database unavailable</p>
              <p className="text-xs text-red-600 mt-1 font-mono">{dbError}</p>
              <p className="text-xs text-red-500 mt-3">
                Check that <code className="font-mono">DATABASE_URL</code> in <code className="font-mono">.env</code> is correct.
              </p>
            </>
          )}
        </div>
      ) : (
        <ErrorLogTable
          errors={errors}
          total={total}
          page={page}
          limit={limit}
          showResolved={showResolved}
          currentType={type}
        />
      )}
    </div>
  );
}
