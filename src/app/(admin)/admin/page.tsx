import { requireAdmin } from '@/lib/admin';
import Link from 'next/link';
import { AlertTriangle, Users, Shield, ShieldCheck } from 'lucide-react';

const ADMIN_SECTIONS = [
  {
    href: '/admin/errors',
    icon: AlertTriangle,
    label: 'Error Logs',
    description: 'View and resolve client and server errors.',
    color: '#EF4444',
    bg: '#FEF2F2',
  },
  {
    href: '/admin/users',
    icon: Users,
    label: 'Users',
    description: 'View registered users synced from Clerk.',
    color: 'var(--dept)',
    bg: 'color-mix(in srgb, var(--dept) 10%, transparent)',
  },
  {
    href: '/admin/api',
    icon: ShieldCheck,
    label: 'API Management',
    description: 'Manage API keys and internal endpoints for service-to-service communication.',
    color: '#6366F1',
    bg: '#EEF2FF',
  },
];

export default async function AdminPage() {
  await requireAdmin();

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex items-center gap-3 pb-6 border-b border-gray-200">
        <div className="p-2 rounded-lg bg-gray-100">
          <Shield className="w-5 h-5 text-gray-600" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Admin</h1>
          <p className="text-sm text-gray-500 mt-0.5">Platform administration and monitoring.</p>
        </div>
      </div>

      {/* Section cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {ADMIN_SECTIONS.map((section) => (
          <Link
            key={section.href}
            href={section.href}
            className="block rounded-xl border border-gray-200 bg-white p-5 shadow-sm
                       hover:shadow-md hover:-translate-y-0.5 transition-all duration-200"
          >
            <div className="flex items-start gap-4">
              <div className="p-2.5 rounded-lg shrink-0" style={{ background: section.bg }}>
                <section.icon className="w-5 h-5" style={{ color: section.color }} />
              </div>
              <div>
                <p className="font-medium text-gray-900">{section.label}</p>
                <p className="text-sm text-gray-500 mt-0.5">{section.description}</p>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
