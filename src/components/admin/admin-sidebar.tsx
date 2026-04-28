'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, AlertTriangle, Users, ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { href: '/admin', label: 'Overview', icon: LayoutDashboard, exact: true },
  { href: '/admin/errors', label: 'Error Logs', icon: AlertTriangle, exact: false },
  { href: '/admin/users', label: 'Users', icon: Users, exact: false },
];

export function AdminSidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden lg:flex lg:flex-col w-56 shrink-0 border-r border-gray-200 bg-white min-h-screen">
      {/* Header */}
      <div className="p-4 border-b border-gray-200">
        <p className="text-xs font-bold uppercase tracking-widest text-gray-400">Admin Panel</p>
      </div>

      {/* Nav */}
      <nav className="flex-1 p-3 space-y-0.5" aria-label="Admin navigation">
        {NAV_ITEMS.map((item) => {
          const isActive = item.exact ? pathname === item.href : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors min-h-[44px]',
                isActive
                  ? 'font-medium bg-gray-100 text-gray-900'
                  : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900',
              )}
              aria-current={isActive ? 'page' : undefined}
            >
              <item.icon className={cn('h-4 w-4 shrink-0', isActive ? 'text-gray-700' : 'text-gray-400')} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Back to app */}
      <div className="p-3 border-t border-gray-200">
        <Link
          href="/dashboard"
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-gray-500 hover:bg-gray-50 hover:text-gray-700 transition-colors min-h-[44px]"
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          Back to app
        </Link>
      </div>
    </aside>
  );
}
