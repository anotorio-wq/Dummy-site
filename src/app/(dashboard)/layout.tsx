import { auth } from '@clerk/nextjs/server';
import { getNavLayout } from '@/lib/nav-layout';
import { isAdmin } from '@/lib/admin';
import { prisma } from '@/lib/prisma';
import { getPermittedRoutes } from '@/lib/nav-permissions';
import { SideNavLayout } from '@/components/layouts/side-nav-layout';
import { TopNavLayout } from '@/components/layouts/top-nav-layout';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { userId } = await auth();
  const admin = await isAdmin();

  let permittedRoutes: string[] | undefined;

  if (!admin && userId) {
    const dbUser = await prisma.user.findUnique({
      where: { clerkUserId: userId },
      select: { role: true },
    });

    if (dbUser) {
      const permitted = await getPermittedRoutes(dbUser.role);
      permittedRoutes = Array.from(permitted);
    }
  }

  const layout = getNavLayout();

  if (layout === 'sidenav') {
    return <SideNavLayout permittedRoutes={permittedRoutes}>{children}</SideNavLayout>;
  }

  return <TopNavLayout permittedRoutes={permittedRoutes}>{children}</TopNavLayout>;
}
