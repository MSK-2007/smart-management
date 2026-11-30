import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.js';
import { api } from '../../lib/api.js';
import { Button } from '../../components/ui/Button.js';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card.js';
import { Badge } from '../../components/ui/Badge.js';
import {
  Ticket,
  Calendar,
  Clock,
  ArrowRight,
  Building2,
  CheckCircle2,
  AlertCircle,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import { QueueTicket, Appointment, QueueTicketStatus } from '@smart-queue/shared';

export function CustomerDashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [activeTicket, setActiveTicket] = useState<any | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const fetchCustomerData = async () => {
    setIsLoading(true);
    try {
      // 1. Fetch customer's appointments
      const apptRes = await api.get<Appointment[]>('/appointments/my');
      if (apptRes.success && apptRes.data) {
        setAppointments(apptRes.data);
      }

      // Check if there is a recently stored active ticket in localStorage
      const savedTicketId = localStorage.getItem('sq_active_ticket_id');
      if (savedTicketId) {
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
      }
    } catch (error) {
      console.error('Error fetching customer data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCustomerData();
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      {/* Top Navigation */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white font-bold shadow-md shadow-blue-500/20">
              SQ
            </div>
            <div>
              <span className="font-bold text-slate-900 dark:text-white text-lg">Smart Queue 2.0</span>
              <span className="text-xs text-blue-600 font-medium ml-2 px-2 py-0.5 bg-blue-50 dark:bg-blue-950/60 rounded-full">
                Customer Portal
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-slate-600 dark:text-slate-400">
              Welcome, <span className="font-medium text-slate-900 dark:text-white">{user?.profile?.first_name || user?.email || 'Guest'}</span>
            </span>
            <Button variant="outline" size="sm" onClick={() => navigate('/admin')}>
              Staff / Admin
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Hero Quick Actions */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Card 1: Join Walk-in Queue */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white p-8 shadow-xl shadow-blue-600/10 flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center mb-4">
                <Ticket className="w-6 h-6 text-white" />
              </div>
              <h2 className="text-2xl font-bold mb-2">Join Walk-in Queue</h2>
              <p className="text-blue-100 text-sm leading-relaxed mb-6">
                Visiting a branch now? Generate a live digital queue token instantly and track your spot on your phone.
              </p>
            </div>
            <Link to="/customer/walk-in">
              <Button className="w-full bg-white text-blue-700 hover:bg-blue-50 font-semibold shadow-md">
                Get Queue Token Now
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </Link>
          </div>

          {/* Card 2: Book Appointment */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-700 to-purple-800 text-white p-8 shadow-xl shadow-purple-600/10 flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center mb-4">
                <Calendar className="w-6 h-6 text-white" />
              </div>
              <h2 className="text-2xl font-bold mb-2">Book an Appointment</h2>
              <p className="text-indigo-100 text-sm leading-relaxed mb-6">
                Plan ahead and avoid the rush. Schedule a guaranteed appointment slot with high priority service.
              </p>
            </div>
            <Link to="/customer/book-appointment">
              <Button className="w-full bg-white text-indigo-800 hover:bg-indigo-50 font-semibold shadow-md">
                Schedule Appointment
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </Link>
          </div>
        </div>

        {/* Active Ticket Banner (If any) */}
        {activeTicket && (
          <Card className="border-2 border-blue-500 bg-blue-50/50 dark:bg-blue-950/20 shadow-lg">
            <CardContent className="p-6">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-blue-600 text-white flex flex-col items-center justify-center font-bold text-xl shadow-md shadow-blue-500/20">
                    <span className="text-xs uppercase tracking-wider font-medium text-blue-200">Token</span>
                    {activeTicket.ticket_number}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-bold text-slate-900 dark:text-white text-lg">
                        {activeTicket.services?.name || 'Active Ticket'}
                      </h3>
                      <Badge variant={activeTicket.status === 'CALLED' ? 'warning' : 'primary'}>
                        {activeTicket.status}
                      </Badge>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-400 flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-blue-500" />
                      {activeTicket.branches?.name} • Position: <strong>#{activeTicket.queue_position || 1}</strong> (~{activeTicket.estimated_wait_minutes || 10} mins wait)
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <Button
                    onClick={() => navigate(`/customer/ticket/${activeTicket.id}`)}
                    className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white font-medium"
                  >
                    Open Live Screen
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* My Scheduled Appointments */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="w-5 h-5 text-blue-600" />
              My Upcoming Appointments
            </h3>
            <Button variant="ghost" size="sm" onClick={fetchCustomerData}>
              <RefreshCw className="w-4 h-4 mr-1" />
              Refresh
            </Button>
          </div>

          {isLoading ? (
            <div className="text-center py-12 text-slate-500">Loading your appointments...</div>
          ) : appointments.length === 0 ? (
            <Card className="text-center py-12 bg-white dark:bg-slate-900 border-dashed border-2">
              <CardContent className="space-y-3">
                <Calendar className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto" />
                <h4 className="text-base font-semibold text-slate-700 dark:text-slate-300">
                  No upcoming appointments
                </h4>
                <p className="text-sm text-slate-500 max-w-sm mx-auto">
                  You don't have any appointments booked right now. Book one above to get prioritized service.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {appointments.map((appt) => (
                <Card key={appt.id} className="hover:shadow-md transition-shadow">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <Badge variant={appt.status === 'CONFIRMED' ? 'success' : 'default'}>
                        {appt.status}
                      </Badge>
                      <span className="text-xs font-semibold text-blue-600 bg-blue-50 dark:bg-blue-950/60 px-2.5 py-1 rounded-full">
                        {appt.start_time.substring(0, 5)} - {appt.end_time.substring(0, 5)}
                      </span>
                    </div>
                    <CardTitle className="text-base font-bold mt-2">
                      {appt.service?.name || 'Appointment'}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-slate-400" />
                      <span>{appt.branch?.name || 'Branch'}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-slate-400" />
                      <span>{appt.appointment_date}</span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
