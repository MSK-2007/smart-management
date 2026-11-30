import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext.js';
import { api } from '../../lib/api.js';
import { supabase } from '../../lib/supabase.js';
import { Button } from '../../components/ui/Button.js';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.js';
import { Badge } from '../../components/ui/Badge.js';
import { Modal } from '../../components/ui/Modal.js';
import { Select } from '../../components/ui/Select.js';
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
  MapPin,
  RefreshCw,
  AlertCircle,
  Phone,
  User,
} from 'lucide-react';
import {
  QueueTicket,
  QueueTicketStatus,
  Counter,
  CounterStatus,
  Department,
  Service,
  QueueStats,
} from '@smart-queue/shared';

export function StaffQueuePage() {
  const { user } = useAuth();

  // Selected operational scope
  const [counters, setCounters] = useState<Counter[]>([]);
  const [selectedCounterId, setSelectedCounterId] = useState<string>('');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [services, setServices] = useState<Service[]>([]);

  // Queue state
  const [currentTicket, setCurrentTicket] = useState<any | null>(null);
  const [waitingTickets, setWaitingTickets] = useState<any[]>([]);
  const [heldTickets, setHeldTickets] = useState<any[]>([]);
  const [stats, setStats] = useState<QueueStats | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Modals
  const [showCompleteModal, setShowCompleteModal] = useState<boolean>(false);
  const [completionNotes, setCompletionNotes] = useState<string>('');

  const [showHoldModal, setShowHoldModal] = useState<boolean>(false);
  const [holdReason, setHoldReason] = useState<string>('');

  const [showTransferModal, setShowTransferModal] = useState<boolean>(false);
  const [targetDeptId, setTargetDeptId] = useState<string>('');
  const [targetServiceId, setTargetServiceId] = useState<string>('');
  const [transferReason, setTransferReason] = useState<string>('');

  const branchId = user?.branchId || (user as any)?.profile?.metadata?.branch_id || '';

  // 1. Fetch available counters at staff's branch
  const fetchCounters = useCallback(async () => {
    try {
      const res = await api.get<Counter[]>('/counters');
      if (res.success && res.data) {
        const branchCounters = branchId ? res.data.filter((c) => c.branch_id === branchId) : res.data;
        setCounters(branchCounters);
        if (branchCounters.length > 0 && !selectedCounterId) {
          setSelectedCounterId(branchCounters[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to load counters:', err);
    }
  }, [branchId, selectedCounterId]);

  // 2. Fetch active queue tickets and stats
  const fetchQueueData = useCallback(async () => {
    if (!branchId && !selectedCounterId) return;
    try {
      // Fetch queue stats
      if (branchId) {
        const statsRes = await api.get<QueueStats>(`/queue/stats/${branchId}`);
        if (statsRes.success && statsRes.data) {
          setStats(statsRes.data);
        }

        // Fetch active queue
        const activeRes = await api.get<any>(`/queue/active/${branchId}?pageSize=50`);
        if (activeRes.success && activeRes.data?.tickets) {
          const tickets = activeRes.data.tickets;

          // Find current ticket for selected counter
          const activeForCounter = tickets.find(
            (t: any) =>
              t.counter_id === selectedCounterId &&
              (t.status === QueueTicketStatus.CALLED || t.status === QueueTicketStatus.SERVING)
          );
          setCurrentTicket(activeForCounter || null);

          // Waiting tickets
          const waiting = tickets.filter((t: any) => t.status === QueueTicketStatus.WAITING);
          setWaitingTickets(waiting);

          // Held tickets
          const held = tickets.filter((t: any) => t.status === QueueTicketStatus.ON_HOLD);
          setHeldTickets(held);
        }
      }
    } catch (err) {
      console.error('Error fetching queue data:', err);
    } finally {
      setIsLoading(false);
    }
  }, [branchId, selectedCounterId]);

  // Load initial data
  useEffect(() => {
    fetchCounters();
  }, [fetchCounters]);

  useEffect(() => {
    fetchQueueData();

    // Subscribe to realtime updates on queue_tickets
    const channel = supabase
      .channel('staff_queue_channel')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'queue_tickets' },
        () => {
          fetchQueueData();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'counters' },
        () => {
          fetchQueueData();
        }
      )
      .subscribe();

    const interval = setInterval(fetchQueueData, 5000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, [fetchQueueData]);

  // Load departments for transfer modal
  useEffect(() => {
    if (!branchId) return;
    async function loadDepts() {
      try {
        const res = await api.get<Department[]>(`/departments?branchId=${branchId}`);
        if (res.success && res.data) {
          setDepartments(res.data);
        }
      } catch (err) {
        console.error(err);
      }
    }
    loadDepts();
  }, [branchId]);

  // ==============================================================================
  // STAFF QUEUE ACTIONS
  // ==============================================================================

  const handleCallNext = async () => {
    if (!selectedCounterId) {
      alert('Please select an active counter first');
      return;
    }
    setActionLoading('call-next');
    try {
      const res = await api.post<any>('/queue/staff/call-next', {
        counterId: selectedCounterId,
      });
      if (res.success) {
        if (!res.data) {
          alert('No customers are currently waiting in queue.');
        }
        await fetchQueueData();
      } else {
        alert(res.error || 'Failed to call customer');
      }
    } catch (err: any) {
      alert(err.message || 'Error calling next ticket');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRecall = async () => {
    if (!currentTicket) return;
    setActionLoading('recall');
    try {
      await api.post(`/queue/staff/tickets/${currentTicket.id}/recall`, {
        counterId: selectedCounterId,
      });
      alert(`Token ${currentTicket.ticket_number} recalled.`);
    } catch (err: any) {
      alert(err.message || 'Failed to recall');
    } finally {
      setActionLoading(null);
    }
  };

  const handleStartService = async () => {
    if (!currentTicket) return;
    setActionLoading('start');
    try {
      const res = await api.post(`/queue/staff/tickets/${currentTicket.id}/start`, {
        counterId: selectedCounterId,
      });
      if (res.success) {
        await fetchQueueData();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to start service');
    } finally {
      setActionLoading(null);
    }
  };

  const handleCompleteService = async () => {
    if (!currentTicket) return;
    setActionLoading('complete');
    try {
      const res = await api.post(`/queue/staff/tickets/${currentTicket.id}/complete`, {
        counterId: selectedCounterId,
        notes: completionNotes || undefined,
      });
      if (res.success) {
        setShowCompleteModal(false);
        setCompletionNotes('');
        await fetchQueueData();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to complete ticket');
    } finally {
      setActionLoading(null);
    }
  };

  const handleMarkNoShow = async () => {
    if (!currentTicket) return;
    if (!confirm(`Mark token ${currentTicket.ticket_number} as NO-SHOW?`)) return;

    setActionLoading('no-show');
    try {
      const res = await api.post(`/queue/staff/tickets/${currentTicket.id}/no-show`, {
        counterId: selectedCounterId,
      });
      if (res.success) {
        await fetchQueueData();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to mark no-show');
    } finally {
      setActionLoading(null);
    }
  };

  const handleHoldTicket = async () => {
    if (!currentTicket) return;
    setActionLoading('hold');
    try {
      const res = await api.post(`/queue/staff/tickets/${currentTicket.id}/hold`, {
        counterId: selectedCounterId,
        reason: holdReason || undefined,
      });
      if (res.success) {
        setShowHoldModal(false);
        setHoldReason('');
        await fetchQueueData();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to hold ticket');
    } finally {
      setActionLoading(null);
    }
  };

  const handleResumeTicket = async (ticketId: string) => {
    setActionLoading(`resume-${ticketId}`);
    try {
      const res = await api.post(`/queue/staff/tickets/${ticketId}/resume`, {});
      if (res.success) {
        await fetchQueueData();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to resume ticket');
    } finally {
      setActionLoading(null);
    }
  };

  const handleTransfer = async () => {
    if (!currentTicket || !targetDeptId || !targetServiceId) {
      alert('Please select target department and service');
      return;
    }
    setActionLoading('transfer');
    try {
      const res = await api.post(`/queue/staff/tickets/${currentTicket.id}/transfer`, {
        targetDepartmentId: targetDeptId,
        targetServiceId,
        reason: transferReason || undefined,
      });
      if (res.success) {
        setShowTransferModal(false);
        setTargetDeptId('');
        setTargetServiceId('');
        setTransferReason('');
        await fetchQueueData();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to transfer ticket');
    } finally {
      setActionLoading(null);
    }
  };

  const selectedCounter = counters.find((c) => c.id === selectedCounterId);

  return (
    <div className="space-y-6">
      {/* Top Operational Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold">
            <Ticket className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Staff Queue Operations</h2>
            <p className="text-xs text-slate-500">
              Assigned Desk: <span className="font-semibold text-blue-600">{selectedCounter?.name || 'Select Counter'}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="w-52">
            <Select
              value={selectedCounterId}
              onChange={(e) => setSelectedCounterId(e.target.value)}
              options={counters.map((c) => ({
                label: `${c.name} (${c.number}) - ${c.status}`,
                value: c.id,
              }))}
              placeholder="Select Counter"
            />
          </div>
          <Button variant="outline" size="sm" onClick={fetchQueueData}>
            <RefreshCw className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="p-4 border-l-4 border-l-blue-500">
          <span className="text-xs font-semibold text-slate-500 uppercase">Waiting</span>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            {stats?.total_waiting || waitingTickets.length}
          </div>
        </Card>
        <Card className="p-4 border-l-4 border-l-emerald-500">
          <span className="text-xs font-semibold text-slate-500 uppercase">Completed Today</span>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            {stats?.completed_today || 0}
          </div>
        </Card>
        <Card className="p-4 border-l-4 border-l-amber-500">
          <span className="text-xs font-semibold text-slate-500 uppercase">On Hold</span>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            {heldTickets.length}
          </div>
        </Card>
        <Card className="p-4 border-l-4 border-l-purple-500">
          <span className="text-xs font-semibold text-slate-500 uppercase">Active Desks</span>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            {stats?.active_counters || counters.length}
          </div>
        </Card>
      </div>

      {/* Central Split Layout: Current Ticket vs Waiting Line */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* CURRENT SERVING TICKET (7 Columns) */}
        <div className="lg:col-span-7 space-y-4">
          <Card className="border-2 border-blue-500/40 shadow-xl overflow-hidden">
            <CardHeader className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <Play className="w-4 h-4 text-blue-600" />
                  Currently Called / Serving
                </CardTitle>
                {currentTicket && (
                  <Badge variant={currentTicket.status === QueueTicketStatus.SERVING ? 'success' : 'warning'}>
                    {currentTicket.status}
                  </Badge>
                )}
              </div>
            </CardHeader>

            <CardContent className="p-6">
              {currentTicket ? (
                <div className="space-y-6">
                  {/* Big Token Number Display */}
                  <div className="p-6 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white text-center shadow-lg shadow-blue-500/20">
                    <span className="text-xs uppercase font-semibold text-blue-200 tracking-wider">Active Token</span>
                    <h2 className="text-6xl font-black tracking-tight my-2">{currentTicket.ticket_number}</h2>
                    <p className="text-sm text-blue-100 font-medium">
                      {currentTicket.services?.name || 'General Service'}
                    </p>
                  </div>

                  {/* Customer Information */}
                  <div className="grid grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 text-sm">
                    <div>
                      <span className="text-xs text-slate-500 block">Customer Name</span>
                      <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 mt-0.5">
                        <User className="w-4 h-4 text-slate-400" />
                        {currentTicket.customers?.full_name || 'Walk-In Customer'}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-slate-500 block">Phone</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 mt-0.5">
                        <Phone className="w-4 h-4 text-slate-400" />
                        {currentTicket.customers?.phone || 'N/A'}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-slate-500 block">Priority</span>
                      <Badge variant="outline" className="mt-1">
                        {currentTicket.priority_level}
                      </Badge>
                    </div>
                    <div>
                      <span className="text-xs text-slate-500 block">Time Elapsed</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 mt-1">
                        <Clock className="w-4 h-4 text-blue-500" />
                        ~{currentTicket.services?.estimated_duration_minutes || 15}m allocated
                      </span>
                    </div>
                  </div>

                  {/* Actions Grid */}
                  <div className="space-y-3">
                    {currentTicket.status === QueueTicketStatus.CALLED ? (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        <Button
                          className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                          isLoading={actionLoading === 'start'}
                          onClick={handleStartService}
                        >
                          <Play className="w-4 h-4 mr-1.5" />
                          Start Service
                        </Button>
                        <Button
                          variant="outline"
                          isLoading={actionLoading === 'recall'}
                          onClick={handleRecall}
                        >
                          <Bell className="w-4 h-4 mr-1.5 text-blue-500" />
                          Recall
                        </Button>
                        <Button
                          variant="outline"
                          className="text-red-600 border-red-200 hover:bg-red-50"
                          isLoading={actionLoading === 'no-show'}
                          onClick={handleMarkNoShow}
                        >
                          <UserX className="w-4 h-4 mr-1.5 text-red-500" />
                          No-Show
                        </Button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        <Button
                          className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                          isLoading={actionLoading === 'complete'}
                          onClick={() => setShowCompleteModal(true)}
                        >
                          <CheckCircle2 className="w-4 h-4 mr-1.5" />
                          Complete
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => setShowHoldModal(true)}
                        >
                          <PauseCircle className="w-4 h-4 mr-1.5 text-amber-500" />
                          Hold
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => setShowTransferModal(true)}
                        >
                          <ArrowRightLeft className="w-4 h-4 mr-1.5 text-purple-500" />
                          Transfer
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="py-12 text-center space-y-4">
                  <div className="w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto text-slate-400">
                    <Ticket className="w-8 h-8" />
                  </div>
                  <h4 className="text-lg font-bold text-slate-800 dark:text-slate-200">
                    Counter Is Ready
                  </h4>
                  <p className="text-sm text-slate-500 max-w-xs mx-auto">
                    No ticket currently assigned to this counter. Call the next eligible customer to start.
                  </p>
                  <Button
                    className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-8 py-2.5 text-base shadow-lg shadow-blue-500/20"
                    isLoading={actionLoading === 'call-next'}
                    onClick={handleCallNext}
                  >
                    <Bell className="w-5 h-5 mr-2" />
                    Call Next Customer
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* HELD TICKETS ACCORDION/CARD */}
          {heldTickets.length > 0 && (
            <Card className="border-amber-500/40 bg-amber-50/20 dark:bg-amber-950/10">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold flex items-center gap-2 text-amber-800 dark:text-amber-400">
                  <PauseCircle className="w-4 h-4" />
                  On-Hold Customers ({heldTickets.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {heldTickets.map((ht) => (
                  <div
                    key={ht.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
                  >
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white mr-2">{ht.ticket_number}</span>
                      <span className="text-xs text-slate-500">{ht.customers?.full_name}</span>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      isLoading={actionLoading === `resume-${ht.id}`}
                      onClick={() => handleResumeTicket(ht.id)}
                    >
                      <PlayCircle className="w-3.5 h-3.5 mr-1 text-emerald-500" />
                      Resume
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        {/* WAITING QUEUE LIST (5 Columns) */}
        <div className="lg:col-span-5">
          <Card className="h-full flex flex-col">
            <CardHeader className="pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-600" />
                  Waiting Customers ({waitingTickets.length})
                </CardTitle>
                <Button
                  size="sm"
                  className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs"
                  disabled={waitingTickets.length === 0 || !!currentTicket}
                  isLoading={actionLoading === 'call-next'}
                  onClick={handleCallNext}
                >
                  Call Next
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-0 flex-1 overflow-y-auto max-h-[600px] divide-y divide-slate-100 dark:divide-slate-800">
              {waitingTickets.length === 0 ? (
                <div className="py-16 text-center text-slate-400 text-sm">
                  No customers waiting in line.
                </div>
              ) : (
                waitingTickets.map((t, idx) => (
                  <div
                    key={t.id}
                    className="p-3.5 hover:bg-slate-50 dark:hover:bg-slate-900/60 transition-colors flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-bold text-xs text-slate-600 dark:text-slate-300">
                        #{idx + 1}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-white text-base">
                            {t.ticket_number}
                          </span>
                          {t.priority_level !== 'REGULAR' && (
                            <Badge variant="warning" className="text-[10px] px-1.5 py-0">
                              {t.priority_level}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          {t.customers?.full_name || 'Walk-In'} • {t.services?.name}
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-xs font-semibold text-slate-400 block">
                        ~{t.estimated_wait_minutes || 10}m
                      </span>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* COMPLETE SERVICE MODAL */}
      <Modal
        isOpen={showCompleteModal}
        onClose={() => setShowCompleteModal(false)}
        title={`Complete Ticket ${currentTicket?.ticket_number}`}
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Confirm completion of service for{' '}
            <strong>{currentTicket?.customers?.full_name || 'Customer'}</strong>.
          </p>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Service Notes (Optional)</label>
            <textarea
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              rows={3}
              placeholder="Resolution details or notes..."
              value={completionNotes}
              onChange={(e) => setCompletionNotes(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setShowCompleteModal(false)}>
              Cancel
            </Button>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              isLoading={actionLoading === 'complete'}
              onClick={handleCompleteService}
            >
              Confirm Completion
            </Button>
          </div>
        </div>
      </Modal>

      {/* HOLD MODAL */}
      <Modal
        isOpen={showHoldModal}
        onClose={() => setShowHoldModal(false)}
        title={`Hold Ticket ${currentTicket?.ticket_number}`}
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Place customer on hold temporarily (e.g. gathering documents). The counter will be freed up.
          </p>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Hold Reason</label>
            <textarea
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
              rows={2}
              placeholder="e.g. Customer stepped out to photocopy ID..."
              value={holdReason}
              onChange={(e) => setHoldReason(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setShowHoldModal(false)}>
              Cancel
            </Button>
            <Button
              className="bg-amber-600 hover:bg-amber-700 text-white font-semibold"
              isLoading={actionLoading === 'hold'}
              onClick={handleHoldTicket}
            >
              Put on Hold
            </Button>
          </div>
        </div>
      </Modal>

      {/* TRANSFER MODAL */}
      <Modal
        isOpen={showTransferModal}
        onClose={() => setShowTransferModal(false)}
        title={`Transfer Ticket ${currentTicket?.ticket_number}`}
      >
        <div className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Target Department</label>
            <Select
              value={targetDeptId}
              onChange={(e) => {
                setTargetDeptId(e.target.value);
                // Also trigger services load for this dept
                api.get<Service[]>(`/departments/${e.target.value}/services`).then((res) => {
                  if (res.success && res.data) setServices(res.data);
                });
              }}
              options={departments.map((d) => ({ label: d.name, value: d.id }))}
              placeholder="Select Department"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Target Service</label>
            <Select
              value={targetServiceId}
              onChange={(e) => setTargetServiceId(e.target.value)}
              options={services.map((s) => ({ label: s.name, value: s.id }))}
              placeholder="Select Service"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Reason for Transfer</label>
            <textarea
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              rows={2}
              placeholder="e.g. Requires specialist verification..."
              value={transferReason}
              onChange={(e) => setTransferReason(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setShowTransferModal(false)}>
              Cancel
            </Button>
            <Button
              className="bg-purple-600 hover:bg-purple-700 text-white font-semibold"
              isLoading={actionLoading === 'transfer'}
              onClick={handleTransfer}
            >
              Transfer Ticket
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
