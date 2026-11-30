import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext.js';
import { api } from '../../lib/api.js';
import { supabase } from '../../lib/supabase.js';
import { Button } from '../../components/ui/Button.js';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.js';
import { Badge } from '../../components/ui/Badge.js';
import { Input } from '../../components/ui/Input.js';
import { Select } from '../../components/ui/Select.js';
import { Modal } from '../../components/ui/Modal.js';
import {
  Activity,
  Users,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Search,
  Filter,
  RefreshCw,
  SlidersHorizontal,
  ArrowRightLeft,
  XCircle,
  Eye,
  Tv,
  ExternalLink,
} from 'lucide-react';
import {
  QueueTicket,
  QueueTicketStatus,
  PriorityLevel,
  Branch,
  Department,
  Service,
  QueueStats,
} from '@smart-queue/shared';

export function AdminQueueControlPage() {
  const { user } = useAuth();

  // Filters & State
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [services, setServices] = useState<Service[]>([]);

  const [selectedDeptId, setSelectedDeptId] = useState<string>('');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [selectedPriority, setSelectedPriority] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Queue Data
  const [tickets, setTickets] = useState<any[]>([]);
  const [stats, setStats] = useState<QueueStats | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [totalCount, setTotalCount] = useState<number>(0);

  // Selected Ticket for Actions
  const [activeTicket, setActiveTicket] = useState<any | null>(null);
  const [showPriorityModal, setShowPriorityModal] = useState<boolean>(false);
  const [newPriority, setNewPriority] = useState<PriorityLevel>(PriorityLevel.REGULAR);
  const [priorityReason, setPriorityReason] = useState<string>('');

  const [showCancelModal, setShowCancelModal] = useState<boolean>(false);
  const [cancelReason, setCancelReason] = useState<string>('');

  // Load branches
  useEffect(() => {
    async function loadBranches() {
      try {
        const res = await api.get<Branch[]>('/branches');
        if (res.success && res.data) {
          const active = res.data.filter((b) => b.is_active);
          setBranches(active);
          if (active.length > 0 && !selectedBranchId) {
            setSelectedBranchId(active[0].id);
          }
        }
      } catch (err) {
        console.error(err);
      }
    }
    loadBranches();
  }, [selectedBranchId]);

  // Load departments for selected branch
  useEffect(() => {
    if (!selectedBranchId) return;
    async function loadDepts() {
      try {
        const res = await api.get<Department[]>(`/departments?branchId=${selectedBranchId}`);
        if (res.success && res.data) {
          setDepartments(res.data);
        }
      } catch (err) {
        console.error(err);
      }
    }
    loadDepts();
  }, [selectedBranchId]);

  // Fetch queue and stats
  const fetchControlRoomData = useCallback(async () => {
    if (!selectedBranchId) return;
    try {
      // 1. Fetch KPI stats
      const statsRes = await api.get<QueueStats>(`/queue/stats/${selectedBranchId}`);
      if (statsRes.success && statsRes.data) {
        setStats(statsRes.data);
      }

      // 2. Fetch active queue with filters
      let queryParams = `branchId=${selectedBranchId}&pageSize=50`;
      if (selectedDeptId) queryParams += `&departmentId=${selectedDeptId}`;
      if (selectedServiceId) queryParams += `&serviceId=${selectedServiceId}`;
      if (selectedStatus) queryParams += `&status=${selectedStatus}`;
      if (selectedPriority) queryParams += `&priority=${selectedPriority}`;
      if (searchTerm) queryParams += `&search=${encodeURIComponent(searchTerm)}`;

      const queueRes = await api.get<any>(`/queue/active/${selectedBranchId}?${queryParams}`);
      if (queueRes.success && queueRes.data) {
        setTickets(queueRes.data.tickets || []);
        setTotalCount(queueRes.data.total || 0);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, [selectedBranchId, selectedDeptId, selectedServiceId, selectedStatus, selectedPriority, searchTerm]);

  useEffect(() => {
    fetchControlRoomData();

    // Supabase Realtime Subscription
    const channel = supabase
      .channel('admin_control_room')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'queue_tickets' }, () => {
        fetchControlRoomData();
      })
      .subscribe();

    const interval = setInterval(fetchControlRoomData, 6000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, [fetchControlRoomData]);

  // Priority Change
  const handleChangePriority = async () => {
    if (!activeTicket) return;
    try {
      const res = await api.patch(`/queue/admin/tickets/${activeTicket.id}/priority`, {
        priorityLevel: newPriority,
        reason: priorityReason || 'Administrative priority adjustment',
      });
      if (res.success) {
        setShowPriorityModal(false);
        setPriorityReason('');
        await fetchControlRoomData();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to change priority');
    }
  };

  // Ticket Cancellation
  const handleCancelTicket = async () => {
    if (!activeTicket) return;
    try {
      const res = await api.post(`/queue/tickets/${activeTicket.id}/cancel`, {
        reason: cancelReason || 'Administrative cancellation from control room',
      });
      if (res.success) {
        setShowCancelModal(false);
        setCancelReason('');
        await fetchControlRoomData();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to cancel ticket');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header with TV Display Link */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="w-6 h-6 text-blue-600" />
            Queue Control Room
          </h1>
          <p className="text-sm text-slate-500">
            Real-time branch queue monitoring, dispatch, and SLA enforcement
          </p>
        </div>

        <div className="flex items-center gap-3">
          {selectedBranchId && (
            <a
              href={`/display/${selectedBranchId}`}
              target="_blank"
              rel="noreferrer"
            >
              <Button variant="outline" className="flex items-center gap-2">
                <Tv className="w-4 h-4 text-purple-600" />
                Open TV Display
                <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
              </Button>
            </a>
          )}
          <Button variant="outline" size="sm" onClick={fetchControlRoomData}>
            <RefreshCw className="w-4 h-4 mr-1.5" />
            Refresh
          </Button>
        </div>
      </div>

      {/* KPI Stats Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        <Card className="p-3.5 border-l-4 border-l-blue-600">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Waiting</span>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-0.5">
            {stats?.total_waiting || 0}
          </div>
        </Card>
        <Card className="p-3.5 border-l-4 border-l-amber-500">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">In Service</span>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-0.5">
            {stats?.currently_serving || 0}
          </div>
        </Card>
        <Card className="p-3.5 border-l-4 border-l-emerald-600">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Completed</span>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-0.5">
            {stats?.completed_today || 0}
          </div>
        </Card>
        <Card className="p-3.5 border-l-4 border-l-rose-500">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">No-Shows</span>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-0.5">
            {stats?.no_show_today || 0}
          </div>
        </Card>
        <Card className="p-3.5 border-l-4 border-l-purple-600">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Avg Wait</span>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-0.5">
            ~{stats?.avg_wait_minutes || 12}m
          </div>
        </Card>
        <Card className="p-3.5 border-l-4 border-l-cyan-600">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Active Desks</span>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-0.5">
            {stats?.active_counters || 0}
          </div>
        </Card>
      </div>

      {/* Filter Toolbar */}
      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {/* Branch selector */}
            <Select
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              options={branches.map((b) => ({ label: b.name, value: b.id }))}
              placeholder="Branch"
            />

            {/* Department selector */}
            <Select
              value={selectedDeptId}
              onChange={(e) => setSelectedDeptId(e.target.value)}
              options={[
                { label: 'All Departments', value: '' },
                ...departments.map((d) => ({ label: d.name, value: d.id })),
              ]}
              placeholder="Department"
            />

            {/* Status selector */}
            <Select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              options={[
                { label: 'All Active Statuses', value: '' },
                { label: 'Waiting', value: QueueTicketStatus.WAITING },
                { label: 'Called', value: QueueTicketStatus.CALLED },
                { label: 'Serving', value: QueueTicketStatus.SERVING },
                { label: 'On Hold', value: QueueTicketStatus.ON_HOLD },
              ]}
              placeholder="Status"
            />

            {/* Priority selector */}
            <Select
              value={selectedPriority}
              onChange={(e) => setSelectedPriority(e.target.value)}
              options={[
                { label: 'All Priorities', value: '' },
                { label: 'Emergency', value: PriorityLevel.EMERGENCY },
                { label: 'Critical', value: PriorityLevel.CRITICAL },
                { label: 'Senior Citizen', value: PriorityLevel.SENIOR_CITIZEN },
                { label: 'Disability', value: PriorityLevel.DISABILITY },
                { label: 'Appointment', value: PriorityLevel.APPOINTMENT },
                { label: 'Regular', value: PriorityLevel.REGULAR },
              ]}
              placeholder="Priority"
            />

            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                placeholder="Search token / notes..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Queue Management Table */}
      <Card>
        <CardHeader className="pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-600" />
              Live Queue Tickets ({totalCount})
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Token</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Service</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Counter</th>
                  <th className="px-4 py-3">Est. Wait</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {tickets.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      No active tickets match the current filter criteria.
                    </td>
                  </tr>
                ) : (
                  tickets.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-900/40">
                      <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                        {t.ticket_number}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">
                        {t.customers?.full_name || 'Walk-In'}
                        <span className="block text-xs text-slate-400 font-normal">
                          {t.customers?.phone}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                        {t.services?.name}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            t.status === 'CALLED'
                              ? 'warning'
                              : t.status === 'SERVING'
                              ? 'primary'
                              : t.status === 'COMPLETED'
                              ? 'success'
                              : 'default'
                          }
                        >
                          {t.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={t.priority_level === PriorityLevel.REGULAR ? 'default' : 'warning'}
                          className="text-[11px]"
                        >
                          {t.priority_level}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                        {t.counters ? `${t.counters.name} (${t.counters.number})` : '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-500 font-medium">
                        ~{t.estimated_wait_minutes || 10}m
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs"
                          onClick={() => {
                            setActiveTicket(t);
                            setNewPriority(t.priority_level);
                            setShowPriorityModal(true);
                          }}
                        >
                          Priority
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs text-red-600 hover:bg-red-50"
                          onClick={() => {
                            setActiveTicket(t);
                            setShowCancelModal(true);
                          }}
                        >
                          Cancel
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* PRIORITY CHANGE MODAL */}
      <Modal
        isOpen={showPriorityModal}
        onClose={() => setShowPriorityModal(false)}
        title={`Change Priority for ${activeTicket?.ticket_number}`}
      >
        <div className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              New Priority Level
            </label>
            <Select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as PriorityLevel)}
              options={[
                { label: 'Regular', value: PriorityLevel.REGULAR },
                { label: 'Senior Citizen', value: PriorityLevel.SENIOR_CITIZEN },
                { label: 'Disability (PWD)', value: PriorityLevel.DISABILITY },
                { label: 'Appointment Priority', value: PriorityLevel.APPOINTMENT },
                { label: 'Critical', value: PriorityLevel.CRITICAL },
                { label: 'Emergency Expedite', value: PriorityLevel.EMERGENCY },
              ]}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Reason / Authorization Note
            </label>
            <textarea
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              rows={2}
              placeholder="e.g. Approved medical concession..."
              value={priorityReason}
              onChange={(e) => setPriorityReason(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setShowPriorityModal(false)}>
              Cancel
            </Button>
            <Button className="bg-blue-600 hover:bg-blue-700 text-white font-semibold" onClick={handleChangePriority}>
              Update Priority
            </Button>
          </div>
        </div>
      </Modal>

      {/* CANCELLATION MODAL */}
      <Modal
        isOpen={showCancelModal}
        onClose={() => setShowCancelModal(false)}
        title={`Cancel Ticket ${activeTicket?.ticket_number}?`}
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Are you sure you want to cancel ticket <strong>{activeTicket?.ticket_number}</strong>?
          </p>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Cancellation Reason
            </label>
            <input
              type="text"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-sm"
              placeholder="e.g. Customer left premises without checking in..."
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setShowCancelModal(false)}>
              Back
            </Button>
            <Button className="bg-red-600 hover:bg-red-700 text-white font-semibold" onClick={handleCancelTicket}>
              Confirm Cancellation
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
