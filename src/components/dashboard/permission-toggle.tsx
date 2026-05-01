'use client';

import { useState, useTransition } from 'react';
import type { UserRole } from '@prisma/client';
import { toast } from 'sonner';
import { toggleNavPermission } from '@/app/(dashboard)/dashboard/settings/actions';

interface PermissionToggleProps {
  role: UserRole;
  route: string;
  enabled: boolean;
  disabled?: boolean;
}

export function PermissionToggle({ role, route, enabled: initial, disabled }: PermissionToggleProps) {
  const [enabled, setEnabled] = useState(initial);
  const [isPending, startTransition] = useTransition();

  function handleChange(next: boolean) {
    const prev = enabled;
    setEnabled(next);

    startTransition(async () => {
      const result = await toggleNavPermission(role, route, next);
      if (!result.success) {
        setEnabled(prev);
        const msg = typeof result.error === 'string' ? result.error : 'Failed to save';
        toast.error(msg);
      }
    });
  }

  const isDisabled = disabled || isPending;

  return (
    <button
      role="switch"
      aria-checked={enabled}
      disabled={isDisabled}
      onClick={() => handleChange(!enabled)}
      className={[
        'relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent',
        'transition-colors duration-200 focus-visible:outline-none',
        'focus-visible:ring-2 focus-visible:ring-[var(--dept)] focus-visible:ring-offset-2',
        'disabled:opacity-40 disabled:cursor-not-allowed',
        enabled ? 'bg-[var(--dept)]' : 'bg-gray-200',
      ].join(' ')}
    >
      <span
        className={[
          'pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow',
          'transform transition-transform duration-200',
          enabled ? 'translate-x-4' : 'translate-x-0',
        ].join(' ')}
      />
    </button>
  );
}
