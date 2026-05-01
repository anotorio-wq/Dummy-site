'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import type { NavItem } from '@/types';

interface TopNavProps {
  items?: NavItem[];
}

export const DEFAULT_ITEMS: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard' },
  { label: 'Settings', href: '/dashboard/settings' },
];

export function TopNav({ items = DEFAULT_ITEMS }: TopNavProps) {
  const pathname = usePathname();

  return (
    <nav
      className="bg-white border-b border-gray-100 px-4 sm:px-6 lg:px-8"
      aria-label="App navigation"
    >
      <div className="max-w-7xl mx-auto">
        <ul className="flex items-center gap-1 overflow-x-auto scrollbar-none -mb-px">
          {items.map((item) => {
            const isActive =
              pathname === item.href ||
              (item.href !== '/dashboard' && pathname.startsWith(item.href));

            return (
              <li key={item.href} className="shrink-0">
                <Link
                  href={item.href}
                  className={cn(
                    'flex items-center gap-2 px-4 py-3 text-sm font-medium',
                    'border-b-2 transition-colors whitespace-nowrap',
                    'min-h-[44px]',
                    isActive
                      ? 'border-[var(--dept)] text-gray-900'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-200',
                  )}
                  aria-current={isActive ? 'page' : undefined}
                >
                  {item.icon && (
                    <item.icon
                      className={cn('h-4 w-4', isActive ? 'text-[var(--dept)]' : 'text-gray-400')}
                    />
                  )}
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
