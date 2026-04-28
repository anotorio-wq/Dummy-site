import { ProveliBar } from './proveli-bar';
import { TopNav } from './top-nav';

export function TopNavLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-white via-blue-50/10 to-white">
      <ProveliBar />
      <TopNav />
      <main className="px-4 py-6 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">{children}</div>
      </main>
    </div>
  );
}
