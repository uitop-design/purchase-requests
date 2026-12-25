import { Bookmark, Plus } from 'lucide-react';
import { Link, NavLink, Outlet } from 'react-router';
import { cn } from '../lib/cn';
import { useApprovals } from '../lib/queries';
import { useSession } from '../lib/session';
import { UserSwitcher } from './UserSwitcher';
import { buttonClass } from './ui';

const NAV = [
  { to: '/', label: 'Overview' },
  { to: '/requests', label: 'Requests' },
  { to: '/approvals', label: 'Approvals' },
  { to: '/orders', label: 'Orders' },
  { to: '/limits', label: 'Limits' },
  { to: '/suppliers', label: 'Suppliers' },
];

export function Layout() {
  const { user } = useSession();
  const waiting = useApprovals().data?.waiting.length ?? 0;

  return (
    <div className="min-h-screen">
      <header className="bg-stone-900 text-stone-300">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center gap-8 px-8">
          <Link
            to="/"
            className="flex items-center gap-2 font-display text-lg font-bold text-white"
          >
            <Bookmark className="h-5 w-5 fill-orange-600 text-orange-600" />
            Purchase Requests
          </Link>
          <nav className="flex h-full flex-1 gap-6">
            {NAV.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-1.5 border-b-4 border-transparent pt-1 text-sm font-semibold hover:text-white',
                    isActive && 'border-orange-600 text-white',
                  )
                }
              >
                {label}
                {to === '/approvals' && waiting > 0 && (
                  <span className="tabular rounded-sm bg-orange-600 px-1.5 text-xs text-white">
                    {waiting}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
          <Link to="/requests/new" className={buttonClass('primary')}>
            <Plus className="h-4 w-4" /> New request
          </Link>
          <UserSwitcher />
        </div>
      </header>
      {/* Forms and dialogs start fresh when somebody else takes over. */}
      <main key={user.id} className="mx-auto max-w-[1320px] px-8 py-8">
        <Outlet />
      </main>
    </div>
  );
}
