import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  GitBranch,
  MonitorCheck,
  Users,
  Building2,
  Activity,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ArrowRight,
  Layers,
  Briefcase,
  Clock,
  Calendar,
  XCircle,
  Play,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { useOrgBranchScope } from '../../hooks/useOrgBranchScope.js';
import { useQueueRealtime } from '../../hooks/useQueueRealtime.js';
import { api } from '../../lib/api.js';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { Badge } from '../../components/ui/Badge.js';
import { Select } from '../../components/ui/Select.js';
import { UserRole } from '@smart-queue/shared';

interface DashboardMetricsData {
  totalOrganizations: number | null;
  totalBranches: number;
  totalDepartments: number;
  totalServices: number;
  totalCounters: number;
  activeCounters: number;
  activeStaff: number;
  waitingTickets: number;
  servingTickets: number;
  completedTickets: number;
  cancelledTickets: number;
  appointmentsCount: number;
  avgWaitMinutes: number | null;
  waitSampleCount: number;
}

export function DashboardOverviewPage() {
  const { user } = useAuth();
  const {
    organizations,
    selectedOrgId,
    setSelectedOrgId,
    branches,
    selectedBranchId,
    setSelectedBranchId,
    isLoadingScope,
    scopeError,
    isSuperAdmin,
  } = useOrgBranchScope();

  const [scopeOrgFilter, setScopeOrgFilter] = useState<string>('ALL');
  const [scopeBranchFilter, setScopeBranchFilter] = useState<string>('ALL');
  const [dateRange, setDateRange] = useState<'today' | '7d' | '30d' | 'all'>('today');

  const [metrics, setMetrics] = useState<DashboardMetricsData | null>(null);
  const [dbHealth, setDbHealth] = useState<string>('checking');
  const [isLoadingMetrics, setIsLoadingMetrics] = useState(true);
  const [metricsError, setMetricsError] = useState<string | null>(null);

  const isBranchScopedRole =
    user?.role === UserRole.BRANCH_MANAGER || user?.role === UserRole.STAFF;

  // Keep hook scope synced for org/branch dropdowns
  const effectiveOrgParam = isSuperAdmin
    ? scopeOrgFilter === 'ALL'
      ? ''
      : scopeOrgFilter
    : selectedOrgId;

  const effectiveBranchParam = isBranchScopedRole
    ? selectedBranchId
    : scopeBranchFilter === 'ALL'
    ? ''
    : scopeBranchFilter;

  const loadMetrics = useCallback(async () => {
    setIsLoadingMetrics(true);
    setMetricsError(null);
    try {
      const params = new URLSearchParams({ dateRange });
      if (effectiveOrgParam) params.set('organizationId', effectiveOrgParam);
      if (effectiveBranchParam) params.set('branchId', effectiveBranchParam);

      const [healthRes, metricsRes] = await Promise.all([
        api.get<any>('/system/health').catch(() => ({ database: 'degraded' })),
        api.get<DashboardMetricsData>(`/system/dashboard-metrics?${params.toString()}`),
      ]);

      setDbHealth((healthRes as any)?.database || 'healthy');
      if (metricsRes.success && metricsRes.data) {
        setMetrics(metricsRes.data);
      } else {
        setMetricsError(metricsRes.error || 'Failed to load dashboard metrics');
      }
    } catch (err: any) {
      setMetricsError(err?.message || 'Failed to load dashboard metrics');
    } finally {
      setIsLoadingMetrics(false);
    }
  }, [dateRange, effectiveOrgParam, effectiveBranchParam]);

  useEffect(() => {
    if (!isLoadingScope) {
      loadMetrics();
    }
  }, [isLoadingScope, loadMetrics]);

  // Refresh metrics automatically on Realtime queue updates when viewing a specific branch
  useQueueRealtime({
    branchId: effectiveBranchParam || undefined,
    onUpdate: loadMetrics,
  });

  const needsInitialSetup =
    !isLoadingScope &&
    !isLoadingMetrics &&
    metrics &&
    metrics.totalBranches === 0;

  return (
    <div className="space-y-6">
      {/* Header & Scope Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Operations Overview
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Live database metrics across organizations, branches, queues, and appointments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isSuperAdmin && (
            <div className="w-48">
              <Select
                value={scopeOrgFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setScopeOrgFilter(val);
                  setScopeBranchFilter('ALL');
                  if (val !== 'ALL') setSelectedOrgId(val);
                }}
                options={[
                  { label: 'All Organizations', value: 'ALL' },
                  ...organizations.map((o) => ({ label: o.name, value: o.id })),
                ]}
              />
            </div>
          )}

          {!isBranchScopedRole && branches.length > 0 && (scopeOrgFilter !== 'ALL' || !isSuperAdmin) && (
            <div className="w-44">
              <Select
                value={scopeBranchFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setScopeBranchFilter(val);
                  if (val !== 'ALL') setSelectedBranchId(val);
                }}
                options={[
                  { label: 'All Branches', value: 'ALL' },
                  ...branches.map((b) => ({ label: b.name, value: b.id })),
                ]}
              />
            </div>
          )}

          <div className="w-36">
            <Select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as 'today' | '7d' | '30d' | 'all')}
              options={[
                { label: 'Today', value: 'today' },
                { label: 'Last 7 Days', value: '7d' },
                { label: 'Last 30 Days', value: '30d' },
                { label: 'All Time', value: 'all' },
              ]}
            />
          </div>

          <Badge variant={dbHealth === 'healthy' ? 'success' : 'outline'} className="text-xs">
            DB: {dbHealth}
          </Badge>

          <Button variant="outline" size="sm" onClick={loadMetrics} disabled={isLoadingMetrics}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isLoadingMetrics ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {(scopeError || metricsError) && (
        <div className="flex items-center justify-between gap-3 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{metricsError || scopeError}</span>
          </div>
          <Button variant="outline" size="sm" onClick={loadMetrics}>
            Retry
          </Button>
        </div>
      )}

      {/* Initial Setup Banner when no branches exist */}
      {needsInitialSetup && (
        <Card className="border-primary/40 bg-primary/5">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">Initial Workspace Setup Required</CardTitle>
            <CardDescription className="text-xs">
              Complete these steps to make hospitals, branches, and services available to customers:
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <Link to="/admin/organizations" className="rounded-md border border-border bg-card p-3 hover:border-primary/50 transition-colors">
              <div className="font-semibold text-foreground flex items-center justify-between">
                <span>1. Organization</span>
                {organizations.length > 0 ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />}
              </div>
              <p className="text-muted-foreground mt-1">Create your hospital or service tenant.</p>
            </Link>
            <Link to="/admin/branches" className="rounded-md border border-border bg-card p-3 hover:border-primary/50 transition-colors">
              <div className="font-semibold text-foreground flex items-center justify-between">
                <span>2. Branch & Services</span>
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
              <p className="text-muted-foreground mt-1">Add branches, departments, and services.</p>
            </Link>
            <Link to="/admin/counters" className="rounded-md border border-border bg-card p-3 hover:border-primary/50 transition-colors">
              <div className="font-semibold text-foreground flex items-center justify-between">
                <span>3. Counters</span>
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
              <p className="text-muted-foreground mt-1">Configure service desks for each branch.</p>
            </Link>
            <Link to="/admin/staff" className="rounded-md border border-border bg-card p-3 hover:border-primary/50 transition-colors">
              <div className="font-semibold text-foreground flex items-center justify-between">
                <span>4. Staff Assignment</span>
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
              <p className="text-muted-foreground mt-1">Add staff operators and assign counters.</p>
            </Link>
          </CardContent>
        </Card>
      )}

      {/* Loading State */}
      {isLoadingMetrics && !metrics ? (
        <div className="py-12 flex flex-col items-center justify-center space-y-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-xs text-muted-foreground">Loading live metrics from Supabase...</p>
        </div>
      ) : (
        <>
          {/* Infrastructure Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {metrics?.totalOrganizations !== null && metrics?.totalOrganizations !== undefined && (
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Organizations</span>
                    <Building2 className="h-4 w-4 text-primary" />
                  </div>
                  <div className="mt-2 text-2xl font-bold tabular-nums text-foreground">
                    {metrics.totalOrganizations}
                  </div>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Branches</span>
                  <GitBranch className="h-4 w-4 text-primary" />
                </div>
                <div className="mt-2 text-2xl font-bold tabular-nums text-foreground">
                  {metrics?.totalBranches ?? 0}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Departments</span>
                  <Layers className="h-4 w-4 text-indigo-500" />
                </div>
                <div className="mt-2 text-2xl font-bold tabular-nums text-foreground">
                  {metrics?.totalDepartments ?? 0}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Services</span>
                  <Briefcase className="h-4 w-4 text-sky-500" />
                </div>
                <div className="mt-2 text-2xl font-bold tabular-nums text-foreground">
                  {metrics?.totalServices ?? 0}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Counters</span>
                  <MonitorCheck className="h-4 w-4 text-emerald-500" />
                </div>
                <div className="mt-2 text-2xl font-bold tabular-nums text-foreground">
                  {metrics?.totalCounters ?? 0}
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                  {metrics?.activeCounters ?? 0} active now
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Active Staff</span>
                  <Users className="h-4 w-4 text-amber-500" />
                </div>
                <div className="mt-2 text-2xl font-bold tabular-nums text-foreground">
                  {metrics?.activeStaff ?? 0}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Operational & Queue Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Waiting Tickets</span>
                  <Activity className="h-4 w-4 text-amber-500" />
                </div>
                <div className="mt-2 text-2xl font-bold tabular-nums text-foreground">
                  {metrics?.waitingTickets ?? 0}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Serving Now</span>
                  <Play className="h-4 w-4 text-emerald-500" />
                </div>
                <div className="mt-2 text-2xl font-bold tabular-nums text-foreground">
                  {metrics?.servingTickets ?? 0}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Completed</span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                </div>
                <div className="mt-2 text-2xl font-bold tabular-nums text-foreground">
                  {metrics?.completedTickets ?? 0}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Cancelled</span>
                  <XCircle className="h-4 w-4 text-destructive" />
                </div>
                <div className="mt-2 text-2xl font-bold tabular-nums text-foreground">
                  {metrics?.cancelledTickets ?? 0}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Appointments</span>
                  <Calendar className="h-4 w-4 text-primary" />
                </div>
                <div className="mt-2 text-2xl font-bold tabular-nums text-foreground">
                  {metrics?.appointmentsCount ?? 0}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Avg Wait Time</span>
                  <Clock className="h-4 w-4 text-indigo-500" />
                </div>
                <div className="mt-2 text-2xl font-bold tabular-nums text-foreground">
                  {metrics?.avgWaitMinutes !== null && metrics?.avgWaitMinutes !== undefined
                    ? `${metrics.avgWaitMinutes}m`
                    : '—'}
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                  {metrics?.waitSampleCount
                    ? `From ${metrics.waitSampleCount} sample(s)`
                    : 'No completed waits yet'}
                </p>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
