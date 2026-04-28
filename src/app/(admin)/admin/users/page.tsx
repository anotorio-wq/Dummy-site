import { requireAdmin } from '@/lib/admin';
import { prisma } from '@/lib/prisma';
import { Prisma } from '@prisma/client';
import { Users } from 'lucide-react';

export default async function AdminUsersPage() {
  await requireAdmin();

  let users: { id: string; email: string; name: string | null; createdAt: Date }[] = [];
  let dbError: string | null = null;

  try {
    users = await prisma.user.findMany({
      select: { id: true, email: true, name: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2021') {
      dbError = 'migrations_needed';
    } else {
      dbError = err instanceof Error ? err.message : 'Database unavailable';
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between pb-6 border-b border-gray-200">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Users</h1>
          {!dbError && (
            <p className="text-sm text-gray-500 mt-1">
              {users.length} registered user{users.length !== 1 ? 's' : ''} (synced from Clerk)
            </p>
          )}
        </div>
      </div>

      {dbError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6">
          {dbError === 'migrations_needed' ? (
            <>
              <p className="text-sm font-medium text-red-800">Database tables not found</p>
              <p className="text-xs text-red-500 mt-2">
                Run <code className="font-mono font-semibold">pnpm db:migrate</code> in your terminal to create the tables, then refresh.
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-red-800">Database unavailable</p>
              <p className="text-xs text-red-600 mt-1 font-mono">{dbError}</p>
              <p className="text-xs text-red-500 mt-3">
                Check that <code className="font-mono">DATABASE_URL</code> in <code className="font-mono">.env</code> is correct.
              </p>
            </>
          )}
        </div>
      ) : users.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-white p-12 text-center">
          <div className="p-3 rounded-full bg-gray-100 mb-4">
            <Users className="w-6 h-6 text-gray-400" />
          </div>
          <h3 className="text-sm font-medium text-gray-900">No users yet</h3>
          <p className="text-xs text-gray-500 mt-1 max-w-xs">
            Users will appear here after they sign in. Make sure the Clerk webhook is configured.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-gray-50/80 border-b border-gray-200">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Name</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Email</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {users.map((user) => (
                <tr key={user.id} className="hover:bg-gray-50/50 transition-colors">
                  <td className="px-4 py-3 font-medium text-gray-900">
                    {user.name ?? '—'}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{user.email}</td>
                  <td className="px-4 py-3 text-gray-500 font-mono text-xs">
                    {new Date(user.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
