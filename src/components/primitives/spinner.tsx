import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const SIZE_CLASSES = {
  sm: 'h-3 w-3',
  md: 'h-4 w-4',
  lg: 'h-6 w-6',
  xl: 'h-8 w-8',
} as const;

interface SpinnerProps {
  size?: keyof typeof SIZE_CLASSES;
  className?: string;
}

export function Spinner({ size = 'md', className }: SpinnerProps) {
  return (
    <Loader2
      className={cn('animate-spin text-gray-400', SIZE_CLASSES[size], className)}
      aria-hidden
    />
  );
}

export function PageSpinner() {
  return (
    <div className="flex h-[50vh] w-full items-center justify-center">
      <Spinner size="xl" />
    </div>
  );
}
