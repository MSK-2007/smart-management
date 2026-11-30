import React, { useState } from 'react';
import { Sun, Moon, Bell, LogOut, User, ChevronDown, Menu } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { useTheme } from '../../context/ThemeContext.js';
import { Badge } from '../ui/Badge.js';

interface HeaderProps {
  onToggleSidebar?: () => void;
}

export function Header({ onToggleSidebar }: HeaderProps) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-10 flex h-16 w-full items-center justify-between border-b border-border bg-card/80 px-6 backdrop-blur-md">
      <div className="flex items-center space-x-4">
        {onToggleSidebar && (
          <button
            onClick={onToggleSidebar}
            className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground focus:outline-none"
          >
            <Menu className="h-5 w-5" />
          </button>
        )}
        <div className="hidden sm:flex items-center space-x-2 text-sm text-muted-foreground">
          <span>Enterprise Portal</span>
          <span>/</span>
          <span className="font-medium text-foreground">Management Console</span>
        </div>
      </div>

      <div className="flex items-center space-x-3">
        {/* Theme Toggle Button */}
        <button
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
        >
          {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>

        {/* Notifications Icon */}
        <button
          aria-label="Notifications"
          className="relative rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
        >
          <Bell className="h-5 w-5" />
          <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-primary ring-2 ring-card"></span>
        </button>

        <div className="h-6 w-px bg-border mx-1"></div>

        {/* User Profile Dropdown */}
        <div className="relative">
          <button
            onClick={() => setIsProfileOpen(!isProfileOpen)}
            className="flex items-center space-x-2.5 rounded-xl p-1.5 hover:bg-muted transition-colors focus:outline-none"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary font-semibold text-xs border border-primary/20">
              {user?.email?.charAt(0).toUpperCase() || 'U'}
            </div>
            <div className="hidden md:flex flex-col text-left">
              <span className="text-xs font-semibold text-foreground truncate max-w-[120px]">
                {user?.email}
              </span>
              <span className="text-[10px] text-muted-foreground capitalize font-medium">
                {user?.role?.replace('_', ' ').toLowerCase()}
              </span>
            </div>
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          </button>

          {isProfileOpen && (
            <div
              className="absolute right-0 mt-2 w-56 rounded-xl border border-border bg-card p-2 shadow-lg animate-in fade-in zoom-in-95 z-50"
              onMouseLeave={() => setIsProfileOpen(false)}
            >
              <div className="px-3 py-2 border-b border-border mb-1">
                <p className="text-xs font-semibold text-foreground truncate">{user?.email}</p>
                <div className="mt-1">
                  <Badge variant="default" className="text-[10px]">
                    {user?.role}
                  </Badge>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsProfileOpen(false);
                }}
                className="w-full flex items-center space-x-2 rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              >
                <User className="h-4 w-4" />
                <span>Account Profile</span>
              </button>
              <button
                onClick={async () => {
                  setIsProfileOpen(false);
                  await logout();
                }}
                className="w-full flex items-center space-x-2 rounded-lg px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-500/10 transition-colors"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
