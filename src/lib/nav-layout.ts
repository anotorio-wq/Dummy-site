export type NavLayout = 'topnav' | 'sidenav';

export function getNavLayout(): NavLayout {
  const val = process.env['NEXT_PUBLIC_NAV_LAYOUT'];
  if (val === 'sidenav') return 'sidenav';
  return 'topnav';
}
