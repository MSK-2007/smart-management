import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  GitBranch,
  MonitorCheck,
  Users,
  Settings,
  Layers,
  Sparkles,
  Ticket,
  Activity,
  User,
  BrainCircuit,
  MessageSquare,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { UserRole } from '@smart-queue/shared';
import { cn } from '../../lib/utils.js';

interface SidebarProps {
  collapsed?: boolean;
}

export function Sidebar({ collapsed = false }: SidebarProps) {
  const { user, hasRole } = useAuth();

  const navigation = [
    {
      name: 'Overview',
      to: '/admin/dashboard',
      icon: LayoutDashboard,
      roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.BRANCH_MANAGER, UserRole.STAFF],
    },
    {
      name: 'Staff Queue Desk',
      to: '/admin/staff-queue',
      icon: Ticket,
      roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.BRANCH_MANAGER, UserRole.STAFF],
    },
    {
      name: 'Control Room',
      to: '/admin/control-room',
      icon: Activity,
      roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.BRANCH_MANAGER],
    },
    {
      name: 'AI & Intelligence',
      to: '/admin/intelligence',
      icon: BrainCircuit,
      roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.BRANCH_MANAGER],
    },
    {
      name: 'Comms & Automation',
      to: '/admin/communications',
      icon: MessageSquare,
      roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.BRANCH_MANAGER],
    },
    {
      name: 'Organizations',
      to: '/admin/organizations',
      icon: Building2,
      roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN],
    },
    {
      name: 'Branches',
      to: '/admin/branches',
      icon: GitBranch,
      roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN],
    },
    {
      name: 'Counters',
      to: '/admin/counters',
      icon: MonitorCheck,
      roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.BRANCH_MANAGER, UserRole.STAFF],
    },
    {
      name: 'Staff',
      to: '/admin/staff',
      icon: Users,
      roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.BRANCH_MANAGER],
    },
    {
      name: 'Customer Portal',
      to: '/customer',
      icon: User,
      roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.BRANCH_MANAGER, UserRole.STAFF, UserRole.CUSTOMER],
    },
    {
      name: 'Settings',
      to: '/admin/settings',
      icon: Settings,
      roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN],
    },
  ];

  const visibleNav = navigation.filter((item) => hasRole(item.roles));

  return (
    <aside
      className={cn(
        'relative flex flex-col border-r border-border bg-card transition-all duration-300 select-none z-20',
        collapsed ? 'w-20' : 'w-64'
      )}
    >
      {/* Brand Header */}
      <div className="flex h-16 items-center px-6 border-b border-border space-x-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md font-bold text-lg">
          <Layers className="h-5 w-5" />
        </div>
        {!collapsed && (
          <div className="flex flex-col">
            <span className="font-bold text-base tracking-tight text-foreground flex items-center gap-1.5">
              Smart Queue <span className="text-xs bg-primary/10 text-primary px-1.5 py-0.5 rounded font-mono">2.0</span>
            </span>
            <span className="text-xs text-muted-foreground truncate">Enterprise Edition</span>
          </div>
        )}
      </div>

      {/* Org / Branch context indicator */}
      {!collapsed && (
        <div className="mx-4 my-3 p-3 rounded-xl bg-muted/60 border border-border">
          <div className="flex items-center space-x-2 text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            <span>Workspace</span>
          </div>
          <p className="text-xs font-semibold text-foreground truncate">
            {user?.organizationId ? 'Active Organization' : 'System Super Admin'}
          </p>
          <p className="text-[11px] text-muted-foreground truncate">
            Role: <span className="text-primary font-medium">{user?.role}</span>
          </p>
        </div>
      )}

      {/* Nav links */}
      <div className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'flex items-center space-x-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )
              }
            >
              <Icon className="h-5 w-5 shrink-0" />
              {!collapsed && <span>{item.name}</span>}
            </NavLink>
          );
        })}
      </div>

      {/* Footer Info */}
      <div className="p-4 border-t border-border">
        {!collapsed ? (
          <div className="text-[11px] text-muted-foreground flex justify-between items-center">
            <span>Phase 01 Foundation</span>
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
          </div>
        ) : (
          <div className="flex justify-center">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
          </div>
        )}
      </div>
    </aside>
  );
}
