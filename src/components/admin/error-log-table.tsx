'use client';

import Link from 'next/link';
import type { ErrorLog, ErrorType } from '@prisma/client';
import { cn } from '@/lib/utils';

const TYPE_STYLES: Record<ErrorType, { label: string; bg: string; text: string }> = {
  CLIENT: { label: 'Client', bg: '#FEF2F2', text: '#B91C1C' },
  SERVER: { label: 'Server', bg: '#FFF7ED', text: '#C2410C' },
  CRON: { label: 'Cron', bg: '#EFF6FF', text: '#1D4ED8' },
};

const TYPE_FILTERS: { label: string; value: string }[] = [
  { label: 'All', value: '' },
  { label: 'Client', value: 'CLIENT' },
  { label: 'Server', value: 'SERVER' },
  { label: 'Cron', value: 'CRON' },
];

interface ErrorLogTableProps {
  errors: ErrorLog[];
  total: number;
  page: number;
  limit: number;
  showResolved: boolean;
  currentType?: ErrorType;
}

function TypeBadge({ type }: { type: ErrorType }) {
  const s = TYPE_STYLES[type];
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium shrink-0"
      style={{ background: s.bg, color: s.text }}
    >
      {s.label}
    </span>
  );
}

export function ErrorLogTable({
  errors,
  total,
  page,
  limit,
  showResolved,
  currentType,
}: ErrorLogTableProps) {
  const totalPages = Math.ceil(total / limit);

  function buildUrl(params: Record<string, string | undefined>) {
    const sp = new URLSearchParams();
    if (currentType) sp.set('type', currentType);
    if (showResolved) sp.set('resolved', 'true');
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined) sp.set(k, v);
      else sp.delete(k);
    });
    const str = sp.toString();
    return `/admin/errors${str ? `?${str}` : ''}`;
  }

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {TYPE_FILTERS.map((f) => (
          <Link
            key={f.value}
            href={buildUrl({ type: f.value || undefined, page: undefined })}
            className={cn(
              'px-3 py-1.5 rounded-lg text-sm font-medium transition-colors min-h-[36px] flex items-center',
              (currentType ?? '') === f.value
                ? 'bg-gray-900 text-white'
                : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50',
            )}
          >
            {f.label}
          </Link>
        ))}
        <Link
          href={buildUrl({ resolved: showResolved ? undefined : 'true', page: undefined })}
          className={cn(
            'ml-auto px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors min-h-[36px] flex items-center',
            showResolved
              ? 'bg-gray-900 text-white border-gray-900'
              : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50',
          )}
        >
          {showResolved ? 'Showing resolved' : 'Show resolved'}
        </Link>
      </div>

      {errors.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-white p-12 text-center">
          <p className="text-sm font-medium text-gray-900">No errors</p>
          <p className="text-xs text-gray-500 mt-1">
            {showResolved ? 'No error logs found.' : 'No unresolved errors — great!'}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block overflow-hidden rounded-xl border border-gray-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-gray-50/80 border-b border-gray-200">
                <tr>
                  <th className="text-left px-4 py-3 font-medium text-gray-600 w-24">Type</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600">Message</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600 w-48">URL</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-600 w-36">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {errors.map((err) => (
                  <tr key={err.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-4 py-3">
                      <TypeBadge type={err.type} />
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900 truncate max-w-sm">
                        {err.code ? (
                          <span className="font-mono text-xs text-gray-500 mr-1">[{err.code}]</span>
                        ) : null}
                        {err.message}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-gray-500 font-mono text-xs truncate max-w-[12rem]">
                      {err.url}
                    </td>
                    <td className="px-4 py-3 text-gray-500 text-xs font-mono whitespace-nowrap">
                      {new Date(err.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile card list */}
          <div className="md:hidden space-y-3">
            {errors.map((err) => (
              <div key={err.id} className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-medium text-gray-900 text-sm min-w-0 truncate flex-1">
                    {err.message}
                  </p>
                  <TypeBadge type={err.type} />
                </div>
                <p className="text-xs font-mono text-gray-500 mt-1.5 truncate">{err.url}</p>
                <p className="text-xs text-gray-400 mt-1">
                  {new Date(err.createdAt).toLocaleString()}
                </p>
              </div>
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-sm text-gray-500">
                Page {page + 1} of {totalPages} · {total} total
              </p>
              <div className="flex items-center gap-2">
                {page > 0 && (
                  <Link
                    href={buildUrl({ page: String(page - 1) })}
                    className="px-3 py-1.5 rounded-lg text-sm border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 transition-colors"
                  >
                    Previous
                  </Link>
                )}
                {page + 1 < totalPages && (
                  <Link
                    href={buildUrl({ page: String(page + 1) })}
                    className="px-3 py-1.5 rounded-lg text-sm border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 transition-colors"
                  >
                    Next
                  </Link>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
