import { Suspense } from 'react';
import { auth } from '@clerk/nextjs/server';
import { LayoutDashboard, Users, Activity, TrendingUp } from 'lucide-react';
import { StatCardSkeleton } from '@/components/skeletons/stat-card-skeleton';

interface StatCardProps {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  trend?: string;
}

function StatCard({ label, value, icon: Icon, trend }: StatCardProps) {
  return (
    <div
      className="rounded-xl border border-gray-100 bg-white shadow-sm p-5 border-l-4"
      style={{ borderLeftColor: 'var(--dept)' }}
    >
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">{label}</p>
        <div
          className="p-2 rounded-lg"
          style={{ background: 'color-mix(in srgb, var(--dept) 10%, transparent)' }}
        >
          <Icon className="h-4 w-4" style={{ color: 'var(--dept)' }} />
        </div>
      </div>
      <p className="text-3xl font-bold mt-2" style={{ color: 'var(--dept-dark)' }}>
        {value}
      </p>
      {trend && <p className="text-xs text-gray-500 mt-1">{trend}</p>}
    </div>
  );
}

const STAT_CARDS: StatCardProps[] = [
  { label: 'Total Users', value: '—', icon: Users, trend: 'Connect your data source' },
  { label: 'Active Sessions', value: '—', icon: Activity, trend: 'Connect your data source' },
  { label: 'Revenue', value: '—', icon: TrendingUp, trend: 'Connect your data source' },
  { label: 'Overview', value: '—', icon: LayoutDashboard, trend: 'Connect your data source' },
];

export default async function DashboardPage() {
  const { userId } = await auth();
  if (!userId) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-gray-100">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-gray-900 tracking-tight">
            Dashboard
          </h1>
          <p className="text-sm text-gray-500 mt-1">Welcome to your Proveli app boilerplate.</p>
        </div>
      </div>

      <Suspense fallback={<StatCardSkeleton />}>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {STAT_CARDS.map((card) => (
            <StatCard key={card.label} {...card} />
          ))}
        </div>
      </Suspense>

      <div
        className="flex flex-col items-center justify-center rounded-xl
                   border border-dashed border-gray-200
                   bg-gradient-to-br from-white to-gray-50/50 p-12 text-center"
      >
        <div
          className="p-3 rounded-full mb-4"
          style={{ background: 'color-mix(in srgb, var(--dept) 10%, transparent)' }}
        >
          <LayoutDashboard className="w-6 h-6" style={{ color: 'var(--dept)' }} />
        </div>
        <h3 className="text-sm font-medium text-gray-900">Your content goes here</h3>
        <p className="text-xs text-gray-500 mt-1 max-w-xs">
          Replace this with your app&apos;s main dashboard content. The foundation is all set.
        </p>
      </div>
    </div>
  );
}
