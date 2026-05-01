'use client';

import { useState, useTransition } from 'react';
import { UserRole } from '@prisma/client';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { updateUserRole } from '@/app/(admin)/admin/users/actions';

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Admin',
  MANAGER: 'Manager',
  MEMBER: 'Member',
  VIEWER: 'Viewer',
};

const ROLE_COLORS: Record<UserRole, string> = {
  ADMIN: 'bg-red-100 text-red-700',
  MANAGER: 'bg-purple-100 text-purple-700',
  MEMBER: 'bg-blue-100 text-blue-700',
  VIEWER: 'bg-gray-100 text-gray-600',
};

interface RoleSelectProps {
  userId: string;
  currentRole: UserRole;
}

export function RoleSelect({ userId, currentRole }: RoleSelectProps) {
  const [role, setRole] = useState<UserRole>(currentRole);
  const [isPending, startTransition] = useTransition();

  function handleChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const newRole = e.target.value as UserRole;
    const previousRole = role;
    setRole(newRole);

    startTransition(async () => {
      const result = await updateUserRole(userId, newRole);
      if (result.success) {
        toast.success('Role updated');
      } else {
        setRole(previousRole);
        const msg = typeof result.error === 'string' ? result.error : 'Failed to update role';
        toast.error(msg);
      }
    });
  }

  return (
    <select
      value={role}
      onChange={handleChange}
      disabled={isPending}
      className="text-xs rounded-md border border-gray-200 bg-white px-2 py-1
                 disabled:opacity-50 disabled:cursor-not-allowed
                 focus:outline-none focus:ring-2 focus:ring-[var(--dept)]
                 cursor-pointer transition-opacity min-h-[32px]"
    >
      {(Object.keys(ROLE_LABELS) as UserRole[]).map((value) => (
        <option key={value} value={value}>
          {ROLE_LABELS[value]}
        </option>
      ))}
    </select>
  );
}

interface RoleBadgeProps {
  role: UserRole;
  className?: string;
}

export function RoleBadge({ role, className }: RoleBadgeProps) {
  return (
    <span
      className={cn(
        'text-xs font-medium px-2 py-0.5 rounded-full',
        ROLE_COLORS[role],
        className,
      )}
    >
      {ROLE_LABELS[role]}
    </span>
  );
}
