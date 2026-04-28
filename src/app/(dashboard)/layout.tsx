import { getNavLayout } from '@/lib/nav-layout';
import { SideNavLayout } from '@/components/layouts/side-nav-layout';
import { TopNavLayout } from '@/components/layouts/top-nav-layout';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const layout = getNavLayout();

  if (layout === 'sidenav') {
    return <SideNavLayout>{children}</SideNavLayout>;
  }

  return <TopNavLayout>{children}</TopNavLayout>;
}
