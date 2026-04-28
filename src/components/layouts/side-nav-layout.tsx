'use client';

import { useState } from 'react';
import { ProveliBar } from './proveli-bar';
import { Sidebar } from './sidebar';

export function SideNavLayout({ children }: { children: React.ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="min-h-screen" style={{ backgroundColor: 'hsl(210, 20%, 98%)' }}>
      <ProveliBar onMenuClick={() => setDrawerOpen(true)} />

      <div className="flex">
        {/* Desktop sidebar — fixed, visible lg+ */}
        <aside
          className="hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:top-[54px]
                     lg:w-60 xl:w-64 border-r border-gray-100
                     bg-white/90 backdrop-blur-sm z-30"
        >
          <Sidebar />
        </aside>

        {/* Mobile drawer — slides in over content */}
        {drawerOpen && (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/25 backdrop-blur-sm lg:hidden"
              onClick={() => setDrawerOpen(false)}
              aria-hidden
            />
            <div
              className="fixed inset-y-0 left-0 z-50 w-72 bg-white shadow-2xl
                         lg:hidden flex flex-col
                         animate-in slide-in-from-left duration-200"
            >
              <Sidebar
                onNavigate={() => setDrawerOpen(false)}
                showCloseButton
                onClose={() => setDrawerOpen(false)}
              />
            </div>
          </>
        )}

        {/* Main content — full width mobile, offset on desktop */}
        <main className="flex-1 lg:pl-60 xl:pl-64 min-w-0">
          <div className="px-4 py-6 sm:px-6 lg:px-8 max-w-7xl mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
