import React from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Activity, LogIn, LogOut, Sun, Moon, LayoutDashboard } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { useTheme } from '../../context/ThemeContext.js';
import { UserRole } from '@smart-queue/shared';
import { Button } from '../ui/Button.js';
import { NotificationBell } from '../notifications/NotificationBell.js';
import { useDemoIndicator } from '../../hooks/useDemoIndicator.js';
import { cn } from '../../lib/utils.js';

const NAV_ITEMS = [
  { label: 'Overview', to: '/customer', end: true },
  { label: 'Join Queue', to: '/customer/walk-in', end: false },
  { label: 'Appointments', to: '/customer/book-appointment', end: false },
];

export function CustomerNavbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { hasDemoData, isDemoAccount } = useDemoIndicator();
  const navigate = useNavigate();

  const isStaffOrAdmin =
    isAuthenticated &&
    user?.role &&
    [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.BRANCH_MANAGER, UserRole.STAFF].includes(user.role);

  const handleLogout = async () => {
    await logout();
    navigate('/customer');
  };

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Activity className="h-4 w-4" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-sm font-semibold tracking-tight text-foreground">
                Smart Queue
              </span>
              <span className="hidden sm:inline-block rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                Customer Portal
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                    isActive
                      ? 'bg-primary/10 text-primary'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {hasDemoData && (
            <span
              title={isDemoAccount ? 'Signed in with a reserved demo account' : 'Demo dataset is active'}
              className="inline-flex items-center rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-300"
            >
              DEMO DATA
            </span>
          )}
          <NotificationBell />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {isStaffOrAdmin && (
            <Button
              variant="outline"
              size="sm"
              className="hidden sm:inline-flex"
              onClick={() =>
                navigate(user?.role === UserRole.STAFF ? '/admin/staff-queue' : '/admin/dashboard')
              }
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              Operations
            </Button>
          )}

          {isAuthenticated ? (
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline text-xs text-muted-foreground max-w-[140px] truncate">
                {user?.profile?.first_name || user?.email}
              </span>
              <Button variant="ghost" size="sm" onClick={handleLogout}>
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </Button>
            </div>
          ) : (
            <Button variant="outline" size="sm" onClick={() => navigate('/login')}>
              <LogIn className="h-3.5 w-3.5" />
              Sign In
            </Button>
          )}
        </div>
      </div>

      {/* Mobile Navigation Strip */}
      <nav className="flex md:hidden items-center gap-1 overflow-x-auto border-t border-border bg-muted/30 px-4 py-1.5">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn(
                'rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors',
                isActive
                  ? 'bg-card text-primary border border-border shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )
            }
          >
            {item.label}
          </NavLink>
        ))}
        {isStaffOrAdmin && (
          <button
            type="button"
            onClick={() =>
              navigate(user?.role === UserRole.STAFF ? '/admin/staff-queue' : '/admin/dashboard')
            }
            className="ml-auto rounded-md px-2.5 py-1 text-xs font-medium text-primary whitespace-nowrap"
          >
            Operations
          </button>
        )}
      </nav>
    </header>
  );
}
