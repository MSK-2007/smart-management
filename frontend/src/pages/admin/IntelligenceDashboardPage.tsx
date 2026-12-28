import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../lib/api.js';
import { useOrgBranchScope } from '../../hooks/useOrgBranchScope.js';
import { Button } from '../../components/ui/Button.js';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.js';
import { Badge } from '../../components/ui/Badge.js';
import { Select } from '../../components/ui/Select.js';
import { Tabs } from '../../components/ui/Tabs.js';
import { QueueSimulatorPanel } from '../../components/admin/QueueSimulatorPanel.js';
import {
  BrainCircuit,
  TrendingUp,
  Users,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RefreshCw,
  BarChart3,
  UserX,
  GitBranch,
  Info,
  Download,
} from 'lucide-react';
import {
  CrowdPrediction,
  CounterAllocationRecommendation,
} from '@smart-queue/shared';

export function IntelligenceDashboardPage() {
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

  const [windowDays, setWindowDays] = useState<'7' | '30' | '90'>('30');
  const [activeTab, setActiveTab] = useState<'analytics' | 'simulator'>('analytics');
  const [crowd, setCrowd] = useState<any | null>(null);
  const [forecasts, setForecasts] = useState<any[]>([]);
  const [recommendations, setRecommendations] = useState<CounterAllocationRecommendation[]>([]);
  const [analytics, setAnalytics] = useState<any | null>(null);
  const [branchComparison, setBranchComparison] = useState<any[]>([]);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchIntelligenceData = useCallback(async () => {
    if (!selectedBranchId) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const compQuery = selectedOrgId
        ? `?organizationId=${encodeURIComponent(selectedOrgId)}&days=${windowDays}`
        : `?days=${windowDays}`;

      const [overviewRes, analyticsRes, compRes] = await Promise.all([
        api.get<any>(`/intelligence/overview/${selectedBranchId}`),
        api.get<any>(`/intelligence/analytics/${selectedBranchId}?days=${windowDays}`),
        api.get<any[]>(`/intelligence/branch-comparison${compQuery}`),
      ]);

      if (overviewRes.success && overviewRes.data) {
        setCrowd(overviewRes.data.crowd);
        setForecasts(overviewRes.data.forecasts || []);
        setRecommendations(overviewRes.data.recommendations || []);
      }
      if (analyticsRes.success && analyticsRes.data) {
        setAnalytics(analyticsRes.data);
      }
      if (compRes.success && Array.isArray(compRes.data)) {
        setBranchComparison(compRes.data);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load intelligence and analytics data');
    } finally {
      setIsLoading(false);
    }
  }, [selectedBranchId, selectedOrgId, windowDays]);

  useEffect(() => {
    if (!isLoadingScope) {
      fetchIntelligenceData();
    }
  }, [isLoadingScope, fetchIntelligenceData]);

  const handleApproveRec = async (id: string) => {
    setActionLoading(`approve-${id}`);
    setError(null);
    try {
      const res = await api.post(`/intelligence/recommendations/${id}/approve`, {});
      if (res.success) await fetchIntelligenceData();
    } catch (err: any) {
      setError(err?.message || 'Failed to approve recommendation');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDismissRec = async (id: string) => {
    setActionLoading(`dismiss-${id}`);
    setError(null);
    try {
      const res = await api.post(`/intelligence/recommendations/${id}/dismiss`, {});
      if (res.success) await fetchIntelligenceData();
    } catch (err: any) {
      setError(err?.message || 'Failed to dismiss recommendation');
    } finally {
      setActionLoading(null);
    }
  };

  const handleExportReport = () => {
    if (!analytics) return;
    const rows = [
      ['Metric', 'Value'],
      ['Window Days', String(windowDays)],
      ['Total Tickets', String(analytics.volume?.totalTickets ?? 0)],
      ['Completed Tickets', String(analytics.volume?.completedTickets ?? 0)],
      ['No-Show Rate (%)', String(analytics.noShow?.noShowRatePct ?? 0)],
      ['Avg Service Duration (min)', String(analytics.durations?.avgServiceMinutes ?? 'N/A')],
      ['Avg Wait Duration (min)', String(analytics.durations?.avgWaitMinutes ?? 'N/A')],
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smart-queue-report-${windowDays}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getCrowdBadgeVariant = (level?: string) => {
    switch (level) {
      case 'LOW':
        return 'success';
      case 'MODERATE':
        return 'default';
      case 'HIGH':
        return 'warning';
      case 'VERY_HIGH':
        return 'danger';
      default:
        return 'outline';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <BrainCircuit className="w-6 h-6 text-primary" />
            Queue Intelligence &amp; Analytics
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Statistical wait-time estimates, peak-hour traffic, service durations, and no-show analysis from live Supabase records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isSuperAdmin && organizations.length > 0 && (
            <div className="w-44">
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
          <div className="w-36">
            <Select
              value={windowDays}
              onChange={(e) => setWindowDays(e.target.value as '7' | '30' | '90')}
              options={[
                { label: 'Last 7 Days', value: '7' },
                { label: 'Last 30 Days', value: '30' },
                { label: 'Last 90 Days', value: '90' },
              ]}
            />
          </div>
          <Button variant="outline" size="sm" onClick={handleExportReport} disabled={!analytics}>
            <Download className="w-4 h-4 mr-1.5" />
            Export Report
          </Button>
          <Button variant="outline" size="sm" onClick={fetchIntelligenceData} disabled={isLoading}>
            <RefreshCw className={`w-4 h-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      <Tabs
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as 'analytics' | 'simulator')}
        tabs={[
          { id: 'analytics', label: 'Live Analytics & Forecasting' },
          { id: 'simulator', label: 'Queue What-If Simulator' },
        ]}
      />

      {activeTab === 'simulator' ? (
        <QueueSimulatorPanel />
      ) : (
        <>

      {(error || scopeError) && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error || scopeError}</span>
        </div>
      )}

      {analytics?.disclaimer && (
        <div className="flex items-start gap-2 rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
          <Info className="h-4 w-4 shrink-0 mt-0.5 text-primary" />
          <span>{analytics.disclaimer}</span>
        </div>
      )}

      {!selectedBranchId && !isLoadingScope ? (
        <Card className="p-8 text-center text-xs text-muted-foreground">
          Select or create a branch to inspect queue analytics.
        </Card>
      ) : isLoading && !analytics ? (
        <div className="py-12 flex flex-col items-center justify-center space-y-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-xs text-muted-foreground">Computing analytics from Supabase...</p>
        </div>
      ) : (
        <>
          {/* Top KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Crowd Density</span>
                  <Users className="w-4 h-4 text-primary" />
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <Badge variant={getCrowdBadgeVariant(crowd?.crowd_level || crowd?.predicted_crowd_level)}>
                    {crowd?.crowd_level || crowd?.predicted_crowd_level || 'LOW'}
                  </Badge>
                </div>
                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  {analytics?.volume?.waiting ?? 0} waiting · {analytics?.volume?.serving ?? 0} serving
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Queue Volume ({windowDays}d)</span>
                  <BarChart3 className="w-4 h-4 text-indigo-500" />
                </div>
                <div className="mt-2 text-2xl font-bold tabular-nums text-foreground">
                  {analytics?.volume?.totalTickets ?? 0}
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                  {analytics?.volume?.completed ?? 0} completed · {analytics?.volume?.cancelled ?? 0} cancelled
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Avg Wait (Estimated)</span>
                  <Clock className="w-4 h-4 text-amber-500" />
                </div>
                <div className="mt-2 text-2xl font-bold tabular-nums text-foreground">
                  {analytics?.serviceStats?.overallAvgWaitMinutes !== null &&
                  analytics?.serviceStats?.overallAvgWaitMinutes !== undefined
                    ? `~${analytics.serviceStats.overallAvgWaitMinutes}m`
                    : 'Unavailable'}
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {analytics?.serviceStats?.explanation}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Ticket No-Show Rate</span>
                  <UserX className="w-4 h-4 text-destructive" />
                </div>
                <div className="mt-2 text-2xl font-bold tabular-nums text-foreground">
                  {analytics?.noShowAnalysis?.ticketNoShowRatePct !== null &&
                  analytics?.noShowAnalysis?.ticketNoShowRatePct !== undefined
                    ? `${analytics.noShowAnalysis.ticketNoShowRatePct}%`
                    : 'Insufficient data'}
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {analytics?.noShowAnalysis?.ticketNoShowCount ?? 0} no-show of {analytics?.noShowAnalysis?.ticketDecidedCount ?? 0} finalized
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Peak Hours & Service Duration Stats */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader className="pb-3 border-b border-border">
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-primary" />
                  Peak-Hour Traffic ({analytics?.timezone || 'Local'})
                </CardTitle>
                <CardDescription className="text-xs">
                  {analytics?.peakHours?.explanation}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                {!analytics?.peakHours?.hasSufficientData ? (
                  <div className="py-6 text-center text-xs text-muted-foreground">
                    No ticket arrivals recorded in this {windowDays}-day window yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {analytics.peakHours.topPeakHours.map((p: any) => (
                        <Badge key={p.hour} variant="outline" className="text-xs tabular-nums">
                          Peak {p.label}: {p.ticketCount} ticket(s)
                        </Badge>
                      ))}
                    </div>
                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {analytics.peakHours.hourly
                        .filter((h: any) => h.ticketCount > 0)
                        .map((h: any) => {
                          const maxCount = Math.max(
                            1,
                            ...analytics.peakHours.hourly.map((x: any) => x.ticketCount)
                          );
                          const pct = Math.round((h.ticketCount / maxCount) * 100);
                          return (
                            <div key={h.hour} className="flex items-center gap-3 text-xs">
                              <span className="w-12 font-mono text-muted-foreground">{h.label}</span>
                              <div className="flex-1 h-2 rounded bg-muted overflow-hidden">
                                <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                              </div>
                              <span className="w-8 text-right font-medium tabular-nums">{h.ticketCount}</span>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3 border-b border-border">
                <CardTitle className="text-base font-semibold">Service Duration &amp; Wait Statistics</CardTitle>
                <CardDescription className="text-xs">
                  Actual measured service and wait durations compared against configured baselines
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4 space-y-2.5 max-h-72 overflow-y-auto">
                {(analytics?.serviceStats?.services || []).length === 0 ? (
                  <div className="py-6 text-center text-xs text-muted-foreground">
                    No services configured for this branch.
                  </div>
                ) : (
                  analytics.serviceStats.services.map((svc: any) => (
                    <div key={svc.serviceId} className="rounded border border-border p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">{svc.serviceName}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {svc.estimateAvailability}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground tabular-nums">
                        <span>Baseline: {svc.configuredDurationMinutes}m</span>
                        <span>
                          Actual Service:{' '}
                          {svc.actualAvgServiceMinutes !== null ? `~${svc.actualAvgServiceMinutes}m` : 'N/A'}
                        </span>
                        <span>
                          Actual Wait:{' '}
                          {svc.actualAvgWaitMinutes !== null ? `~${svc.actualAvgWaitMinutes}m` : 'N/A'}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground">{svc.explanation}</p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {/* Branch-Level Comparison (where authorized) */}
          {branchComparison.length > 1 && (
            <Card>
              <CardHeader className="pb-3 border-b border-border">
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-primary" />
                  Branch Comparison ({windowDays}d)
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="py-2 pr-4">Branch</th>
                      <th className="py-2 pr-4">Tickets</th>
                      <th className="py-2 pr-4">Completed</th>
                      <th className="py-2 pr-4">No-Show Rate</th>
                      <th className="py-2 pr-4">Est. Avg Wait</th>
                      <th className="py-2">Appointments</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {branchComparison.map((row) => (
                      <tr key={row.branchId}>
                        <td className="py-2.5 pr-4 font-medium text-foreground">{row.branchName}</td>
                        <td className="py-2.5 pr-4 tabular-nums">{row.totalTickets}</td>
                        <td className="py-2.5 pr-4 tabular-nums">{row.completedTickets}</td>
                        <td className="py-2.5 pr-4 tabular-nums">
                          {row.noShowRatePct !== null ? `${row.noShowRatePct}%` : '—'}
                        </td>
                        <td className="py-2.5 pr-4 tabular-nums">
                          {row.avgWaitMinutes !== null ? `~${row.avgWaitMinutes}m` : '—'}
                        </td>
                        <td className="py-2.5 tabular-nums">{row.appointmentCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}

          {/* Counter Recommendations & Forecasts */}
          {recommendations.length > 0 && (
            <Card>
              <CardHeader className="pb-3 border-b border-border">
                <CardTitle className="text-base font-semibold">Counter Allocation Recommendations</CardTitle>
              </CardHeader>
              <CardContent className="pt-4 space-y-2.5">
                {recommendations.map((rec: any) => (
                  <div key={rec.id} className="rounded border border-border p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-foreground">{rec.action_type}</div>
                      <div className="text-muted-foreground">{rec.rationale}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        onClick={() => handleApproveRec(rec.id)}
                        isLoading={actionLoading === `approve-${rec.id}`}
                      >
                        <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleDismissRec(rec.id)}
                        isLoading={actionLoading === `dismiss-${rec.id}`}
                      >
                        <XCircle className="mr-1 h-3.5 w-3.5" /> Dismiss
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </>
      )}
        </>
      )}
    </div>
  );
}
