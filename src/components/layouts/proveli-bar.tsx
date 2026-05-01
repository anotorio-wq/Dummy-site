'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Menu } from 'lucide-react';
import { UserButton } from '@clerk/nextjs';

const APP_NAME = process.env['NEXT_PUBLIC_APP_NAME'] ?? 'App';
const DEPT = process.env['NEXT_PUBLIC_DEPT'] ?? 'shared';
const BRAND = process.env['NEXT_PUBLIC_BRAND'] ?? '';

interface DeptPillProps {
  dept: string;
}

function DeptPill({ dept }: DeptPillProps) {
  return (
    <span
      className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium"
      style={{
        background: 'color-mix(in srgb, var(--dept) 12%, transparent)',
        color: 'var(--dept-dark)',
      }}
    >
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ background: 'var(--dept)' }}
      />
      {dept}
    </span>
  );
}

interface BrandPillProps {
  brand: string;
}

function BrandPill({ brand }: BrandPillProps) {
  return (
    <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600">
      {brand}
    </span>
  );
}

interface ProveliBarProps {
  onMenuClick?: () => void;
}

export function ProveliBar({ onMenuClick }: ProveliBarProps) {
  return (
    <nav
      className="sticky top-0 z-50 bg-white border-b border-gray-100 h-[54px]
                 px-4 sm:px-6 flex items-center justify-between relative"
      aria-label="Proveli navigation"
    >
      {/* Left */}
      <div className="flex items-center gap-3 min-w-0">
        {/* Hamburger — mobile only */}
        {onMenuClick && (
          <button
            onClick={onMenuClick}
            className="lg:hidden p-2 -ml-1 rounded-lg hover:bg-gray-100 transition-colors
                       min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5 text-gray-600" />
          </button>
        )}

        <Link href="https://proveli-app.com" className="flex items-center shrink-0">
          <Image
            src="/Proveli_Logo_New_PNG.png"
            alt="Proveli"
            width={110}
            height={32}
            className="object-contain"
          />
        </Link>

        <div className="hidden sm:block w-px h-5 bg-gray-200 shrink-0" />

        <span className="text-sm font-medium text-gray-700 truncate max-w-[140px] sm:max-w-none">
          {APP_NAME}
        </span>

        <div className="hidden sm:flex items-center gap-2">
          <DeptPill dept={DEPT} />
          {BRAND && <BrandPill brand={BRAND} />}
        </div>
      </div>

      {/* Right */}
      <div className="flex items-center gap-3 shrink-0">
        <UserButton afterSignOutUrl="/sign-in" />
      </div>

      {/* Dept accent — bottom edge: Proveli navy → dept color */}
      <div
        className="absolute bottom-0 left-0 right-0 h-[2.5px]"
        style={{ background: 'linear-gradient(to right, var(--proveli-800), var(--dept))' }}
      />
    </nav>
  );
}
