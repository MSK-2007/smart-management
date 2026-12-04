import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Sun, Moon, LogOut, ChevronDown, Menu, PanelLeft } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { useTheme } from '../../context/ThemeContext.js';
import { useDemoIndicator } from '../../hooks/useDemoIndicator.js';
import { UserRole } from '@smart-queue/shared';

interface HeaderProps {
  onToggleSidebar?: () => void;
  onOpenMobileSidebar?: () => void;
}

const ROUTE_TITLES: Record<string, string> = {
  '/admin/dashboard': 'System Overview',
  '/admin/staff-queue': 'Staff Queue Desk',
  '/admin/control-room': 'Queue Control Room',
  '/admin/intelligence': 'Analytics & Intelligence',
  '/admin/communications': 'Communications & Automation',
  '/admin/organizations': 'Organizations',
  '/admin/branches': 'Branches, Departments & Services',
  '/admin/counters': 'Service Counters',
  '/admin/staff': 'Staff & Role Assignments',
  '/admin/settings': 'System Settings',
  '/admin/platform': 'Platform Governance',
};

export function Header({ onToggleSidebar, onOpenMobileSidebar }: HeaderProps) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { hasDemoData, isDemoAccount } = useDemoIndicator();
  const isAdmin = user?.role === UserRole.SUPER_ADMIN || user?.role === UserRole.ADMIN;
  const location = useLocation();
  const navigate = useNavigate();
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  const pageTitle = ROUTE_TITLES[location.pathname] || 'Operations Console';

  const handleLogout = async () => {
    setIsProfileOpen(false);
    await logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-20 flex h-14 w-full items-center justify-between border-b border-border bg-card px-4 sm:px-6">
      <div className="flex items-center gap-3">
        {onOpenMobileSidebar && (
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            aria-label="Open navigation menu"
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
        )}
        {onToggleSidebar && (
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label="Collapse sidebar"
            className="hidden lg:inline-flex rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <PanelLeft className="h-4 w-4" />
          </button>
        )}
        <div className="flex items-center gap-2 text-sm">
          <span className="hidden sm:inline text-muted-foreground">Console</span>
          <span className="hidden sm:inline text-muted-foreground">/</span>
          <span className="font-semibold text-foreground">{pageTitle}</span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {hasDemoData && (
          <span
            title={
              isAdmin
                ? 'Administrator Notice: Demo organizations/accounts (@demo.smartqueue.local) are active in this environment.'
                : 'Demo dataset is active'
            }
            className="inline-flex items-center gap-1.5 rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-300"
          >
            <span>DEMO DATA</span>
            {isAdmin && (
              <span className="hidden sm:inline font-normal normal-case tracking-normal opacity-85">
                · {isDemoAccount ? 'Demo Admin' : 'Demo Env'}
              </span>
            )}
          </span>
        )}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <div className="h-5 w-px bg-border mx-1" />

        <div className="relative">
          <button
            type="button"
            onClick={() => setIsProfileOpen((o) => !o)}
            className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted transition-colors focus:outline-none"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary font-semibold text-xs border border-primary/20">
              {user?.email?.charAt(0).toUpperCase() || 'U'}
            </div>
            <div className="hidden md:flex flex-col text-left leading-tight">
              <span className="text-xs font-medium text-foreground truncate max-w-[140px]">
                {user?.email}
              </span>
              <span className="text-[10px] text-muted-foreground capitalize">
                {user?.role?.replace('_', ' ').toLowerCase()}
              </span>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
          </button>

          {isProfileOpen && (
            <div
              className="absolute right-0 mt-1.5 w-56 rounded-lg border border-border bg-card p-1.5 shadow-lg z-50"
              onMouseLeave={() => setIsProfileOpen(false)}
            >
              <div className="px-2.5 py-2 border-b border-border mb-1">
                <p className="text-xs font-medium text-foreground truncate">{user?.email}</p>
                <p className="text-[11px] text-muted-foreground capitalize">
                  Role: {user?.role?.replace('_', ' ').toLowerCase()}
                </p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/10 transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
