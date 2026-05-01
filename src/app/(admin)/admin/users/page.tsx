import { clerkClient } from '@clerk/nextjs/server';
import { requireAdmin } from '@/lib/admin';
import { prisma } from '@/lib/prisma';
import { Prisma, type UserRole } from '@prisma/client';
import { Users } from 'lucide-react';
import { RoleSelect } from '@/components/admin/role-select';
import { SyncUserButton } from '@/components/admin/sync-user-button';

type SyncedUser = {
  status: 'synced';
  clerkId: string;
  dbId: string;
  email: string;
  name: string | null;
  role: UserRole;
  createdAt: Date;
};

type UnsyncedUser = {
  status: 'not_synced';
  clerkId: string;
  email: string;
  name: string | null;
  createdAt: Date;
};

type MergedUser = SyncedUser | UnsyncedUser;

export default async function AdminUsersPage() {
  await requireAdmin();

  let mergedUsers: MergedUser[] = [];
  let fetchError: string | null = null;

  try {
    const [client, dbUsers] = await Promise.all([
      clerkClient(),
      prisma.user.findMany({
        select: { id: true, clerkUserId: true, email: true, name: true, role: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 500,
      }).catch((err) => {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2021') {
          throw new Error('migrations_needed');
        }
        throw err;
      }),
    ]);

    const { data: clerkUsers } = await client.users.getUserList({ limit: 100, orderBy: '-created_at' });

    const dbByClerkId = new Map(dbUsers.map((u) => [u.clerkUserId, u]));

    mergedUsers = clerkUsers.map((cu): MergedUser => {
      const email = cu.emailAddresses[0]?.emailAddress ?? '';
      const name = `${cu.firstName ?? ''} ${cu.lastName ?? ''}`.trim() || null;
      const createdAt = new Date(cu.createdAt);
      const db = dbByClerkId.get(cu.id);

      if (db) {
        return { status: 'synced', clerkId: cu.id, dbId: db.id, email, name, role: db.role, createdAt };
      }
      return { status: 'not_synced', clerkId: cu.id, email, name, createdAt };
    });
  } catch (err) {
    fetchError = err instanceof Error ? err.message : 'Failed to load users';
  }

  const syncedCount = mergedUsers.filter((u) => u.status === 'synced').length;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between pb-6 border-b border-gray-200">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Users</h1>
          {!fetchError && (
            <p className="text-sm text-gray-500 mt-1">
              {mergedUsers.length} Clerk user{mergedUsers.length !== 1 ? 's' : ''} · {syncedCount} synced to DB
            </p>
          )}
        </div>
      </div>

      {fetchError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6">
          {fetchError === 'migrations_needed' ? (
            <>
              <p className="text-sm font-medium text-red-800">Database tables not found</p>
              <p className="text-xs text-red-500 mt-2">
                Run <code className="font-mono font-semibold">pnpm db:migrate</code> in your terminal to create the tables, then refresh.
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-red-800">Failed to load users</p>
              <p className="text-xs text-red-600 mt-1 font-mono">{fetchError}</p>
            </>
          )}
        </div>
      ) : mergedUsers.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-white p-12 text-center">
          <div className="p-3 rounded-full bg-gray-100 mb-4">
            <Users className="w-6 h-6 text-gray-400" />
          </div>
          <h3 className="text-sm font-medium text-gray-900">No users in Clerk</h3>
          <p className="text-xs text-gray-500 mt-1 max-w-xs">
            Users will appear here once they are added to your Clerk application.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-gray-50/80 border-b border-gray-200">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Name</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Email</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Role</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Joined</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {mergedUsers.map((user) => (
                <tr key={user.clerkId} className="hover:bg-gray-50/50 transition-colors">
                  <td className="px-4 py-3 font-medium text-gray-900">
                    {user.name ?? '—'}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{user.email}</td>
                  <td className="px-4 py-3">
                    {user.status === 'synced' ? (
                      <RoleSelect userId={user.dbId} currentRole={user.role} />
                    ) : (
                      <span className="text-xs text-gray-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-500 font-mono text-xs">
                    {user.createdAt.toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">
                    {user.status === 'synced' ? (
                      <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-green-100 text-green-700">
                        Synced
                      </span>
                    ) : (
                      <SyncUserButton clerkUserId={user.clerkId} />
                    )}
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
