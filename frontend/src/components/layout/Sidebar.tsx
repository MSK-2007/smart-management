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
  Ticket,
  Activity,
  BrainCircuit,
  MessageSquare,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { UserRole } from '@smart-queue/shared';
import { cn } from '../../lib/utils.js';

interface SidebarProps {
  collapsed?: boolean;
  onNavigate?: () => void;
}

interface NavGroup {
  label: string;
  items: {
    name: string;
    to: string;
    icon: React.ComponentType<{ className?: string }>;
    roles: UserRole[];
  }[];
}

export function Sidebar({ collapsed = false, onNavigate }: SidebarProps) {
  const { user, hasRole } = useAuth();

  const groups: NavGroup[] = [
    {
      label: 'Operations',
      items: [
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
          name: 'Queue Control Room',
          to: '/admin/control-room',
          icon: Activity,
          roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.BRANCH_MANAGER],
        },
      ],
    },
    {
      label: 'Intelligence',
      items: [
        {
          name: 'Analytics & AI',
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
      ],
    },
    {
      label: 'Organization',
      items: [
        {
          name: 'Organizations',
          to: '/admin/organizations',
          icon: Building2,
          roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN],
        },
        {
          name: 'Branches & Services',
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
          name: 'Staff & Roles',
          to: '/admin/staff',
          icon: Users,
          roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.BRANCH_MANAGER],
        },
        {
          name: 'Settings',
          to: '/admin/settings',
          icon: Settings,
          roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN],
        },
      ],
    },
    {
      label: 'Platform',
      items: [
        {
          name: 'Platform Governance',
          to: '/admin/platform',
          icon: ShieldCheck,
          roles: [UserRole.SUPER_ADMIN],
        },
      ],
    },
  ];

  return (
    <aside
      className={cn(
        'flex h-full flex-col border-r border-border bg-card transition-all duration-200 select-none',
        collapsed ? 'w-[68px]' : 'w-64'
      )}
    >
      {/* Brand Logo */}
      <div className="flex h-14 items-center border-b border-border px-4">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <Layers className="h-4 w-4" />
        </div>
        {!collapsed && (
          <div className="ml-3 flex flex-col leading-none">
            <span className="text-sm font-semibold tracking-tight text-foreground">
              Smart Queue
            </span>
            <span className="text-[11px] text-muted-foreground mt-0.5">
              Enterprise Operations
            </span>
          </div>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
        {groups.map((group) => {
          const visible = group.items.filter((item) => hasRole(item.roles));
          if (visible.length === 0) return null;
          return (
            <div key={group.label} className="space-y-1">
              {!collapsed && (
                <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.label}
                </div>
              )}
              {visible.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center rounded-md px-2.5 py-2 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-primary/10 text-primary'
                          : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                        collapsed && 'justify-center px-2'
                      )
                    }
                    title={collapsed ? item.name : undefined}
                  >
                    <Icon className={cn('h-4 w-4 shrink-0', !collapsed && 'mr-2.5')} />
                    {!collapsed && <span className="truncate">{item.name}</span>}
                  </NavLink>
                );
              })}
            </div>
          );
        })}

        <div className="pt-2 border-t border-border">
          <NavLink
            to="/customer"
            onClick={onNavigate}
            className={cn(
              'flex items-center rounded-md px-2.5 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors',
              collapsed && 'justify-center px-2'
            )}
            title={collapsed ? 'Customer Portal' : undefined}
          >
            <ExternalLink className={cn('h-4 w-4 shrink-0', !collapsed && 'mr-2.5')} />
            {!collapsed && <span>Customer Portal</span>}
          </NavLink>
        </div>
      </nav>

      {/* Current User Footer */}
      {!collapsed && (
        <div className="border-t border-border p-3">
          <div className="flex items-center gap-2.5 rounded-md bg-muted/60 px-2.5 py-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/15 text-xs font-semibold text-primary">
              {user?.email?.charAt(0).toUpperCase() || 'U'}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-foreground">
                {user?.profile?.first_name ? `${user.profile.first_name} ${user.profile.last_name || ''}`.trim() : user?.email}
              </p>
              <p className="truncate text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                {user?.role?.replace('_', ' ')}
              </p>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
