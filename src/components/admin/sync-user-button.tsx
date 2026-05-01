'use client';

import { useTransition } from 'react';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { syncClerkUser } from '@/app/(admin)/admin/users/actions';

interface SyncUserButtonProps {
  clerkUserId: string;
}

export function SyncUserButton({ clerkUserId }: SyncUserButtonProps) {
  const [isPending, startTransition] = useTransition();

  function handleSync() {
    startTransition(async () => {
      const result = await syncClerkUser(clerkUserId);
      if (result.success) {
        toast.success('User synced to database');
      } else {
        const msg = typeof result.error === 'string' ? result.error : 'Sync failed';
        toast.error(msg);
      }
    });
  }

  return (
    <button
      onClick={handleSync}
      disabled={isPending}
      className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-md
                 border border-gray-200 bg-white text-gray-600
                 hover:bg-gray-50 hover:text-gray-900 transition-colors
                 disabled:opacity-50 disabled:cursor-not-allowed min-h-[32px]"
    >
      <RefreshCw className={`h-3 w-3 ${isPending ? 'animate-spin' : ''}`} />
      {isPending ? 'Syncing…' : 'Sync'}
    </button>
  );
}
