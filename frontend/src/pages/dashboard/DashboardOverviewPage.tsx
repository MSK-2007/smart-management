import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  GitBranch,
  MonitorCheck,
  Users,
  Building2,
  PlusCircle,
  Activity,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { useOrgBranchScope } from '../../hooks/useOrgBranchScope.js';
import { api } from '../../lib/api.js';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { Badge } from '../../components/ui/Badge.js';
import { Select } from '../../components/ui/Select.js';
import { CounterStatus, UserRole } from '@smart-queue/shared';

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

  const [countersCount, setCountersCount] = useState(0);
  const [activeCountersCount, setActiveCountersCount] = useState(0);
  const [staffCount, setStaffCount] = useState(0);
  const [waitingCount, setWaitingCount] = useState(0);
  const [servingCount, setServingCount] = useState(0);
  const [completedToday, setCompletedToday] = useState(0);
  const [dbHealth, setDbHealth] = useState<string>('checking');
  const [isLoadingMetrics, setIsLoadingMetrics] = useState(false);

  const loadMetrics = useCallback(async () => {
    setIsLoadingMetrics(true);
    try {
      const healthRes = await api.get<any>('/system/health');
      setDbHealth((healthRes as any)?.database || 'healthy');

      if (selectedOrgId) {
        try {
          const staffRes = await api.get<any[]>(`/staff/organization/${selectedOrgId}`);
          setStaffCount(staffRes.success && staffRes.data ? staffRes.data.length : 0);
        } catch {
          setStaffCount(0);
        }
      } else {
        setStaffCount(0);
      }

      if (selectedBranchId) {
        const [ctrRes, qRes] = await Promise.allSettled([
          api.get<any[]>(`/counters/branch/${selectedBranchId}`),
          api.get<any>(`/queue/stats/${selectedBranchId}`),
        ]);

        if (ctrRes.status === 'fulfilled' && ctrRes.value.success && ctrRes.value.data) {
          const list = ctrRes.value.data;
          setCountersCount(list.length);
          setActiveCountersCount(
            list.filter((c) => c.status === CounterStatus.AVAILABLE || c.status === CounterStatus.OCCUPIED).length
          );
        } else {
          setCountersCount(0);
          setActiveCountersCount(0);
        }

        if (qRes.status === 'fulfilled' && qRes.value.success && qRes.value.data) {
          setWaitingCount(qRes.value.data.total_waiting ?? 0);
          setServingCount(qRes.value.data.currently_serving ?? 0);
          setCompletedToday(qRes.value.data.completed_today ?? 0);
        } else {
          setWaitingCount(0);
          setServingCount(0);
          setCompletedToday(0);
        }
      } else {
        setCountersCount(0);
        setActiveCountersCount(0);
        setWaitingCount(0);
        setServingCount(0);
        setCompletedToday(0);
      }
    } finally {
      setIsLoadingMetrics(false);
    }
  }, [selectedOrgId, selectedBranchId]);

  useEffect(() => {
    if (!isLoadingScope) {
      loadMetrics();
    }
  }, [isLoadingScope, loadMetrics]);

  const needsInitialSetup = !isLoadingScope && (organizations.length === 0 || branches.length === 0);

  return (
    <div className="space-y-6">
      {/* Header & Scope Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Operations Overview
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Live queue, counter, and branch capacity across your workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isSuperAdmin && organizations.length > 0 && (
            <div className="w-48">
              <Select
                value={selectedOrgId}
                onChange={(e) => setSelectedOrgId(e.target.value)}
                options={organizations.map((o) => ({ label: o.name, value: o.id }))}
              />
            </div>
          )}
          {branches.length > 0 && (
            <div className="w-48">
              <Select
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                options={branches.map((b) => ({ label: b.name, value: b.id }))}
              />
            </div>
          )}
          <Badge variant={dbHealth === 'healthy' ? 'success' : 'outline'} className="text-xs">
            DB: {dbHealth}
          </Badge>
          <Button variant="outline" size="sm" onClick={loadMetrics} disabled={isLoadingMetrics}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isLoadingMetrics ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {scopeError && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{scopeError}</span>
        </div>
      )}

      {/* Initial Setup Banner when DB has no orgs/branches */}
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
                {branches.length > 0 ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />}
              </div>
              <p className="text-muted-foreground mt-1">Add branches, departments, and services.</p>
            </Link>
            <Link to="/admin/counters" className="rounded-md border border-border bg-card p-3 hover:border-primary/50 transition-colors">
              <div className="font-semibold text-foreground flex items-center justify-between">
                <span>3. Counters</span>
                {countersCount > 0 ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />}
              </div>
              <p className="text-muted-foreground mt-1">Configure service desks for each branch.</p>
            </Link>
            <Link to="/admin/staff" className="rounded-md border border-border bg-card p-3 hover:border-primary/50 transition-colors">
              <div className="font-semibold text-foreground flex items-center justify-between">
                <span>4. Staff Assignment</span>
                {staffCount > 0 ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />}
              </div>
              <p className="text-muted-foreground mt-1">Add staff operators and assign counters.</p>
            </Link>
          </CardContent>
        </Card>
      )}

      {/* Real Database KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-border">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">Active Branches</CardTitle>
            <GitBranch className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold tabular-nums text-foreground">{branches.length}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Across {organizations.length} organization(s)
            </p>
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">Branch Counters</CardTitle>
            <MonitorCheck className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold tabular-nums text-foreground">{countersCount}</div>
            <p className="text-xs text-muted-foreground mt-1 tabular-nums">
              {activeCountersCount} currently open / occupied
            </p>
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">Live Queue Load</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold tabular-nums text-foreground">{waitingCount}</div>
            <p className="text-xs text-muted-foreground mt-1 tabular-nums">
              {servingCount} serving · {completedToday} completed today
            </p>
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">Assigned Staff</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold tabular-nums text-foreground">{staffCount}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Active operators in organization
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Quick Operational Links */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border-border">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Staff Queue Desk</CardTitle>
            <CardDescription className="text-xs">Call next token, start, hold, or complete service.</CardDescription>
          </CardHeader>
          <CardContent>
            <Link to="/admin/staff-queue">
              <Button variant="outline" size="sm">Open Queue Desk</Button>
            </Link>
          </CardContent>
        </Card>

        {user?.role !== UserRole.STAFF && (
          <>
            <Card className="border-border">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Branch & Service Setup</CardTitle>
                <CardDescription className="text-xs">Manage branches, departments, and services.</CardDescription>
              </CardHeader>
              <CardContent>
                <Link to="/admin/branches">
                  <Button variant="outline" size="sm">
                    <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
                    Manage Branches
                  </Button>
                </Link>
              </CardContent>
            </Card>

            <Card className="border-border">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Organizations</CardTitle>
                <CardDescription className="text-xs">Configure multi-tenant organization profiles.</CardDescription>
              </CardHeader>
              <CardContent>
                <Link to="/admin/organizations">
                  <Button variant="outline" size="sm">
                    <Building2 className="mr-1.5 h-3.5 w-3.5" />
                    View Organizations
                  </Button>
                </Link>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
