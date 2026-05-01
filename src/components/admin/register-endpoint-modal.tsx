'use client';

import { useState, useTransition } from 'react';
import { X, Plug } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { registerEndpoint } from '@/app/(admin)/admin/api/actions';
import { cn } from '@/lib/utils';

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

const METHOD_COLORS: Record<string, string> = {
  GET: 'text-green-700 bg-green-50',
  POST: 'text-blue-700 bg-blue-50',
  PUT: 'text-yellow-700 bg-yellow-50',
  PATCH: 'text-orange-700 bg-orange-50',
  DELETE: 'text-red-700 bg-red-50',
};

interface RegisterEndpointModalProps {
  onClose: () => void;
}

export function RegisterEndpointModal({ onClose }: RegisterEndpointModalProps) {
  const [error, setError] = useState('');
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await registerEndpoint(formData);
      if (result.error) {
        setError(result.error);
        return;
      }
      onClose();
    });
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
            <Plug className="w-4 h-4 text-gray-500" />
            <h2 className="text-base font-semibold text-gray-900">Register Endpoint</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-gray-100 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
            aria-label="Close"
          >
            <X className="w-4 h-4 text-gray-500" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="ep-name">Endpoint Name</Label>
            <Input id="ep-name" name="name" placeholder="e.g. Form Submission" required />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ep-description">Description (optional)</Label>
            <Input
              id="ep-description"
              name="description"
              placeholder="Brief description of what this endpoint does"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ep-method">HTTP Method</Label>
            <select
              id="ep-method"
              name="method"
              required
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 min-h-[44px]"
            >
              {HTTP_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ep-path">Path</Label>
            <Input
              id="ep-path"
              name="path"
              placeholder="/api/internal/forms"
              required
            />
            <p className="text-xs text-gray-400">Must start with /api/internal/</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ep-scope">Required Scope</Label>
            <Input id="ep-scope" name="scope" placeholder="all" defaultValue="all" />
            <p className="text-xs text-gray-400">
              Calling service must have this scope in their API key
            </p>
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
              {isPending ? 'Registering…' : 'Register'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export { METHOD_COLORS };
