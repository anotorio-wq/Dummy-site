import { Skeleton } from '@/components/ui/skeleton';
import { StatCardSkeleton } from '@/components/skeletons/stat-card-skeleton';

export default function DashboardLoading() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between pb-6 border-b border-gray-100">
        <div className="space-y-2">
          <Skeleton className="h-7 w-32" />
          <Skeleton className="h-4 w-56" />
        </div>
      </div>
      <StatCardSkeleton />
      <Skeleton className="h-48 w-full rounded-xl" />
    </div>
  );
}
