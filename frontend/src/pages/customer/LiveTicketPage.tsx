import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../../lib/api.js';
import { useQueueRealtime } from '../../hooks/useQueueRealtime.js';
import { Button } from '../../components/ui/Button.js';
import { Card, CardContent } from '../../components/ui/Card.js';
import { Badge } from '../../components/ui/Badge.js';
import { Modal } from '../../components/ui/Modal.js';
import {
  Ticket,
  MapPin,
  Bell,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  XCircle,
  RefreshCw,
  Building2,
  Layers,
  Clock,
  Users,
  Wifi,
  WifiOff,
  PauseCircle,
  UserX,
} from 'lucide-react';
import { QueueTicketStatus } from '@smart-queue/shared';

export function LiveTicketPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [ticket, setTicket] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showCancelModal, setShowCancelModal] = useState<boolean>(false);
  const [isCancelling, setIsCancelling] = useState<boolean>(false);

  const fetchTicket = useCallback(async () => {
    if (!id) return;
    try {
      const res = await api.get<any>(`/queue/tickets/${id}`);
      if (res.success && res.data) {
        setTicket(res.data);
        setError(null);
      } else {
        setError(res.error || 'Ticket not found');
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to fetch ticket');
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchTicket();
  }, [fetchTicket]);

  // Subscribe to authorized Realtime updates on this customer's ticket
  const { isConnected } = useQueueRealtime({
    ticketId: id,
    onUpdate: fetchTicket,
  });

  // Fallback polling for automatic recovery if WebSocket drops
  useEffect(() => {
    if (!id) return;
    const interval = setInterval(fetchTicket, 6000);
    return () => clearInterval(interval);
  }, [id, fetchTicket]);

  const handleCancelTicket = async () => {
    if (!id) return;
    setIsCancelling(true);
    setActionError(null);
    try {
      const res = await api.post(`/queue/tickets/${id}/cancel`, {
        reason: 'Cancelled by customer from live tracking page',
      });
      if (res.success) {
        setShowCancelModal(false);
        localStorage.removeItem('sq_active_ticket_id');
        await fetchTicket();
      }
    } catch (err: any) {
      setActionError(err?.message || 'Failed to cancel ticket');
    } finally {
      setIsCancelling(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <RefreshCw className="w-8 h-8 text-primary animate-spin mx-auto" />
          <p className="text-sm font-medium text-muted-foreground">Connecting to Live Queue...</p>
        </div>
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="min-h-screen bg-background py-12 px-4 flex items-center justify-center">
        <Card className="max-w-md w-full text-center p-8">
          <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-foreground mb-2">Unable to Load Ticket</h3>
          <p className="text-sm text-muted-foreground mb-6">{error || 'Unable to locate this queue ticket'}</p>
          <Button onClick={() => navigate('/customer')} className="w-full">
            Return to Portal
          </Button>
        </Card>
      </div>
    );
  }

  const isCalled = ticket.status === QueueTicketStatus.CALLED;
  const isServing = ticket.status === QueueTicketStatus.SERVING;
  const isCompleted = ticket.status === QueueTicketStatus.COMPLETED;
  const isCancelled = ticket.status === QueueTicketStatus.CANCELLED;
  const isNoShow = ticket.status === QueueTicketStatus.NO_SHOW;
  const isOnHold = ticket.status === QueueTicketStatus.ON_HOLD;
  const isWaiting = ticket.status === QueueTicketStatus.WAITING;

  const queuePosition = typeof ticket.queue_position === 'number' ? ticket.queue_position : 0;
  const peopleAhead =
    typeof ticket.people_ahead === 'number'
      ? ticket.people_ahead
      : isWaiting
      ? Math.max(0, queuePosition - 1)
      : 0;
  const hasValidWaitEstimate =
    typeof ticket.estimated_wait_minutes === 'number' && ticket.estimated_wait_minutes > 0;

  return (
    <div className="min-h-screen bg-background py-6 px-4 sm:px-6">
      <div className="max-w-md mx-auto space-y-5">
        {/* Top Bar */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate('/customer')}
            className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            Customer Portal
          </button>
          <div className="flex items-center gap-2">
            <Badge variant={isConnected ? 'success' : 'warning'} className="gap-1 text-[11px]">
              {isConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {isConnected ? 'Live' : 'Reconnecting'}
            </Badge>
            <Button variant="ghost" size="sm" onClick={fetchTicket} aria-label="Refresh ticket">
              <RefreshCw className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {actionError && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{actionError}</span>
          </div>
        )}

        {/* CALL ALERT */}
        {isCalled && (
          <div className="p-4 rounded-lg border border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100 text-center space-y-1.5">
            <div className="flex items-center justify-center gap-2">
              <Bell className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              <h3 className="text-base font-semibold uppercase tracking-wide">It&apos;s Your Turn</h3>
            </div>
            <p className="text-xs sm:text-sm">
              Please proceed to{' '}
              <strong className="underline font-semibold">
                {ticket.counters?.name || 'Assigned Counter'}
                {ticket.counters?.number ? ` (#${ticket.counters.number})` : ''}
              </strong>
            </p>
          </div>
        )}

        {/* MAIN TICKET CARD */}
        <Card className="border-border shadow-sm overflow-hidden rounded-lg">
          <div className="bg-slate-900 dark:bg-slate-950 border-b border-border p-6 text-white text-center">
            <span className="text-[11px] uppercase tracking-widest font-semibold text-blue-300">
              Your Queue Token
            </span>
            <h1 className="text-5xl font-bold font-mono-token tracking-tight my-2">
              {ticket.ticket_number}
            </h1>
            <p className="text-xs sm:text-sm font-medium text-slate-300">
              {ticket.services?.name || 'Service'}
            </p>
          </div>

          <CardContent className="p-5 space-y-5">
            {/* Status Badge */}
            <div className="flex justify-center">
              <Badge
                variant={
                  isCalled || isOnHold
                    ? 'warning'
                    : isServing || isCompleted
                    ? 'success'
                    : isCancelled || isNoShow
                    ? 'danger'
                    : 'default'
                }
                className="text-xs px-4 py-1 uppercase font-bold tracking-wider"
              >
                {ticket.status}
              </Badge>
            </div>

            {/* Waiting Metrics */}
            {isWaiting && (
              <div className={`grid ${hasValidWaitEstimate ? 'grid-cols-3' : 'grid-cols-2'} gap-2.5 text-center`}>
                <div className="p-3 rounded-md bg-primary/5 border border-primary/20">
                  <span className="text-[11px] text-muted-foreground uppercase font-semibold block">
                    Position
                  </span>
                  <div className="text-2xl font-bold text-primary mt-0.5 tabular-nums">
                    #{queuePosition || 1}
                  </div>
                </div>

                <div className="p-3 rounded-md bg-muted/50 border border-border">
                  <span className="text-[11px] text-muted-foreground uppercase font-semibold flex items-center justify-center gap-1">
                    <Users className="w-3 h-3" /> Ahead
                  </span>
                  <div className="text-2xl font-bold text-foreground mt-0.5 tabular-nums">
                    {peopleAhead}
                  </div>
                </div>

                {hasValidWaitEstimate && (
                  <div className="p-3 rounded-md bg-muted/50 border border-border">
                    <span className="text-[11px] text-muted-foreground uppercase font-semibold flex items-center justify-center gap-1">
                      <Clock className="w-3 h-3" /> Est. Wait
                    </span>
                    <div className="text-2xl font-bold text-foreground mt-0.5 tabular-nums">
                      ~{ticket.estimated_wait_minutes}m
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Organization, Branch, Department, Service & Counter Details */}
            <div className="p-4 rounded-md bg-muted/30 border border-border space-y-2.5 text-xs sm:text-sm">
              {ticket.organizations?.name && (
                <div className="flex justify-between items-center gap-3">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 shrink-0" />
                    Organization
                  </span>
                  <span className="font-semibold text-foreground text-right">
                    {ticket.organizations.name}
                  </span>
                </div>
              )}

              {ticket.branches?.name && (
                <div className="flex justify-between items-center gap-3">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 shrink-0" />
                    Branch
                  </span>
                  <span className="font-semibold text-foreground text-right">
                    {ticket.branches.name}
                    {ticket.branches.city ? ` (${ticket.branches.city})` : ''}
                  </span>
                </div>
              )}

              {ticket.departments?.name && (
                <div className="flex justify-between items-center gap-3">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <Layers className="w-4 h-4 shrink-0" />
                    Department
                  </span>
                  <span className="font-medium text-foreground text-right">
                    {ticket.departments.name}
                  </span>
                </div>
              )}

              {ticket.services?.name && (
                <div className="flex justify-between items-center gap-3">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <Ticket className="w-4 h-4 shrink-0" />
                    Service
                  </span>
                  <span className="font-medium text-foreground text-right">
                    {ticket.services.name}
                  </span>
                </div>
              )}

              {ticket.currently_serving && (
                <div className="flex justify-between items-center gap-3 pt-1 border-t border-border">
                  <span className="text-muted-foreground">Now Serving</span>
                  <span className="font-mono font-bold text-primary">
                    {ticket.currently_serving}
                  </span>
                </div>
              )}

              {ticket.counters && (
                <div className="flex justify-between items-center gap-3">
                  <span className="text-muted-foreground">Assigned Counter</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {ticket.counters.name} (#{ticket.counters.number})
                  </span>
                </div>
              )}
            </div>

            {/* Terminal / Hold Status Messages */}
            {isServing && (
              <div className="text-center p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
                Your service is currently in progress at {ticket.counters?.name || 'the counter'}.
              </div>
            )}

            {isOnHold && (
              <div className="text-center p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-medium space-y-1">
                <PauseCircle className="w-7 h-7 mx-auto text-amber-500" />
                <div>Your ticket is temporarily on hold. Staff will resume your turn shortly.</div>
              </div>
            )}

            {isCompleted && (
              <div className="text-center p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-sm font-medium space-y-1.5">
                <CheckCircle2 className="w-7 h-7 mx-auto text-emerald-500" />
                <div>Service completed. Thank you for your visit!</div>
              </div>
            )}

            {isCancelled && (
              <div className="text-center p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm font-medium space-y-1.5">
                <XCircle className="w-7 h-7 mx-auto" />
                <div>This ticket has been cancelled.</div>
              </div>
            )}

            {isNoShow && (
              <div className="text-center p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs font-medium space-y-1.5">
                <UserX className="w-7 h-7 mx-auto" />
                <div>Marked as No-Show. Please speak with the reception desk or request a new token.</div>
              </div>
            )}

            {/* Self-service Cancel Action */}
            {isWaiting && (
              <Button
                variant="outline"
                className="w-full text-destructive border-destructive/30 hover:bg-destructive/10"
                onClick={() => setShowCancelModal(true)}
              >
                Cancel Ticket
              </Button>
            )}
          </CardContent>
        </Card>
      </div>

      {/* CANCEL CONFIRMATION MODAL */}
      <Modal
        isOpen={showCancelModal}
        onClose={() => setShowCancelModal(false)}
        title="Cancel Queue Ticket?"
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Are you sure you want to cancel ticket <strong>{ticket.ticket_number}</strong>? You will lose your current position in queue.
          </p>
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setShowCancelModal(false)}>
              Keep My Ticket
            </Button>
            <Button
              variant="danger"
              isLoading={isCancelling}
              onClick={handleCancelTicket}
            >
              Yes, Cancel Ticket
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
