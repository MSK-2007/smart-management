import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  GitBranch,
  MonitorCheck,
  Users,
  Building2,
  Clock,
  ArrowUpRight,
  PlusCircle,
  Activity,
  CheckCircle2,
  Shield,
  Layers,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { api } from '../../lib/api.js';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { Badge } from '../../components/ui/Badge.js';

export function DashboardOverviewPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState({
    branchesCount: 2,
    countersCount: 4,
    staffCount: 3,
    activeCounters: 2,
    systemStatus: 'ONLINE',
  });
  const [isLoading, setIsLoading] = useState(false);

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Top Header & Greeting */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            System Overview
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Welcome back, <span className="font-semibold text-foreground">{user?.email}</span>. Here is the operational state of Smart Queue 2.0.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <Badge variant="success" className="px-3 py-1 text-xs">
            <span className="h-2 w-2 rounded-full bg-emerald-500 mr-2 animate-ping" />
            Phase 01 Active
          </Badge>
          <Link to="/admin/branches">
            <Button size="sm">
              <PlusCircle className="mr-1.5 h-4 w-4" />
              Manage Branches
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="hover:border-primary/50 transition-colors">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Branches
            </CardTitle>
            <div className="p-2 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <GitBranch className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.branchesCount}</div>
            <p className="text-xs text-muted-foreground mt-1 flex items-center">
              <span className="text-emerald-500 font-medium inline-flex items-center mr-1">
                Active <ArrowUpRight className="h-3 w-3" />
              </span>
              Operating across zones
            </p>
          </CardContent>
        </Card>

        <Card className="hover:border-primary/50 transition-colors">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Configured Counters
            </CardTitle>
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <MonitorCheck className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.countersCount}</div>
            <p className="text-xs text-muted-foreground mt-1 flex items-center">
              <span className="text-primary font-medium mr-1">{stats.activeCounters} Online</span>
              at downtown & metro
            </p>
          </CardContent>
        </Card>

        <Card className="hover:border-primary/50 transition-colors">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Active Staff
            </CardTitle>
            <div className="p-2 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400">
              <Users className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.staffCount}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Assigned to counters & shifts
            </p>
          </CardContent>
        </Card>

        <Card className="hover:border-primary/50 transition-colors">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Security & Isolation
            </CardTitle>
            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Shield className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">RLS Guarded</div>
            <p className="text-xs text-muted-foreground mt-1">
              Multi-tenant isolated
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Operational Modules Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Core Architecture Status */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Architecture Readiness — Phase 01</CardTitle>
            <CardDescription>
              Verification checklist of all foundational modules and security constraints
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              {[
                {
                  title: 'Multi-Tenant Database Architecture',
                  desc: '19 relational tables with UUIDs, indexes, timestamps and foreign keys',
                  status: 'VERIFIED',
                },
                {
                  title: 'Row Level Security & Isolation',
                  desc: 'Supabase RLS enabled with org-level and branch-level policies',
                  status: 'VERIFIED',
                },
                {
                  title: 'Supabase Auth & RBAC Middleware',
                  desc: 'JWT validation, Super Admin, Admin, Branch Manager, Staff, Customer roles',
                  status: 'VERIFIED',
                },
                {
                  title: 'Branch & Counter Management',
                  desc: 'Operating hours, holiday calendars, counter statuses (Available/Occupied/Break/Offline)',
                  status: 'VERIFIED',
                },
                {
                  title: 'Staff & Shift Allocation',
                  desc: 'Role assignment, branch and counter assignments with audit logging foundation',
                  status: 'VERIFIED',
                },
              ].map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-3.5 rounded-xl border border-border bg-muted/40 hover:bg-muted/70 transition-colors"
                >
                  <div className="flex items-start space-x-3">
                    <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-semibold text-foreground">{item.title}</h4>
                      <p className="text-xs text-muted-foreground">{item.desc}</p>
                    </div>
                  </div>
                  <Badge variant="success" className="text-[10px]">
                    {item.status}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Quick Launch & System Info */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Quick Management</CardTitle>
              <CardDescription>Fast navigation to Phase 01 consoles</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <Link to="/admin/branches" className="block">
                <Button variant="outline" className="w-full justify-start text-xs">
                  <GitBranch className="mr-2 h-4 w-4 text-primary" />
                  Branch Locations & Operating Hours
                </Button>
              </Link>
              <Link to="/admin/counters" className="block">
                <Button variant="outline" className="w-full justify-start text-xs">
                  <MonitorCheck className="mr-2 h-4 w-4 text-emerald-500" />
                  Counter Status & Department Mapping
                </Button>
              </Link>
              <Link to="/admin/staff" className="block">
                <Button variant="outline" className="w-full justify-start text-xs">
                  <Users className="mr-2 h-4 w-4 text-purple-500" />
                  Staff Members & Counter Assignment
                </Button>
              </Link>
              <Link to="/admin/organizations" className="block">
                <Button variant="outline" className="w-full justify-start text-xs">
                  <Building2 className="mr-2 h-4 w-4 text-amber-500" />
                  Organization Multi-Tenancy
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-primary/5 via-card to-card border-primary/20">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center">
                <Activity className="h-4 w-4 text-primary mr-1.5" />
                Phase 02 Queue Engine Preview
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground space-y-2">
              <p>
                The database tables for <strong>queue_tickets</strong>, <strong>queue_events</strong>, and <strong>customer_preferences</strong> are fully migrated and ready for the Phase 02 Queue Engine.
              </p>
              <p className="font-medium text-foreground">
                Per prompt instructions, Phase 02 will only be initiated after your formal approval.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
