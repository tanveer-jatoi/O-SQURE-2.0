import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { NAV_ITEMS } from '../config/navigation.js';

export function AdminLayout() {
  const { user, logout, hasPermission } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.permission || hasPermission(item.permission)
  );

  const currentNav = visibleItems.find((item) =>
    item.exact ? location.pathname === item.path : location.pathname.startsWith(item.path)
  );
  const pageTitle = currentNav?.label || 'Osqure Admin';

  const initials = (user?.fullName || 'A')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="min-h-screen text-on-surface">
      {/* Mobile Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-[45] bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Fixed Sidebar */}
      <aside
        className={`osqure-sidebar fixed left-0 top-0 z-50 flex h-full w-64 flex-col py-space-lg shadow-[0_1px_8px_rgba(0,0,0,0.04)] transition-transform lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="mb-space-xl flex items-center justify-between px-space-lg">
          <div className="flex items-center gap-space-sm">
            <img src="/favicon.svg" alt="Osqure" className="h-9 w-9 shrink-0" />
            <span className="font-headline-md text-headline-md tracking-tight text-on-surface">
              Osqure
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-on-surface-variant hover:bg-surface-container-high lg:hidden"
            aria-label="Close menu"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <nav className="flex flex-1 flex-col gap-space-xs overflow-y-auto px-space-md">
          {visibleItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={Boolean(item.exact)}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center rounded-lg px-space-md py-space-sm font-label-lg text-label-lg transition-colors ${
                  isActive
                    ? 'bg-primary-container font-semibold text-on-primary-container'
                    : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                }`
              }
            >
              <span className="material-symbols-outlined mr-3 text-[20px]">{item.icon}</span>
              <span className="truncate">{item.label}</span>
            </NavLink>
          ))}

          <button
            type="button"
            onClick={handleLogout}
            className="mt-space-md flex items-center rounded-lg px-space-md py-space-sm text-left font-label-lg text-label-lg text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
          >
            <span className="material-symbols-outlined mr-3 text-[20px]">logout</span>
            <span>Log out</span>
          </button>
        </nav>
      </aside>

      {/* Main Column */}
      <div className="lg:pl-64">
        <header className="fixed left-0 right-0 top-0 z-40 flex h-16 items-center justify-between bg-surface-container-lowest/90 px-space-lg shadow-[0_1px_8px_rgba(0,0,0,0.04)] backdrop-blur-xl lg:left-64">
          <div className="flex items-center gap-space-md">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-space-sm text-on-surface-variant hover:bg-surface-container-high lg:hidden"
              aria-label="Open menu"
            >
              <span className="material-symbols-outlined">menu</span>
            </button>
            <h1 className="font-headline-sm text-headline-sm text-on-surface">{pageTitle}</h1>
          </div>

          <div className="flex items-center gap-space-sm">
            <div className="hidden text-right sm:block">
              <p className="font-label-lg text-label-lg text-on-surface">{user?.fullName}</p>
              <p className="font-body-sm text-body-sm text-on-surface-variant">{user?.email}</p>
            </div>
            <div
              className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-label-md font-semibold text-on-primary"
              title={user?.fullName || 'Admin'}
            >
              {initials}
            </div>
          </div>
        </header>

        <main className="relative w-full pt-16">
          <div className="mx-auto w-full max-w-[1440px] px-space-lg py-space-lg">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
