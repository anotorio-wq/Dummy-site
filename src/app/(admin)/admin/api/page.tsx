import { requireAdmin } from '@/lib/admin';
import { prisma } from '@/lib/prisma';
import { KeyRound, Plug, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { ApiKeysTable } from '@/components/admin/api-keys-table';
import { ApiEndpointsTable } from '@/components/admin/api-endpoints-table';

interface ApiPageProps {
  searchParams: Promise<{ tab?: string }>;
}

const TABS = [
  { id: 'keys', label: 'API Keys', icon: KeyRound },
  { id: 'endpoints', label: 'Endpoints', icon: Plug },
] as const;

type TabId = (typeof TABS)[number]['id'];

export default async function ApiManagementPage({ searchParams }: ApiPageProps) {
  await requireAdmin();

  const { tab } = await searchParams;
  const activeTab: TabId = tab === 'endpoints' ? 'endpoints' : 'keys';

  const [keys, endpoints] = await Promise.all([
    prisma.apiKey.findMany({ orderBy: { createdAt: 'desc' } }),
    prisma.apiEndpoint.findMany({ orderBy: { createdAt: 'desc' } }),
  ]);

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex items-center gap-3 pb-6 border-b border-gray-200">
        <div className="p-2 rounded-lg bg-gray-100">
          <ShieldCheck className="w-5 h-5 text-gray-600" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">API Management</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Manage credentials and internal endpoints for service-to-service communication.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="flex gap-1 -mb-px" aria-label="API management tabs">
          {TABS.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <Link
                key={id}
                href={`/admin/api?tab=${id}`}
                className={[
                  'flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap min-h-[44px]',
                  isActive
                    ? 'border-[var(--dept)] text-gray-900'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-200',
                ].join(' ')}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon className={['w-4 h-4', isActive ? 'text-[var(--dept)]' : 'text-gray-400'].join(' ')} />
                {label}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Tab content */}
      <div>
        {activeTab === 'keys' ? (
          <ApiKeysTable keys={keys} />
        ) : (
          <ApiEndpointsTable endpoints={endpoints} />
        )}
      </div>
    </div>
  );
}
