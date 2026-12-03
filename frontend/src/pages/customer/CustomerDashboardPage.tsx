import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.js';
import { api } from '../../lib/api.js';
import { CustomerNavbar } from '../../components/layout/CustomerNavbar.js';
import { Button } from '../../components/ui/Button.js';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.js';
import { Badge } from '../../components/ui/Badge.js';
import {
  Ticket,
  Calendar,
  Clock,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  XCircle,
} from 'lucide-react';
import { Appointment, QueueTicketStatus, AppointmentStatus } from '@smart-queue/shared';

export function CustomerDashboardPage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [activeTicket, setActiveTicket] = useState<any | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchCustomerData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      if (isAuthenticated) {
        const apptRes = await api.get<Appointment[]>('/appointments/my');
        if (apptRes.success && apptRes.data) {
          setAppointments(apptRes.data);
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
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load your queue summary');
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    fetchCustomerData();
  }, [fetchCustomerData]);

  const handleCancelAppointment = async (appointmentId: string) => {
    try {
      await api.post(`/appointments/${appointmentId}/cancel`, { reason: 'Cancelled by customer' });
      fetchCustomerData();
    } catch (err: any) {
      setError(err?.message || 'Unable to cancel appointment');
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <CustomerNavbar />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Queue & Appointment Portal
            </h1>
            <p className="text-sm text-muted-foreground">
              Join a live service queue, schedule an appointment, or monitor your active token.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={fetchCustomerData} disabled={isLoading}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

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
                  <div className="text-2xl font-bold tabular-nums text-foreground">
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
              <div className="rounded-md border border-dashed border-border py-10 text-center">
                <p className="text-sm font-medium text-foreground">No appointments found</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {isAuthenticated
                    ? 'You have no scheduled appointments yet.'
                    : 'Sign in to view saved appointments, or book a walk-in token above.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                      <th className="pb-2.5 pr-4">Booking Code</th>
                      <th className="pb-2.5 pr-4">Date & Time</th>
                      <th className="pb-2.5 pr-4">Status</th>
                      <th className="pb-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {appointments.map((appt) => (
                      <tr key={appt.id} className="text-xs">
                        <td className="py-3 pr-4 font-mono font-medium text-foreground">
                          #{appt.id.slice(0, 8).toUpperCase()}
                        </td>
                        <td className="py-3 pr-4 tabular-nums text-muted-foreground">
                          {appt.appointment_date} · {appt.start_time}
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
                        <td className="py-3 text-right">
                          {appt.status === AppointmentStatus.CONFIRMED && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleCancelAppointment(appt.id)}
                              className="text-destructive hover:text-destructive"
                            >
                              <XCircle className="mr-1 h-3.5 w-3.5" />
                              Cancel
                            </Button>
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
    </div>
  );
}
