'use client';

import { useState, useTransition, useRef } from 'react';
import { X, Copy, Check, KeyRound, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createApiKey } from '@/app/(admin)/admin/api/actions';
import { cn } from '@/lib/utils';

interface CreateKeyModalProps {
  onClose: () => void;
}

type Stage = 'form' | 'reveal';

export function CreateKeyModal({ onClose }: CreateKeyModalProps) {
  const [stage, setStage] = useState<Stage>('form');
  const [rawKey, setRawKey] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [isPending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await createApiKey(formData);
      if (result.error) {
        setError(result.error);
        return;
      }
      if (result.raw) {
        setRawKey(result.raw);
        setStage('reveal');
      }
    });
  }

  async function handleCopy() {
    await navigator.clipboard.writeText(rawKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden
      />

      <div
        className={cn(
          'relative bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl w-full sm:max-w-md',
          'max-h-[90vh] overflow-y-auto',
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-gray-500" />
            <h2 className="text-base font-semibold text-gray-900">
              {stage === 'form' ? 'Create API Key' : 'Copy Your Key'}
            </h2>
          </div>
          {stage === 'reveal' && (
            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-gray-100 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
              aria-label="Close"
            >
              <X className="w-4 h-4 text-gray-500" />
            </button>
          )}
        </div>

        {stage === 'form' ? (
          <form ref={formRef} onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="key-name">Key Name</Label>
              <Input
                id="key-name"
                name="name"
                placeholder="e.g. HallABCD Integration"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="service-id">Service ID</Label>
              <Input
                id="service-id"
                name="serviceId"
                placeholder="e.g. hall-abcd"
                pattern="[a-z0-9-]+"
                title="Lowercase letters, numbers, and hyphens only"
                required
              />
              <p className="text-xs text-gray-400">Lowercase letters, numbers, hyphens only</p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="scopes">Scopes</Label>
              <Input
                id="scopes"
                name="scopes"
                placeholder="all  or  forms:write,data:read"
                defaultValue="all"
              />
              <p className="text-xs text-gray-400">
                Comma-separated scopes, or <code className="font-mono">all</code> for full access
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="expires-at">Expiry (optional)</Label>
              <Input id="expires-at" name="expiresAt" type="date" />
            </div>

            {error && (
              <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>
            )}

            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={onClose}
                disabled={isPending}
              >
                Cancel
              </Button>
              <Button type="submit" className="flex-1" disabled={isPending}>
                {isPending ? 'Creating…' : 'Create Key'}
              </Button>
            </div>
          </form>
        ) : (
          <div className="px-6 py-5 space-y-5">
            {/* Warning */}
            <div className="flex gap-3 p-4 bg-amber-50 border border-amber-200 rounded-xl">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-sm text-amber-800 font-medium">
                This key will never be shown again. Copy it now and store it securely.
              </p>
            </div>

            {/* Key display */}
            <div className="space-y-2">
              <Label>API Key</Label>
              <div className="flex items-center gap-2">
                <code className="flex-1 text-xs bg-gray-50 border border-gray-200 rounded-lg px-3 py-3 break-all font-mono text-gray-800 select-all">
                  {rawKey}
                </code>
              </div>
              <Button
                onClick={handleCopy}
                variant="outline"
                className="w-full gap-2"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-green-600" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    Copy to Clipboard
                  </>
                )}
              </Button>
            </div>

            <Button onClick={onClose} className="w-full">
              Done
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
