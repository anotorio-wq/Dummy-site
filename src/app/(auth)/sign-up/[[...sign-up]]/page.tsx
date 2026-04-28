import { SignUp } from '@clerk/nextjs';
import Image from 'next/image';
import { AuthShapes } from '@/components/auth/auth-shapes';
import { LayoutDashboard, ShieldCheck, Zap } from 'lucide-react';

const APP_TITLE = process.env['NEXT_PUBLIC_APP_NAME'] ?? 'App Boilerplate';

const FEATURES = [
  {
    icon: LayoutDashboard,
    label: 'Built-in dashboard',
    description: 'Sidenav layout with responsive mobile drawer out of the box.',
  },
  {
    icon: ShieldCheck,
    label: 'Secure by default',
    description: 'Auth, rate limiting, error boundaries, and admin section pre-wired.',
  },
  {
    icon: Zap,
    label: 'Production-ready foundation',
    description: 'Prisma, TanStack Query, Zod, and the full Proveli design system.',
  },
];

export default function SignUpPage() {
  return (
    <div className="flex min-h-screen">
      {/* LEFT — gradient panel */}
      <div
        className="relative hidden lg:flex lg:w-[55%] flex-col justify-between p-12 overflow-hidden"
        style={{
          background:
            'linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px), radial-gradient(ellipse at 75% 20%, rgba(59,110,234,0.35) 0%, transparent 55%), linear-gradient(150deg, #0F2348 0%, #1A3A6E 55%, #162d5a 100%)',
          backgroundSize: '44px 44px, 44px 44px, auto, auto',
        }}
      >
        <AuthShapes />

        {/* Logo */}
        <div className="relative z-10">
          <Image
            src="/Proveli_Logo_New_PNG.png"
            alt="Proveli"
            width={240}
            height={72}
            priority
            className="object-contain brightness-0 invert"
          />
        </div>

        {/* Hero content */}
        <div className="relative z-10 space-y-8">
          <div>
            <h1 className="text-4xl font-display text-white font-medium leading-tight">
              {APP_TITLE}
            </h1>
            <p className="text-white/70 text-base mt-3 max-w-sm leading-relaxed">
              Create your account to get started on the Proveli platform.
            </p>
          </div>

          <div className="space-y-4">
            {FEATURES.map((f) => (
              <div key={f.label} className="flex items-start gap-4">
                <div className="p-2 rounded-lg bg-white/10 backdrop-blur-sm shrink-0">
                  <f.icon className="w-4 h-4 text-white" />
                </div>
                <div>
                  <p className="text-white font-medium text-sm">{f.label}</p>
                  <p className="text-white/60 text-xs mt-0.5">{f.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="relative z-10 text-white/40 text-xs">
          © {new Date().getFullYear()} Proveli, LLC. All rights reserved.
        </p>
      </div>

      {/* RIGHT — form panel */}
      <div
        className="flex flex-1 items-center justify-center p-8"
        style={{
          backgroundColor: '#f9fafb',
          backgroundImage: 'radial-gradient(rgba(15,35,72,0.06) 1.5px, transparent 1.5px)',
          backgroundSize: '22px 22px',
        }}
      >
        <div className="w-full max-w-sm">
          {/* Mobile logo */}
          <div className="lg:hidden mb-8">
            <Image
              src="/Proveli_Logo_New_PNG.png"
              alt="Proveli"
              width={120}
              height={36}
              priority
              className="object-contain"
            />
          </div>

          <SignUp />

          <div className="mt-6 text-center text-xs text-gray-400 space-x-3">
            <a href="/privacy" className="hover:text-gray-600 transition-colors">
              Privacy Policy
            </a>
            <span>·</span>
            <a href="/terms" className="hover:text-gray-600 transition-colors">
              Terms &amp; Conditions
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
