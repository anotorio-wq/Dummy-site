'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { X, LayoutDashboard, Settings, ShieldAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { NavGroup } from '@/types';

interface SidebarProps {
  groups?: NavGroup[];
  onNavigate?: () => void;
  showCloseButton?: boolean;
  onClose?: () => void;
}

export const DEFAULT_GROUPS: NavGroup[] = [
  {
    items: [{ label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'App',
    items: [
      { label: 'Settings', href: '/dashboard/settings', icon: Settings },
    ],
  },
  {
    label: 'System',
    items: [{ label: 'Admin', href: '/admin', icon: ShieldAlert }],
  },
];

export function Sidebar({
  groups = DEFAULT_GROUPS,
  onNavigate,
  showCloseButton,
  onClose,
}: SidebarProps) {
  const pathname = usePathname();

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Mobile close button */}
      {showCloseButton && (
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 shrink-0">
          <span className="text-sm font-medium text-gray-700">Navigation</span>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-gray-100 transition-colors
                       min-w-[44px] min-h-[44px] flex items-center justify-center"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4 text-gray-500" />
          </button>
        </div>
      )}

      {/* Nav items — scrollable */}
      <nav
        className="flex-1 overflow-y-auto py-4 px-3 space-y-6"
        aria-label="Sidebar navigation"
      >
        {groups.map((group, gi) => (
          <div key={gi}>
            {group.label && (
              <p className="px-3 mb-1 text-[10px] font-semibold uppercase tracking-widest text-gray-400">
                {group.label}
              </p>
            )}

            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const isActive =
                  pathname === item.href ||
                  (item.href !== '/dashboard' && pathname.startsWith(item.href));
                const Icon = item.icon;

                return (
                  <li key={item.href} className="relative">
                    <Link
                      href={item.href}
                      {...(onNavigate ? { onClick: onNavigate } : {})}
                      className={cn(
                        'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm',
                        'transition-colors min-h-[44px]',
                        isActive
                          ? 'font-medium'
                          : 'font-normal text-gray-600 hover:bg-gray-50 hover:text-gray-900',
                      )}
                      style={
                        isActive
                          ? {
                              background:
                                'color-mix(in srgb, var(--dept) 10%, transparent)',
                              color: 'var(--dept-dark)',
                            }
                          : undefined
                      }
                      aria-current={isActive ? 'page' : undefined}
                    >
                      {/* Active left bar */}
                      <span
                        className={cn(
                          'absolute left-0 w-[3px] rounded-r-full h-6 transition-opacity',
                          isActive ? 'opacity-100' : 'opacity-0',
                        )}
                        style={{
                          background: 'linear-gradient(to bottom, var(--dept), var(--dept-dark))',
                        }}
                      />

                      {Icon && (
                        <span
                          className="shrink-0"
                          style={isActive ? { color: 'var(--dept)' } : undefined}
                        >
                          <Icon className={cn('h-4 w-4', !isActive && 'text-gray-400')} />
                        </span>
                      )}

                      <span className="flex-1 truncate">{item.label}</span>

                      {item.badge !== undefined && (
                        <span className="ml-auto text-xs font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 min-w-[20px] text-center">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="shrink-0 border-t border-gray-100 p-4">
        <p className="text-xs text-gray-400 text-center truncate">
          {process.env['NEXT_PUBLIC_APP_NAME'] ?? 'App Boilerplate'}
        </p>
      </div>
    </div>
  );
}
