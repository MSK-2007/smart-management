import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.js';
import { api } from '../../lib/api.js';
import { supabase } from '../../lib/supabase.js';
import { CustomerNavbar } from '../../components/layout/CustomerNavbar.js';
import { Button } from '../../components/ui/Button.js';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.js';
import { Badge } from '../../components/ui/Badge.js';
import { Modal } from '../../components/ui/Modal.js';
import { Input } from '../../components/ui/Input.js';
import { PageHeader } from '../../components/ui/PageHeader.js';
import { Alert } from '../../components/ui/Alert.js';
import { EmptyState } from '../../components/ui/EmptyState.js';
import {
  Ticket,
  Calendar,
  Clock,
  ArrowRight,
  RefreshCw,
  XCircle,
  CalendarClock,
  Eye,
} from 'lucide-react';
import { Appointment, QueueTicketStatus, AppointmentStatus } from '@smart-queue/shared';

export function CustomerDashboardPage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [activeTicket, setActiveTicket] = useState<any | null>(null);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [detailAppt, setDetailAppt] = useState<any | null>(null);
  const [rescheduleAppt, setRescheduleAppt] = useState<any | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>('');
  const [rescheduleSlots, setRescheduleSlots] = useState<{ startTime: string; endTime: string; isAvailable: boolean }[]>([]);
  const [rescheduleTime, setRescheduleTime] = useState<string>('');
  const [isLoadingSlots, setIsLoadingSlots] = useState<boolean>(false);
  const [isSavingReschedule, setIsSavingReschedule] = useState<boolean>(false);

  const fetchCustomerData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      if (isAuthenticated) {
        const [apptRes, myTicketsRes] = await Promise.all([
          api.get<Appointment[]>('/appointments/my'),
          api.get<any[]>('/queue/my-tickets'),
        ]);
        if (apptRes.success && apptRes.data) {
          setAppointments(apptRes.data);
        }
        if (myTicketsRes.success && Array.isArray(myTicketsRes.data)) {
          const liveTicket = myTicketsRes.data.find(
            (t) =>
              t.status === QueueTicketStatus.WAITING ||
              t.status === QueueTicketStatus.CALLED ||
              t.status === QueueTicketStatus.SERVING
          );
          if (liveTicket) {
            localStorage.setItem('sq_active_ticket_id', liveTicket.id);
            setActiveTicket(liveTicket);
            return;
          }
        }
      } else {
        setAppointments([]);
      }

      const savedTicketId = localStorage.getItem('sq_active_ticket_id');
      if (savedTicketId) {
        try {
          const ticketRes = await api.get<any>(`/queue/tickets/${savedTicketId}`);
          if (ticketRes.success && ticketRes.data) {
            if (
              ticketRes.data.status === QueueTicketStatus.WAITING ||
              ticketRes.data.status === QueueTicketStatus.CALLED ||
              ticketRes.data.status === QueueTicketStatus.SERVING
            ) {
              setActiveTicket(ticketRes.data);
            } else {
              localStorage.removeItem('sq_active_ticket_id');
              setActiveTicket(null);
            }
          }
        } catch {
          localStorage.removeItem('sq_active_ticket_id');
          setActiveTicket(null);
        }
      } else {
        setActiveTicket(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load your queue summary');
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    fetchCustomerData();

    const onAppointmentUpdated = () => fetchCustomerData();
    const onFocus = () => fetchCustomerData();
    window.addEventListener('sq:appointment-updated', onAppointmentUpdated);
    window.addEventListener('focus', onFocus);

    if (!isAuthenticated) {
      return () => {
        window.removeEventListener('sq:appointment-updated', onAppointmentUpdated);
        window.removeEventListener('focus', onFocus);
      };
    }

    const channel = supabase
      .channel('customer_appointments_live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'appointments' },
        () => {
          fetchCustomerData();
        }
      )
      .subscribe();

    return () => {
      window.removeEventListener('sq:appointment-updated', onAppointmentUpdated);
      window.removeEventListener('focus', onFocus);
      supabase.removeChannel(channel);
    };
  }, [fetchCustomerData, isAuthenticated]);

  const handleCancelAppointment = async (appointmentId: string) => {
    try {
      await api.post(`/appointments/${appointmentId}/cancel`, { reason: 'Cancelled by customer' });
      fetchCustomerData();
    } catch (err: any) {
      setError(err?.message || 'Unable to cancel appointment');
    }
  };

  const openRescheduleModal = async (appt: any) => {
    setRescheduleAppt(appt);
    setRescheduleDate(appt.appointment_date);
    setRescheduleTime('');
    setRescheduleSlots([]);
    setIsLoadingSlots(true);
    try {
      const res = await api.get<{ slots?: { startTime: string; endTime: string; isAvailable: boolean }[] }>(
        `/appointments/slots?branchId=${appt.branch_id}&serviceId=${appt.service_id}&date=${appt.appointment_date}`
      );
      if (res.success && res.data?.slots) {
        setRescheduleSlots(res.data.slots);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load slots for rescheduling');
    } finally {
      setIsLoadingSlots(false);
    }
  };

  const handleRescheduleDateChange = async (newDate: string) => {
    setRescheduleDate(newDate);
    setRescheduleTime('');
    if (!rescheduleAppt || !newDate) return;
    setIsLoadingSlots(true);
    try {
      const res = await api.get<{ slots?: { startTime: string; endTime: string; isAvailable: boolean }[] }>(
        `/appointments/slots?branchId=${rescheduleAppt.branch_id}&serviceId=${rescheduleAppt.service_id}&date=${newDate}`
      );
      setRescheduleSlots(res.success && res.data?.slots ? res.data.slots : []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load slots');
    } finally {
      setIsLoadingSlots(false);
    }
  };

  const handleConfirmReschedule = async () => {
    if (!rescheduleAppt || !rescheduleDate || !rescheduleTime) return;
    setIsSavingReschedule(true);
    setError(null);
    try {
      await api.patch(`/appointments/${rescheduleAppt.id}/reschedule`, {
        appointmentDate: rescheduleDate,
        startTime: rescheduleTime,
        reason: 'Rescheduled by customer',
      });
      setRescheduleAppt(null);
      await fetchCustomerData();
    } catch (err: any) {
      setError(err?.message || 'Unable to reschedule appointment');
    } finally {
      setIsSavingReschedule(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <CustomerNavbar />

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 space-y-6">
        <PageHeader
          eyebrow="Patient & Visitor Portal"
          title="Queue & Appointment Portal"
          description="Join a live service queue, schedule an appointment, or monitor your active token."
          actions={
            <Button variant="outline" size="sm" onClick={fetchCustomerData} disabled={isLoading}>
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          }
        />

        {error && <Alert variant="error" message={error} onDismiss={() => setError(null)} />}

        {/* Primary Action Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="border-border hover:border-primary/40 transition-colors">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <Ticket className="h-4 w-4" />
                </div>
                <Badge variant="outline" className="text-[11px]">Walk-In</Badge>
              </div>
              <CardTitle className="text-base font-semibold pt-2">Join Walk-In Queue</CardTitle>
              <CardDescription className="text-xs">
                Select a hospital or service branch to receive a live digital queue token immediately.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link to="/customer/walk-in">
                <Button className="w-full sm:w-auto" size="sm">
                  Get Queue Token
                  <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card className="border-border hover:border-primary/40 transition-colors">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <Calendar className="h-4 w-4" />
                </div>
                <Badge variant="outline" className="text-[11px]">Scheduled</Badge>
              </div>
              <CardTitle className="text-base font-semibold pt-2">Book an Appointment</CardTitle>
              <CardDescription className="text-xs">
                Reserve a dedicated time slot in advance and check in upon arrival.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link to="/customer/book-appointment">
                <Button variant="outline" className="w-full sm:w-auto" size="sm">
                  Schedule Visit
                  <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>

        {/* Active Ticket Summary */}
        {activeTicket && (
          <Card className="border-primary/40 bg-card">
            <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="rounded-md border border-primary/20 bg-primary/10 px-4 py-2.5 text-center">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-primary">
                    Token
                  </div>
                  <div className="text-2xl font-bold font-mono-token text-foreground">
                    {activeTicket.ticket_number}
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        activeTicket.status === QueueTicketStatus.SERVING
                          ? 'success'
                          : activeTicket.status === QueueTicketStatus.CALLED
                          ? 'warning'
                          : 'default'
                      }
                    >
                      {activeTicket.status}
                    </Badge>
                    <span className="text-sm font-medium text-foreground">
                      {activeTicket.branches?.name || 'Service Branch'}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="h-3.5 w-3.5" />
                      Est. Wait: {activeTicket.estimated_wait_minutes ?? 0} min
                    </span>
                    {activeTicket.queue_position > 0 && (
                      <span className="tabular-nums">
                        Position: #{activeTicket.queue_position}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <Button size="sm" onClick={() => navigate(`/customer/ticket/${activeTicket.id}`)}>
                Track Live Status
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Appointments Table */}
        <Card className="border-border">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-semibold">Your Appointments</CardTitle>
              <CardDescription className="text-xs">
                {isAuthenticated
                  ? 'Upcoming and recent scheduled visits linked to your account'
                  : 'Sign in to view your appointment history across visits'}
              </CardDescription>
            </div>
            {!isAuthenticated && (
              <Link to="/login">
                <Button variant="outline" size="sm">Sign In</Button>
              </Link>
            )}
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="py-8 text-center text-xs text-muted-foreground">
                Loading appointments...
              </div>
            ) : appointments.length === 0 ? (
              <EmptyState
                icon={<Calendar className="h-5 w-5" />}
                title="No appointments found"
                description={
                  isAuthenticated
                    ? 'You have no scheduled appointments yet.'
                    : 'Sign in to view saved appointments, or book a walk-in token above.'
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                      <th className="pb-2.5 pr-4">Booking Code</th>
                      <th className="pb-2.5 pr-4">Location & Service</th>
                      <th className="pb-2.5 pr-4">Date & Time</th>
                      <th className="pb-2.5 pr-4">Status</th>
                      <th className="pb-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {appointments.map((appt) => (
                      <tr key={appt.id} className="text-xs">
                        <td className="py-3 pr-4 font-mono font-medium text-foreground">
                          #{appt.id.slice(0, 8).toUpperCase()}
                        </td>
                        <td className="py-3 pr-4">
                          <div className="font-medium text-foreground">{appt.services?.name || 'Service'}</div>
                          <div className="text-muted-foreground">{appt.branches?.name || 'Branch'}</div>
                        </td>
                        <td className="py-3 pr-4 tabular-nums text-muted-foreground">
                          {appt.appointment_date} · {String(appt.start_time).slice(0, 5)}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge
                            variant={
                              appt.status === AppointmentStatus.CONFIRMED
                                ? 'default'
                                : appt.status === AppointmentStatus.CHECKED_IN
                                ? 'success'
                                : 'outline'
                            }
                          >
                            {appt.status}
                          </Badge>
                        </td>
                        <td className="py-3 text-right space-x-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDetailAppt(appt)}
                            title="View details"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          {appt.status === AppointmentStatus.CONFIRMED && (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openRescheduleModal(appt)}
                              >
                                <CalendarClock className="mr-1 h-3.5 w-3.5" />
                                Reschedule
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleCancelAppointment(appt.id)}
                                className="text-destructive hover:text-destructive"
                              >
                                <XCircle className="mr-1 h-3.5 w-3.5" />
                                Cancel
                              </Button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </main>

      {/* Appointment Details Modal */}
      <Modal
        isOpen={Boolean(detailAppt)}
        onClose={() => setDetailAppt(null)}
        title={`Appointment #${detailAppt?.id?.slice(0, 8).toUpperCase() || ''}`}
      >
        {detailAppt && (
          <div className="space-y-3 text-xs">
            <div className="flex justify-between"><span className="text-muted-foreground">Status</span><Badge>{detailAppt.status}</Badge></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Organization</span><span className="font-medium">{detailAppt.organizations?.name || 'Organization'}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Branch</span><span className="font-medium">{detailAppt.branches?.name}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Department</span><span className="font-medium">{detailAppt.departments?.name || 'General'}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Service</span><span className="font-medium">{detailAppt.services?.name}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Date & Time</span><span className="font-medium tabular-nums">{detailAppt.appointment_date} · {String(detailAppt.start_time).slice(0, 5)}</span></div>
            {detailAppt.notes && (
              <div className="rounded bg-muted/40 p-2.5 text-muted-foreground">{detailAppt.notes}</div>
            )}
          </div>
        )}
      </Modal>

      {/* Reschedule Modal */}
      <Modal
        isOpen={Boolean(rescheduleAppt)}
        onClose={() => setRescheduleAppt(null)}
        title="Reschedule Appointment"
      >
        <div className="space-y-4">
          <Input
            label="New Date"
            type="date"
            min={new Date().toISOString().split('T')[0]}
            value={rescheduleDate}
            onChange={(e) => handleRescheduleDateChange(e.target.value)}
          />
          {isLoadingSlots ? (
            <div className="text-xs text-muted-foreground">Loading available slots...</div>
          ) : rescheduleSlots.filter((s) => s.isAvailable).length === 0 ? (
            <div className="text-xs text-muted-foreground">No available slots for this date.</div>
          ) : (
            <div className="grid grid-cols-3 gap-2 max-h-48 overflow-y-auto">
              {rescheduleSlots.map((slot) => (
                <button
                  key={slot.startTime}
                  type="button"
                  disabled={!slot.isAvailable}
                  onClick={() => setRescheduleTime(slot.startTime)}
                  className={`rounded border px-2.5 py-2 text-xs font-medium tabular-nums ${
                    !slot.isAvailable
                      ? 'opacity-40 cursor-not-allowed bg-muted'
                      : rescheduleTime === slot.startTime
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border hover:bg-muted/60'
                  }`}
                >
                  {slot.startTime}
                </button>
              ))}
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setRescheduleAppt(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={!rescheduleTime}
              isLoading={isSavingReschedule}
              onClick={handleConfirmReschedule}
            >
              Save New Time
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
