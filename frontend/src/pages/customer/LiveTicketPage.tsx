import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../../lib/api.js';
import { supabase } from '../../lib/supabase.js';
import { Button } from '../../components/ui/Button.js';
import { Card, CardContent } from '../../components/ui/Card.js';
import { Badge } from '../../components/ui/Badge.js';
import { Modal } from '../../components/ui/Modal.js';
import {
  Ticket,
  MapPin,
  Clock,
  Bell,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  XCircle,
  RefreshCw,
  Building2,
} from 'lucide-react';
import { QueueTicketStatus } from '@smart-queue/shared';

export function LiveTicketPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [ticket, setTicket] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [showCancelModal, setShowCancelModal] = useState<boolean>(false);
  const [isCancelling, setIsCancelling] = useState<boolean>(false);

  const fetchTicket = async () => {
    if (!id) return;
    try {
      const res = await api.get<any>(`/queue/tickets/${id}`);
      if (res.success && res.data) {
        setTicket(res.data);
      } else {
        setError(res.error || 'Ticket not found');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to fetch ticket');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTicket();

    // Set up Realtime subscription for this specific ticket
    const channel = supabase
      .channel(`ticket_${id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'queue_tickets',
          filter: `id=eq.${id}`,
        },
        () => {
          fetchTicket();
        }
      )
      .subscribe();

    // Fallback polling interval (every 6 seconds)
    const interval = setInterval(fetchTicket, 6000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, [id]);

  const handleCancelTicket = async () => {
    if (!id) return;
    setIsCancelling(true);
    try {
      const res = await api.post(`/queue/tickets/${id}/cancel`, {
        reason: 'Cancelled by customer from mobile live screen',
      });
      if (res.success) {
        setShowCancelModal(false);
        localStorage.removeItem('sq_active_ticket_id');
        fetchTicket();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to cancel ticket');
    } finally {
      setIsCancelling(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="text-center space-y-3">
          <RefreshCw className="w-8 h-8 text-blue-600 animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-500">Connecting to Live Queue...</p>
        </div>
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-12 px-4 flex items-center justify-center">
        <Card className="max-w-md w-full text-center p-8">
          <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Ticket Not Found</h3>
          <p className="text-sm text-slate-500 mb-6">{error || 'Unable to locate this queue ticket'}</p>
          <Button onClick={() => navigate('/customer')} className="w-full bg-blue-600">
            Return to Dashboard
          </Button>
        </Card>
      </div>
    );
  }

  const isCalled = ticket.status === QueueTicketStatus.CALLED;
  const isServing = ticket.status === QueueTicketStatus.SERVING;
  const isCompleted = ticket.status === QueueTicketStatus.COMPLETED;
  const isCancelled = ticket.status === QueueTicketStatus.CANCELLED;
  const isWaiting = ticket.status === QueueTicketStatus.WAITING;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md mx-auto space-y-6">
        {/* Navigation */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate('/customer')}
            className="flex items-center text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            Customer Portal
          </button>
          <Button variant="ghost" size="sm" onClick={fetchTicket}>
            <RefreshCw className="w-4 h-4" />
          </Button>
        </div>

        {/* CALL ALERT (When customer is actively called) */}
        {isCalled && (
          <div className="p-5 rounded-2xl bg-amber-500 text-white shadow-xl shadow-amber-500/20 animate-pulse text-center space-y-2">
            <div className="flex items-center justify-center gap-2">
              <Bell className="w-6 h-6 animate-bounce" />
              <h3 className="text-xl font-extrabold uppercase tracking-wide">It's Your Turn!</h3>
            </div>
            <p className="text-sm font-medium text-amber-100">
              Please proceed immediately to{' '}
              <strong className="underline text-white font-bold text-base">
                {ticket.counters?.name || 'Assigned Counter'}
              </strong>
            </p>
          </div>
        )}

        {/* MAIN TICKET CARD */}
        <Card className="border-2 shadow-2xl overflow-hidden rounded-3xl">
          {/* Top Header */}
          <div className="bg-gradient-to-r from-blue-600 to-indigo-700 p-6 text-white text-center">
            <span className="text-xs uppercase tracking-widest font-semibold text-blue-200">
              Your Queue Token
            </span>
            <h1 className="text-5xl font-black tracking-tight my-2">{ticket.ticket_number}</h1>
            <p className="text-sm text-blue-100 font-medium">
              {ticket.services?.name || 'General Service'}
            </p>
          </div>

          <CardContent className="p-6 space-y-6">
            {/* Status Pill */}
            <div className="flex justify-center">
              <Badge
                variant={
                  isCalled ? 'warning' : isServing ? 'primary' : isCompleted ? 'success' : isCancelled ? 'danger' : 'default'
                }
                className="text-sm px-4 py-1.5 uppercase font-bold tracking-wider"
              >
                {ticket.status}
              </Badge>
            </div>

            {/* Waiting Metrics Grid */}
            {isWaiting && (
              <div className="grid grid-cols-2 gap-4 text-center">
                <div className="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900">
                  <span className="text-xs text-slate-500 uppercase font-semibold">Your Position</span>
                  <div className="text-3xl font-black text-blue-600 dark:text-blue-400 mt-1">
                    #{ticket.queue_position || 1}
                  </div>
                  <span className="text-xs text-slate-400">in waiting line</span>
                </div>

                <div className="p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900">
                  <span className="text-xs text-slate-500 uppercase font-semibold">Est. Wait</span>
                  <div className="text-3xl font-black text-indigo-600 dark:text-indigo-400 mt-1">
                    ~{ticket.estimated_wait_minutes || 10}m
                  </div>
                  <span className="text-xs text-slate-400">approximate</span>
                </div>
              </div>
            )}

            {/* Currently Serving Counter Info */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 text-sm">
              <div className="flex justify-between items-center">
                <span className="text-slate-500 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-slate-400" />
                  Branch
                </span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {ticket.branches?.name || 'Central Branch'}
                </span>
              </div>

              {ticket.currently_serving && (
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <Ticket className="w-4 h-4 text-blue-500" />
                    Now Serving
                  </span>
                  <span className="font-bold text-blue-600 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded">
                    {ticket.currently_serving}
                  </span>
                </div>
              )}

              {ticket.counters && (
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-emerald-500" />
                    Assigned Counter
                  </span>
                  <span className="font-bold text-emerald-600">
                    {ticket.counters.name} ({ticket.counters.number})
                  </span>
                </div>
              )}
            </div>

            {/* Completed Note */}
            {isCompleted && (
              <div className="text-center p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-sm font-medium">
                <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-emerald-500" />
                Service completed. Thank you for your visit!
              </div>
            )}

            {/* Cancelled Note */}
            {isCancelled && (
              <div className="text-center p-4 rounded-2xl bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-sm font-medium">
                <XCircle className="w-8 h-8 mx-auto mb-2 text-red-500" />
                This ticket has been cancelled.
              </div>
            )}

            {/* Actions */}
            {isWaiting && (
              <Button
                variant="outline"
                className="w-full text-red-600 border-red-200 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950/40"
                onClick={() => setShowCancelModal(true)}
              >
                Cancel Ticket
              </Button>
            )}
          </CardContent>
        </Card>

        {/* Live sync pulse status */}
        <div className="flex items-center justify-center gap-2 text-xs text-slate-400">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
          <span>Live Realtime Synchronization Active</span>
        </div>
      </div>

      {/* CANCEL CONFIRMATION MODAL */}
      <Modal
        isOpen={showCancelModal}
        onClose={() => setShowCancelModal(false)}
        title="Cancel Queue Ticket?"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Are you sure you want to cancel ticket <strong>{ticket.ticket_number}</strong>? You will lose your current position in queue.
          </p>
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setShowCancelModal(false)}>
              Keep My Ticket
            </Button>
            <Button
              className="bg-red-600 hover:bg-red-700 text-white font-semibold"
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
