import { currentUser } from '@clerk/nextjs/server';

const ADMIN_EMAILS = (process.env['ADMIN_EMAILS'] ?? '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

const APP_NAME = process.env['NEXT_PUBLIC_APP_NAME'] ?? 'app';

export async function isAdmin(): Promise<boolean> {
  const user = await currentUser();
  if (!user) return false;

  const email = user.emailAddresses[0]?.emailAddress?.toLowerCase();
  if (!email) return false;

  if (ADMIN_EMAILS.includes(email)) return true;

  const meta = user.publicMetadata as { role?: string; adminApps?: string[] };
  if (meta.role !== 'admin') return false;

  return (
    meta.adminApps?.includes('all') === true ||
    meta.adminApps?.includes(APP_NAME) === true
  );
}

export async function requireAdmin(): Promise<void> {
  const admin = await isAdmin();
  if (!admin) throw new Error('Forbidden');
}
