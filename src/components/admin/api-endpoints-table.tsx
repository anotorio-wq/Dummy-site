'use client';

import { useState, useTransition } from 'react';
import { Plus, ToggleLeft, ToggleRight, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { RegisterEndpointModal, METHOD_COLORS } from './register-endpoint-modal';
import { toggleEndpoint, deleteEndpoint } from '@/app/(admin)/admin/api/actions';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import type { ApiEndpoint } from '@prisma/client';

interface ApiEndpointsTableProps {
  endpoints: ApiEndpoint[];
}

function EndpointRow({ endpoint }: { endpoint: ApiEndpoint }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [showDelete, setShowDelete] = useState(false);

  function handleToggle() {
    startTransition(async () => {
      await toggleEndpoint(endpoint.id, !endpoint.enabled);
      router.refresh();
    });
  }

  function handleDelete() {
    startTransition(async () => {
      await deleteEndpoint(endpoint.id);
      setShowDelete(false);
      router.refresh();
    });
  }

  const methodColor = METHOD_COLORS[endpoint.method] ?? 'text-gray-700 bg-gray-50';

  return (
    <>
      <tr className="border-b border-gray-100 hover:bg-gray-50/50 transition-colors">
        <td className="px-4 py-3">
          <div>
            <p className="text-sm font-medium text-gray-900">{endpoint.name}</p>
            {endpoint.description && (
              <p className="text-xs text-gray-400 mt-0.5">{endpoint.description}</p>
            )}
          </div>
        </td>
        <td className="px-4 py-3">
          <span
            className={cn(
              'inline-flex items-center px-2 py-0.5 rounded text-xs font-mono font-semibold',
              methodColor,
            )}
          >
            {endpoint.method}
          </span>
        </td>
        <td className="px-4 py-3">
          <code className="text-xs font-mono text-gray-700">{endpoint.path}</code>
        </td>
        <td className="px-4 py-3">
          <span className="text-xs font-mono bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded">
            {endpoint.scope}
          </span>
        </td>
        <td className="px-4 py-3">
          {endpoint.enabled ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-green-50 text-green-700">
              Enabled
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600">
              Disabled
            </span>
          )}
        </td>
        <td className="px-4 py-3 text-xs text-gray-500">
          {new Date(endpoint.createdAt).toLocaleDateString()}
        </td>
        <td className="px-4 py-3">
          <div className="flex items-center gap-2">
            <button
              onClick={handleToggle}
              disabled={isPending}
              className="p-1.5 rounded hover:bg-gray-100 transition-colors min-w-[32px] min-h-[32px] flex items-center justify-center"
              aria-label={endpoint.enabled ? 'Disable endpoint' : 'Enable endpoint'}
              title={endpoint.enabled ? 'Disable' : 'Enable'}
            >
              {endpoint.enabled ? (
                <ToggleRight className="w-4 h-4 text-green-600" />
              ) : (
                <ToggleLeft className="w-4 h-4 text-gray-400" />
              )}
            </button>
            <button
              onClick={() => setShowDelete(true)}
              disabled={isPending}
              className="p-1.5 rounded hover:bg-red-50 transition-colors min-w-[32px] min-h-[32px] flex items-center justify-center text-gray-400 hover:text-red-600"
              aria-label="Delete endpoint"
              title="Delete"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </td>
      </tr>

      {showDelete && (
        <tr>
          <td colSpan={7} className="px-4 py-3 bg-red-50">
            <div className="flex items-center justify-between gap-4">
              <p className="text-sm text-red-700 font-medium">
                Delete <span className="font-semibold">{endpoint.name}</span>? This cannot be undone.
              </p>
              <div className="flex gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowDelete(false)}
                  disabled={isPending}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={handleDelete}
                  disabled={isPending}
                >
                  {isPending ? 'Deleting…' : 'Delete'}
                </Button>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

export function ApiEndpointsTable({ endpoints }: ApiEndpointsTableProps) {
  const [showModal, setShowModal] = useState(false);
  const router = useRouter();

  function handleClose() {
    setShowModal(false);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-500">
          {endpoints.length === 0
            ? 'No endpoints registered yet.'
            : `${endpoints.length} endpoint${endpoints.length !== 1 ? 's' : ''}`}
        </p>
        <Button size="sm" className="gap-1.5" onClick={() => setShowModal(true)}>
          <Plus className="w-4 h-4" />
          Register Endpoint
        </Button>
      </div>

      {endpoints.length > 0 && (
        <div className="rounded-xl border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  {['Name', 'Method', 'Path', 'Required Scope', 'Status', 'Registered', 'Actions'].map(
                    (h) => (
                      <th
                        key={h}
                        className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap"
                      >
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {endpoints.map((ep) => (
                  <EndpointRow key={ep.id} endpoint={ep} />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showModal && <RegisterEndpointModal onClose={handleClose} />}
    </div>
  );
}
