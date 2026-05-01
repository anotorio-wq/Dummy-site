'use client';

import { useState, useTransition } from 'react';
import { Plus, ToggleLeft, ToggleRight, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CreateKeyModal } from './create-key-modal';
import { toggleApiKey, revokeApiKey } from '@/app/(admin)/admin/api/actions';
import { useRouter } from 'next/navigation';
import type { ApiKey } from '@prisma/client';

interface ApiKeysTableProps {
  keys: ApiKey[];
}

function StatusBadge({ apiKey }: { apiKey: ApiKey }) {
  if (apiKey.revokedAt) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-red-50 text-red-700">
        Revoked
      </span>
    );
  }
  if (!apiKey.enabled) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600">
        Disabled
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-green-50 text-green-700">
      Active
    </span>
  );
}

function KeyRow({ apiKey }: { apiKey: ApiKey }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [showRevoke, setShowRevoke] = useState(false);

  const isRevoked = !!apiKey.revokedAt;

  function handleToggle() {
    startTransition(async () => {
      await toggleApiKey(apiKey.id, !apiKey.enabled);
      router.refresh();
    });
  }

  function handleRevoke() {
    startTransition(async () => {
      await revokeApiKey(apiKey.id);
      setShowRevoke(false);
      router.refresh();
    });
  }

  return (
    <>
      <tr className="border-b border-gray-100 hover:bg-gray-50/50 transition-colors">
        <td className="px-4 py-3">
          <div>
            <p className="text-sm font-medium text-gray-900">{apiKey.name}</p>
            <p className="text-xs text-gray-400">{apiKey.serviceId}</p>
          </div>
        </td>
        <td className="px-4 py-3">
          <code className="text-xs font-mono bg-gray-100 px-2 py-0.5 rounded text-gray-700">
            {apiKey.prefix}…
          </code>
        </td>
        <td className="px-4 py-3">
          <div className="flex flex-wrap gap-1">
            {apiKey.scopes.length === 0 || apiKey.scopes.includes('all') ? (
              <span className="text-xs text-gray-500 italic">all</span>
            ) : (
              apiKey.scopes.map((s) => (
                <span
                  key={s}
                  className="text-xs bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded font-mono"
                >
                  {s}
                </span>
              ))
            )}
          </div>
        </td>
        <td className="px-4 py-3">
          <StatusBadge apiKey={apiKey} />
        </td>
        <td className="px-4 py-3 text-xs text-gray-500">
          {apiKey.lastUsedAt ? new Date(apiKey.lastUsedAt).toLocaleDateString() : '—'}
        </td>
        <td className="px-4 py-3 text-xs text-gray-500">
          {new Date(apiKey.createdAt).toLocaleDateString()}
        </td>
        <td className="px-4 py-3">
          {!isRevoked && (
            <div className="flex items-center gap-2">
              <button
                onClick={handleToggle}
                disabled={isPending}
                className="p-1.5 rounded hover:bg-gray-100 transition-colors min-w-[32px] min-h-[32px] flex items-center justify-center text-gray-500 hover:text-gray-700"
                aria-label={apiKey.enabled ? 'Disable key' : 'Enable key'}
                title={apiKey.enabled ? 'Disable' : 'Enable'}
              >
                {apiKey.enabled ? (
                  <ToggleRight className="w-4 h-4 text-green-600" />
                ) : (
                  <ToggleLeft className="w-4 h-4 text-gray-400" />
                )}
              </button>
              <button
                onClick={() => setShowRevoke(true)}
                disabled={isPending}
                className="p-1.5 rounded hover:bg-red-50 transition-colors min-w-[32px] min-h-[32px] flex items-center justify-center text-gray-400 hover:text-red-600"
                aria-label="Revoke key"
                title="Revoke"
              >
                <AlertTriangle className="w-4 h-4" />
              </button>
            </div>
          )}
        </td>
      </tr>

      {/* Revoke confirmation */}
      {showRevoke && (
        <tr>
          <td colSpan={7} className="px-4 py-3 bg-red-50">
            <div className="flex items-center justify-between gap-4">
              <p className="text-sm text-red-700 font-medium">
                Revoke <span className="font-semibold">{apiKey.name}</span>? This cannot be undone.
              </p>
              <div className="flex gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowRevoke(false)}
                  disabled={isPending}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={handleRevoke}
                  disabled={isPending}
                >
                  {isPending ? 'Revoking…' : 'Revoke'}
                </Button>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

export function ApiKeysTable({ keys }: ApiKeysTableProps) {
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
          {keys.length === 0 ? 'No API keys yet.' : `${keys.length} key${keys.length !== 1 ? 's' : ''}`}
        </p>
        <Button size="sm" className="gap-1.5" onClick={() => setShowModal(true)}>
          <Plus className="w-4 h-4" />
          Create Key
        </Button>
      </div>

      {keys.length > 0 && (
        <div className="rounded-xl border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  {['Name / Service', 'Prefix', 'Scopes', 'Status', 'Last Used', 'Created', 'Actions'].map(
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
                {keys.map((k) => (
                  <KeyRow key={k.id} apiKey={k} />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showModal && <CreateKeyModal onClose={handleClose} />}
    </div>
  );
}
