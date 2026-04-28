import { auth } from '@clerk/nextjs/server';
import { Settings } from 'lucide-react';

export default async function SettingsPage() {
  const { userId } = await auth();
  if (!userId) return null;

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex items-center justify-between pb-6 border-b border-gray-100">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-gray-900 tracking-tight">
            Settings
          </h1>
          <p className="text-sm text-gray-500 mt-1">Manage your application settings.</p>
        </div>
      </div>

      {/* Empty state */}
      <div
        className="flex flex-col items-center justify-center rounded-xl
                   border border-dashed border-gray-200
                   bg-gradient-to-br from-white to-gray-50/50 p-12 text-center"
      >
        <div className="p-3 rounded-full mb-4" style={{ background: 'color-mix(in srgb, var(--dept) 10%, transparent)' }}>
          <Settings className="w-6 h-6" style={{ color: 'var(--dept)' }} />
        </div>
        <h3 className="text-sm font-medium text-gray-900">Settings coming soon</h3>
        <p className="text-xs text-gray-500 mt-1 max-w-xs">
          Add your application settings panels here.
        </p>
      </div>
    </div>
  );
}
