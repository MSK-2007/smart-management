import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../lib/api.js';
import { useOrgBranchScope } from '../../hooks/useOrgBranchScope.js';
import { useQueueRealtime } from '../../hooks/useQueueRealtime.js';
import { Button } from '../../components/ui/Button.js';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.js';
import { Badge } from '../../components/ui/Badge.js';
import { Modal } from '../../components/ui/Modal.js';
import { Select } from '../../components/ui/Select.js';
import { Input } from '../../components/ui/Input.js';
import {
  SimulatedPhoneCallPanel,
  DemoCallLanguage,
  DemoCallRequest,
} from '../../components/staff/SimulatedPhoneCallPanel.js';
import {
  Ticket,
  Play,
  CheckCircle2,
  Bell,
  PauseCircle,
  PlayCircle,
  UserX,
  ArrowRightLeft,
  Clock,
  Users,
  RefreshCw,
  AlertCircle,
  Phone,
  User,
  XCircle,
  History,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  QueueTicketStatus,
  Counter,
  Department,
  Service,
  QueueStats,
} from '@smart-queue/shared';

export function StaffQueuePage() {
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

  const branchId = selectedBranchId;

  const [counters, setCounters] = useState<Counter[]>([]);
  const [selectedCounterId, setSelectedCounterId] = useState<string>('');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [serviceFilter, setServiceFilter] = useState<string>('');

  const [currentTicket, setCurrentTicket] = useState<any | null>(null);
  const [servingTickets, setServingTickets] = useState<any[]>([]);
  const [waitingTickets, setWaitingTickets] = useState<any[]>([]);
  const [heldTickets, setHeldTickets] = useState<any[]>([]);
  const [todayAppointments, setTodayAppointments] = useState<any[]>([]);
  const [stats, setStats] = useState<QueueStats | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Demo Phone Call State
  const [demoCallLanguage, setDemoCallLanguage] = useState<DemoCallLanguage>('en');
  const [autoDemoCall, setAutoDemoCall] = useState<boolean>(true);
  const [demoCallRequest, setDemoCallRequest] = useState<DemoCallRequest | null>(null);

  // Modals
  const [showCompleteModal, setShowCompleteModal] = useState<boolean>(false);
  const [completionNotes, setCompletionNotes] = useState<string>('');

  const [showHoldModal, setShowHoldModal] = useState<boolean>(false);
  const [holdReason, setHoldReason] = useState<string>('');

  const [showCancelModal, setShowCancelModal] = useState<boolean>(false);
  const [cancelTargetTicket, setCancelTargetTicket] = useState<any | null>(null);
  const [cancelReason, setCancelReason] = useState<string>('');

  const [showHistoryModal, setShowHistoryModal] = useState<boolean>(false);
  const [historyTicket, setHistoryTicket] = useState<any | null>(null);
  const [ticketEvents, setTicketEvents] = useState<any[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState<boolean>(false);

  const [showTransferModal, setShowTransferModal] = useState<boolean>(false);
  const [targetDeptId, setTargetDeptId] = useState<string>('');
  const [targetServiceId, setTargetServiceId] = useState<string>('');
  const [transferReason, setTransferReason] = useState<string>('');

  // 1. Fetch active counters and departments/services for selected branch
  const fetchBranchResources = useCallback(async () => {
    if (!branchId) {
      setCounters([]);
      setSelectedCounterId('');
      setDepartments([]);
      setServices([]);
      return;
    }
    try {
      const [counterRes, deptRes] = await Promise.all([
        api.get<Counter[]>(`/counters/branch/${branchId}`),
        api.get<Department[]>(`/departments/branch/${branchId}`),
      ]);

      if (counterRes.success && counterRes.data) {
        const activeCounters = counterRes.data.filter((c) => c.is_active);
        setCounters(activeCounters);
        setSelectedCounterId((prev) =>
          prev && activeCounters.some((c) => c.id === prev) ? prev : activeCounters[0]?.id || ''
        );
      }

      if (deptRes.success && deptRes.data) {
        setDepartments(deptRes.data);
        const allServices: Service[] = [];
        deptRes.data.forEach((d: any) => {
          if (Array.isArray(d.services)) {
            allServices.push(...d.services.filter((s: Service) => s.is_active));
          }
        });
        setServices(allServices);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load branch counters and services');
    }
  }, [branchId]);

  // 2. Fetch active queue tickets and stats
  const fetchQueueData = useCallback(async () => {
    if (!branchId) {
      setIsLoading(false);
      return;
    }
    try {
      const filterQuery = serviceFilter ? `&serviceId=${encodeURIComponent(serviceFilter)}` : '';
      const todayDate = new Date().toISOString().split('T')[0];
      const [statsRes, activeRes, apptRes] = await Promise.all([
        api.get<QueueStats>(`/queue/stats/${branchId}`),
        api.get<any>(`/queue/active/${branchId}?pageSize=100${filterQuery}`),
        api.get<any[]>(`/appointments/branch/${branchId}?date=${todayDate}`).catch(() => ({ success: false, data: [] })),
      ]);

      if (statsRes.success && statsRes.data) {
        setStats(statsRes.data);
      }

      if (apptRes.success && Array.isArray(apptRes.data)) {
        setTodayAppointments(apptRes.data);
      }

      if (activeRes.success && activeRes.data?.tickets) {
        const tickets = activeRes.data.tickets;
        const activeForCounter = tickets.find(
          (t: any) =>
            t.counter_id === selectedCounterId &&
            (t.status === QueueTicketStatus.CALLED || t.status === QueueTicketStatus.SERVING)
        );
        setCurrentTicket(activeForCounter || null);

        setServingTickets(
          tickets.filter(
            (t: any) =>
              t.status === QueueTicketStatus.CALLED || t.status === QueueTicketStatus.SERVING
          )
        );
        setWaitingTickets(tickets.filter((t: any) => t.status === QueueTicketStatus.WAITING));
        setHeldTickets(tickets.filter((t: any) => t.status === QueueTicketStatus.ON_HOLD));
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to fetch live queue data');
    } finally {
      setIsLoading(false);
    }
  }, [branchId, selectedCounterId, serviceFilter]);

  useEffect(() => {
    fetchBranchResources();
  }, [fetchBranchResources]);

  useEffect(() => {
    setIsLoading(true);
    fetchQueueData();
  }, [fetchQueueData]);

  // Supabase Realtime with automatic reconnect + fallback polling
  const { isConnected } = useQueueRealtime({
    branchId: branchId || undefined,
    onUpdate: fetchQueueData,
  });

  useEffect(() => {
    if (!branchId) return;
    const interval = setInterval(fetchQueueData, 8000);
    return () => clearInterval(interval);
  }, [branchId, fetchQueueData]);

  const handleCheckInAppointment = async (appointmentId: string) => {
    setActionLoading(`checkin-${appointmentId}`);
    setError(null);
    setInfoMsg(null);
    try {
      const res = await api.post<any>(`/appointments/${appointmentId}/check-in`, {});
      if (res.success) {
        setInfoMsg(res.message || 'Customer checked in and queue token assigned.');
        await fetchQueueData();
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to check in appointment');
    } finally {
      setActionLoading(null);
    }
  };

  const triggerDemoCall = useCallback(
    (ticket: any, simulateFailure = false) => {
      if (!ticket) return;
      const counterObj = counters.find((c) => c.id === selectedCounterId);
      const counterLabel = counterObj
        ? `${counterObj.name} (#${counterObj.number})`
        : ticket.counters?.name || 'Assigned Counter';
      setDemoCallRequest({
        id: `demo_${ticket.id}_${Date.now()}`,
        ticketNumber: ticket.ticket_number,
        counterName: counterLabel,
        customerName: ticket.customers?.full_name,
        customerPhone: ticket.customers?.phone || (simulateFailure ? undefined : '+919900000000'),
        language: demoCallLanguage,
        simulateFailure,
      });
    },
    [counters, selectedCounterId, demoCallLanguage]
  );

  const handleCallNext = async () => {
    if (!selectedCounterId) {
      setError('Please select an active counter first.');
      return;
    }
    setActionLoading('call-next');
    setError(null);
    setInfoMsg(null);
    try {
      const res = await api.post<any>('/queue/staff/call-next', {
        counterId: selectedCounterId,
      });
      if (res.success && !res.data) {
        setInfoMsg('No customers are currently waiting in queue.');
      } else if (res.success && res.data && autoDemoCall) {
        triggerDemoCall(res.data);
      }
      await fetchQueueData();
    } catch (err: any) {
      setError(err?.message || 'Error calling next ticket');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRecall = async () => {
    if (!currentTicket) return;
    setActionLoading('recall');
    setError(null);
    try {
      await api.post(`/queue/staff/tickets/${currentTicket.id}/recall`, {
        counterId: selectedCounterId,
      });
      setInfoMsg(`Recalled ticket ${currentTicket.ticket_number}.`);
      if (autoDemoCall) {
        triggerDemoCall(currentTicket);
      }
      await fetchQueueData();
    } catch (err: any) {
      setError(err?.message || 'Error recalling ticket');
    } finally {
      setActionLoading(null);
    }
  };

  const handleStartService = async () => {
    if (!currentTicket) return;
    setActionLoading('start');
    setError(null);
    try {
      await api.post(`/queue/staff/tickets/${currentTicket.id}/start`, {
        counterId: selectedCounterId,
      });
      await fetchQueueData();
    } catch (err: any) {
      setError(err?.message || 'Error starting service');
    } finally {
      setActionLoading(null);
    }
  };

  const handleCompleteService = async () => {
    if (!currentTicket) return;
    setActionLoading('complete');
    setError(null);
    try {
      await api.post(`/queue/staff/tickets/${currentTicket.id}/complete`, {
        counterId: selectedCounterId,
        notes: completionNotes || undefined,
      });
      setShowCompleteModal(false);
      setCompletionNotes('');
      await fetchQueueData();
    } catch (err: any) {
      setError(err?.message || 'Error completing service');
    } finally {
      setActionLoading(null);
    }
  };

  const handleMarkNoShow = async () => {
    if (!currentTicket) return;
    if (!window.confirm(`Mark ticket ${currentTicket.ticket_number} as NO SHOW?`)) return;
    setActionLoading('no-show');
    setError(null);
    try {
      await api.post(`/queue/staff/tickets/${currentTicket.id}/no-show`, {
        counterId: selectedCounterId,
      });
      await fetchQueueData();
    } catch (err: any) {
      setError(err?.message || 'Error marking no-show');
    } finally {
      setActionLoading(null);
    }
  };

  const handleHoldTicket = async () => {
    if (!currentTicket) return;
    setActionLoading('hold');
    setError(null);
    try {
      await api.post(`/queue/staff/tickets/${currentTicket.id}/hold`, {
        counterId: selectedCounterId,
        reason: holdReason || 'Temporarily held by staff',
      });
      setShowHoldModal(false);
      setHoldReason('');
      await fetchQueueData();
    } catch (err: any) {
      setError(err?.message || 'Error holding ticket');
    } finally {
      setActionLoading(null);
    }
  };

  const handleResumeTicket = async (ticketId: string) => {
    setActionLoading(`resume-${ticketId}`);
    setError(null);
    try {
      await api.post(`/queue/staff/tickets/${ticketId}/resume`, {});
      await fetchQueueData();
    } catch (err: any) {
      setError(err?.message || 'Error resuming ticket');
    } finally {
      setActionLoading(null);
    }
  };

  const openCancelModal = (ticket: any) => {
    setCancelTargetTicket(ticket);
    setCancelReason('');
    setShowCancelModal(true);
  };

  const handleCancelTicket = async () => {
    if (!cancelTargetTicket) return;
    setActionLoading('cancel');
    setError(null);
    try {
      await api.post(`/queue/tickets/${cancelTargetTicket.id}/cancel`, {
        reason: cancelReason.trim() || 'Cancelled by staff',
      });
      setShowCancelModal(false);
      setCancelTargetTicket(null);
      await fetchQueueData();
    } catch (err: any) {
      setError(err?.message || 'Failed to cancel ticket');
    } finally {
      setActionLoading(null);
    }
  };

  const openHistoryModal = async (ticket: any) => {
    setHistoryTicket(ticket);
    setTicketEvents([]);
    setShowHistoryModal(true);
    setIsLoadingHistory(true);
    try {
      const res = await api.get<any[]>(`/queue/tickets/${ticket.id}/events`);
      if (res.success && Array.isArray(res.data)) {
        setTicketEvents(res.data);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load ticket history');
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const handleTransferTicket = async () => {
    if (!currentTicket || !targetDeptId || !targetServiceId) {
      setError('Select target department and service.');
      return;
    }
    setActionLoading('transfer');
    setError(null);
    try {
      await api.post(`/queue/staff/tickets/${currentTicket.id}/transfer`, {
        targetDepartmentId: targetDeptId,
        targetServiceId,
        reason: transferReason || 'Transferred by counter staff',
      });
      setShowTransferModal(false);
      setTargetDeptId('');
      setTargetServiceId('');
      setTransferReason('');
      await fetchQueueData();
    } catch (err: any) {
      setError(err?.message || 'Error transferring ticket');
    } finally {
      setActionLoading(null);
    }
  };

  const selectedDeptServices = targetDeptId
    ? ((departments.find((d) => d.id === targetDeptId) as any)?.services || [])
    : [];

  return (
    <div className="space-y-6">
      {/* Header & Operational Selectors */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Staff Queue Workspace
            </h1>
            <Badge variant={isConnected ? 'success' : 'warning'} className="gap-1 text-[11px]">
              {isConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {isConnected ? 'Live' : 'Reconnecting...'}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Manage counter turn calling, active serving, cancellations, and ticket history in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            <div className="w-44">
              <Select
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                options={branches.map((b) => ({ label: b.name, value: b.id }))}
              />
            </div>
          )}
          <div className="w-44">
            <Select
              value={selectedCounterId}
              onChange={(e) => setSelectedCounterId(e.target.value)}
              options={
                counters.length > 0
                  ? counters.map((c) => ({ label: `${c.name} (#${c.number})`, value: c.id }))
                  : [{ label: 'No active counters', value: '' }]
              }
            />
          </div>
          <div className="w-44">
            <Select
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              options={[
                { label: 'All Services', value: '' },
                ...services.map((s) => ({ label: s.name, value: s.id })),
              ]}
            />
          </div>
          <Button variant="outline" size="sm" onClick={fetchQueueData} disabled={isLoading || isLoadingScope}>
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {(error || scopeError) && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error || scopeError}</span>
        </div>
      )}

      {infoMsg && (
        <div className="flex items-start gap-2 rounded-md border border-primary/30 bg-primary/10 p-3 text-xs text-foreground">
          <Bell className="h-4 w-4 shrink-0 mt-0.5 text-primary" />
          <span>{infoMsg}</span>
        </div>
      )}

      {/* Metrics Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-primary" /> Waiting Queue
          </div>
          <div className="text-2xl font-bold mt-1 text-foreground tabular-nums">
            {stats?.total_waiting ?? waitingTickets.length}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
            <Play className="w-3.5 h-3.5 text-emerald-500" /> Serving Now
          </div>
          <div className="text-2xl font-bold mt-1 text-foreground tabular-nums">
            {servingTickets.length}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500" /> Completed Today
          </div>
          <div className="text-2xl font-bold mt-1 text-foreground tabular-nums">
            {stats?.completed_today ?? 0}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-500" /> Avg Wait
          </div>
          <div className="text-2xl font-bold mt-1 text-foreground tabular-nums">
            {stats?.avg_wait_minutes ?? 0}m
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN: Active Counter Console + Currently Serving Across Counters */}
        <div className="lg:col-span-5 space-y-6">
          <Card className="border-primary/40 overflow-hidden">
            <CardHeader className="bg-muted/40 border-b border-border py-4">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base font-semibold">Counter Console</CardTitle>
                  <CardDescription className="text-xs">
                    {counters.find((c) => c.id === selectedCounterId)?.name || 'Select an active counter'}
                  </CardDescription>
                </div>
                {currentTicket && (
                  <Badge variant={currentTicket.status === QueueTicketStatus.SERVING ? 'success' : 'warning'}>
                    {currentTicket.status}
                  </Badge>
                )}
              </div>
            </CardHeader>

            <CardContent className="p-6">
              {currentTicket ? (
                <div className="space-y-5">
                  <div className="p-5 bg-muted/40 rounded-xl border border-border text-center">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Active Token
                    </span>
                    <div className="text-5xl font-black text-foreground tracking-tight mt-1 tabular-nums">
                      {currentTicket.ticket_number}
                    </div>
                    <div className="mt-2 flex items-center justify-center gap-2">
                      <Badge variant="outline">{currentTicket.services?.name || 'Service'}</Badge>
                      <Badge variant="secondary">{currentTicket.priority_level}</Badge>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs bg-card p-3.5 rounded-lg border border-border">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground flex items-center gap-1">
                        <User className="w-3.5 h-3.5" /> Customer
                      </span>
                      <span className="font-semibold text-foreground">
                        {currentTicket.customers?.full_name || 'Walk-in Guest'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5" /> Phone
                      </span>
                      <span className="font-mono text-foreground">
                        {currentTicket.customers?.phone || 'N/A'}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {currentTicket.status === QueueTicketStatus.CALLED ? (
                      <>
                        <Button
                          onClick={handleStartService}
                          isLoading={actionLoading === 'start'}
                          className="col-span-2"
                        >
                          <Play className="w-4 h-4 mr-1.5" /> Start Service
                        </Button>
                        <Button
                          variant="outline"
                          onClick={handleRecall}
                          isLoading={actionLoading === 'recall'}
                        >
                          <Bell className="w-4 h-4 mr-1.5" /> Recall
                        </Button>
                        <Button
                          variant="outline"
                          onClick={handleMarkNoShow}
                          isLoading={actionLoading === 'no-show'}
                        >
                          <UserX className="w-4 h-4 mr-1.5" /> No-Show
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          onClick={() => setShowCompleteModal(true)}
                          className="col-span-2"
                        >
                          <CheckCircle2 className="w-4 h-4 mr-1.5" /> Complete Service
                        </Button>
                        <Button variant="outline" onClick={() => setShowHoldModal(true)}>
                          <PauseCircle className="w-4 h-4 mr-1.5" /> Hold
                        </Button>
                        <Button variant="outline" onClick={() => setShowTransferModal(true)}>
                          <ArrowRightLeft className="w-4 h-4 mr-1.5" /> Transfer
                        </Button>
                      </>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openHistoryModal(currentTicket)}
                    >
                      <History className="w-3.5 h-3.5 mr-1" /> History
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      onClick={() => openCancelModal(currentTicket)}
                    >
                      <XCircle className="w-3.5 h-3.5 mr-1" /> Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="py-8 text-center space-y-4">
                  <Ticket className="w-10 h-10 text-muted-foreground mx-auto" />
                  <div>
                    <h3 className="text-base font-semibold text-foreground">Counter Ready</h3>
                    <p className="text-xs text-muted-foreground mt-1">
                      {waitingTickets.length} customer(s) waiting in queue.
                    </p>
                  </div>
                  <Button
                    onClick={handleCallNext}
                    isLoading={actionLoading === 'call-next'}
                    disabled={!selectedCounterId}
                    className="w-full"
                  >
                    <Bell className="w-4 h-4 mr-2" /> Call Next Ticket
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Currently Serving Across Branch */}
          <Card>
            <CardHeader className="py-3 border-b border-border">
              <CardTitle className="text-sm font-semibold">
                Currently Serving / Called ({servingTickets.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {servingTickets.length === 0 ? (
                <div className="p-4 text-xs text-muted-foreground text-center">
                  No tickets are currently called or being served.
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {servingTickets.map((t) => (
                    <div key={t.id} className="p-3 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono font-bold text-foreground">{t.ticket_number}</span>
                        <Badge variant={t.status === QueueTicketStatus.SERVING ? 'success' : 'warning'} className="text-[10px]">
                          {t.status}
                        </Badge>
                        <span className="text-muted-foreground">{t.services?.name}</span>
                      </div>
                      <Button variant="ghost" size="sm" onClick={() => openHistoryModal(t)}>
                        <History className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* RIGHT COLUMN: Waiting & Held Queues */}
        <div className="lg:col-span-7 space-y-6">
          <Card>
            <CardHeader className="border-b border-border py-4">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-semibold">
                  Waiting Queue ({waitingTickets.length})
                </CardTitle>
                <span className="text-xs text-muted-foreground">Priority-first order</span>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {waitingTickets.length === 0 ? (
                <div className="p-10 text-center text-xs text-muted-foreground">
                  No customers are currently waiting in queue.
                </div>
              ) : (
                <div className="divide-y divide-border max-h-[460px] overflow-y-auto">
                  {waitingTickets.map((t, index) => (
                    <div key={t.id} className="p-4 flex items-center justify-between hover:bg-muted/30">
                      <div className="flex items-center gap-3.5">
                        <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center text-xs font-bold text-muted-foreground tabular-nums">
                          {index + 1}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-foreground">{t.ticket_number}</span>
                            <Badge variant="outline" className="text-[10px]">{t.priority_level}</Badge>
                            <span className="text-xs text-muted-foreground">{t.services?.name}</span>
                          </div>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            {t.customers?.full_name || 'Walk-in'} · Issued {new Date(t.issued_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="sm" onClick={() => openHistoryModal(t)} title="View ticket history">
                          <History className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() => openCancelModal(t)}
                          title="Cancel ticket"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {heldTickets.length > 0 && (
            <Card className="border-amber-500/30">
              <CardHeader className="bg-amber-500/5 border-b border-border py-3">
                <CardTitle className="text-sm font-semibold">
                  On-Hold Tickets ({heldTickets.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0 divide-y divide-border">
                {heldTickets.map((t) => (
                  <div key={t.id} className="p-4 flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-foreground">{t.ticket_number}</span>
                        <span className="text-xs text-muted-foreground">{t.customers?.full_name}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">{t.notes || 'Temporarily held'}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleResumeTicket(t.id)}
                        isLoading={actionLoading === `resume-${t.id}`}
                      >
                        <PlayCircle className="w-3.5 h-3.5 mr-1" /> Resume
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => openCancelModal(t)}>
                        <XCircle className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Demo Mode Simulated Phone Calling */}
          <SimulatedPhoneCallPanel
            callRequest={demoCallRequest}
            preferredLanguage={demoCallLanguage}
            onChangeLanguage={setDemoCallLanguage}
            autoCallEnabled={autoDemoCall}
            onToggleAutoCall={setAutoDemoCall}
            onManualDemoCall={() => {
              const target = currentTicket || waitingTickets[0] || servingTickets[0];
              if (target) triggerDemoCall(target, false);
            }}
            onSimulateFailedCall={() => {
              const target = currentTicket || waitingTickets[0] || servingTickets[0];
              if (target) triggerDemoCall(target, true);
            }}
            canCallCurrent={Boolean(currentTicket || waitingTickets.length > 0 || servingTickets.length > 0)}
          />

          {/* Today's Appointments Integration */}
          <Card>
            <CardHeader className="border-b border-border py-3">
              <CardTitle className="text-sm font-semibold">
                Today&apos;s Appointments ({todayAppointments.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {todayAppointments.length === 0 ? (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  No scheduled appointments for today at this branch.
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {todayAppointments.map((appt) => (
                    <div key={appt.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-foreground">
                            {appt.customers?.full_name || 'Visitor'}
                          </span>
                          <Badge variant={appt.status === 'CONFIRMED' ? 'default' : appt.status === 'CHECKED_IN' ? 'success' : 'outline'}>
                            {appt.status}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                          {String(appt.start_time).slice(0, 5)} · {appt.services?.name || 'Service'}
                        </p>
                      </div>
                      {appt.status === 'CONFIRMED' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleCheckInAppointment(appt.id)}
                          isLoading={actionLoading === `checkin-${appt.id}`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                          Check In
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Complete Service Modal */}
      <Modal isOpen={showCompleteModal} onClose={() => setShowCompleteModal(false)} title="Complete Service">
        <div className="space-y-4">
          <textarea
            className="w-full rounded-md border border-border bg-background p-3 text-sm"
            rows={3}
            placeholder="Optional resolution notes..."
            value={completionNotes}
            onChange={(e) => setCompletionNotes(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setShowCompleteModal(false)}>Cancel</Button>
            <Button onClick={handleCompleteService} isLoading={actionLoading === 'complete'}>
              Confirm Complete
            </Button>
          </div>
        </div>
      </Modal>

      {/* Hold Ticket Modal */}
      <Modal isOpen={showHoldModal} onClose={() => setShowHoldModal(false)} title="Hold Ticket">
        <div className="space-y-4">
          <Input
            label="Hold Reason"
            placeholder="e.g. Waiting for lab report"
            value={holdReason}
            onChange={(e) => setHoldReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setShowHoldModal(false)}>Cancel</Button>
            <Button onClick={handleHoldTicket} isLoading={actionLoading === 'hold'}>
              Place on Hold
            </Button>
          </div>
        </div>
      </Modal>

      {/* Cancel Ticket Modal */}
      <Modal isOpen={showCancelModal} onClose={() => setShowCancelModal(false)} title={`Cancel Ticket ${cancelTargetTicket?.ticket_number || ''}`}>
        <div className="space-y-4">
          <Input
            label="Cancellation Reason"
            placeholder="e.g. Customer left facility"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setShowCancelModal(false)}>Back</Button>
            <Button variant="danger" onClick={handleCancelTicket} isLoading={actionLoading === 'cancel'}>
              Confirm Cancellation
            </Button>
          </div>
        </div>
      </Modal>

      {/* Ticket History Modal */}
      <Modal
        isOpen={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
        title={`Ticket History — ${historyTicket?.ticket_number || ''}`}
      >
        <div className="space-y-3 max-h-80 overflow-y-auto">
          {isLoadingHistory ? (
            <div className="py-6 text-center text-xs text-muted-foreground">Loading ticket events...</div>
          ) : ticketEvents.length === 0 ? (
            <div className="py-6 text-center text-xs text-muted-foreground">No events recorded yet.</div>
          ) : (
            ticketEvents.map((evt) => (
              <div key={evt.id} className="rounded-md border border-border p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">{evt.event_type}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {new Date(evt.created_at).toLocaleTimeString()}
                  </span>
                </div>
                {(evt.previous_status || evt.new_status) && (
                  <div className="text-muted-foreground">
                    {evt.previous_status || 'NEW'} → <strong>{evt.new_status}</strong>
                  </div>
                )}
                {evt.profiles && (
                  <div className="text-muted-foreground">
                    By: {evt.profiles.first_name} {evt.profiles.last_name} ({evt.actor_role})
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </Modal>

      {/* Transfer Ticket Modal */}
      <Modal isOpen={showTransferModal} onClose={() => setShowTransferModal(false)} title="Transfer Ticket">
        <div className="space-y-4">
          <Select
            label="Target Department"
            value={targetDeptId}
            onChange={(e) => {
              setTargetDeptId(e.target.value);
              setTargetServiceId('');
            }}
            options={[
              { label: 'Select department...', value: '' },
              ...departments.map((d) => ({ label: d.name, value: d.id })),
            ]}
          />
          <Select
            label="Target Service"
            value={targetServiceId}
            onChange={(e) => setTargetServiceId(e.target.value)}
            options={[
              { label: 'Select service...', value: '' },
              ...selectedDeptServices.map((s: any) => ({ label: s.name, value: s.id })),
            ]}
          />
          <Input
            label="Transfer Reason"
            placeholder="Reason for transfer"
            value={transferReason}
            onChange={(e) => setTransferReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setShowTransferModal(false)}>Cancel</Button>
            <Button onClick={handleTransferTicket} isLoading={actionLoading === 'transfer'}>
              Confirm Transfer
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
