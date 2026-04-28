import { cn } from '@/lib/utils';

interface ProveliMarkProps {
  className?: string;
}

export function ProveliMark({ className }: ProveliMarkProps) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('shrink-0', className)}
      aria-hidden
    >
      {/* Outer ring */}
      <circle cx="20" cy="20" r="18" stroke="#1A3A6E" strokeWidth="2" />
      {/* Inner orbital ring */}
      <ellipse
        cx="20"
        cy="20"
        rx="18"
        ry="7"
        stroke="#8A9CB5"
        strokeWidth="1.5"
        transform="rotate(-30 20 20)"
      />
      {/* Center dot */}
      <circle cx="20" cy="20" r="4" fill="#1B4FD8" />
      {/* Orbital node */}
      <circle cx="32" cy="14" r="2.5" fill="#1A3A6E" />
    </svg>
  );
}
