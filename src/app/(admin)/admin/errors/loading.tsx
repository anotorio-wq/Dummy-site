import { Skeleton } from '@/components/ui/skeleton';
import { TableSkeleton } from '@/components/skeletons/table-skeleton';

export default function ErrorsLoading() {
  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex items-center justify-between pb-6 border-b border-gray-200">
        <div className="space-y-2">
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-4 w-36" />
        </div>
      </div>
      <TableSkeleton rows={8} />
    </div>
  );
}
