import { ProveliBar } from './proveli-bar';
import { TopNav, DEFAULT_ITEMS } from './top-nav';

interface TopNavLayoutProps {
  children: React.ReactNode;
  permittedRoutes?: string[] | undefined;
}

export function TopNavLayout({ children, permittedRoutes }: TopNavLayoutProps) {
  const items = permittedRoutes
    ? DEFAULT_ITEMS.filter((item) => permittedRoutes.includes(item.href))
    : DEFAULT_ITEMS;

  return (
    <div className="min-h-screen bg-gradient-to-br from-white via-blue-50/10 to-white">
      <ProveliBar />
      <div className="sticky top-[54px] z-40 bg-white">
        <TopNav items={items} />
      </div>
      <main className="px-4 py-6 sm:px-6 lg:px-6">
        {children}
      </main>
    </div>
  );
}
