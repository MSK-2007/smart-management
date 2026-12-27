import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Building2,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Ticket,
  Users,
  Sun,
  Moon,
} from 'lucide-react';
import { Button } from '../components/ui/Button.js';
import { Badge } from '../components/ui/Badge.js';
import { Alert } from '../components/ui/Alert.js';
import { EmptyState } from '../components/ui/EmptyState.js';
import { useTheme } from '../context/ThemeContext.js';
import { useAuth } from '../context/AuthContext.js';
import { api } from '../lib/api.js';
import { supabase } from '../lib/supabase.js';
import { AppointmentStatus, UserRole } from '@smart-queue/shared';

interface HomeAppointment {
  id: string;
  appointment_date: string;
  start_time: string;
  status: string;
  services?: { name?: string } | null;
  branches?: { name?: string } | null;
}

export function LandingPage() {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { user, isAuthenticated, logout } = useAuth();
  const [appointments, setAppointments] = useState<HomeAppointment[]>([]);
  const [isLoadingAppts, setIsLoadingAppts] = useState(false);
  const [apptError, setApptError] = useState<string | null>(null);

  const isCustomer = isAuthenticated && user?.role === UserRole.CUSTOMER;
  const bookAppointmentHref = isAuthenticated
    ? '/customer/book-appointment'
    : '/login?role=customer&redirect=%2Fcustomer%2Fbook-appointment';

  const handleLogout = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  const loadUpcomingAppointments = useCallback(async () => {
    if (!isCustomer) {
      setAppointments([]);
      return;
    }
    setIsLoadingAppts(true);
    setApptError(null);
    try {
      const res = await api.get<HomeAppointment[]>('/appointments/my');
      if (res.success && Array.isArray(res.data)) {
        const upcoming = res.data.filter(
          (a) =>
            a.status === AppointmentStatus.CONFIRMED ||
            a.status === AppointmentStatus.CHECKED_IN
        );
        setAppointments(upcoming);
      }
    } catch (err: any) {
      setApptError(err?.message || 'Unable to load your upcoming appointments.');
    } finally {
      setIsLoadingAppts(false);
    }
  }, [isCustomer]);

  useEffect(() => {
    loadUpcomingAppointments();

    if (!isCustomer) return;

    const onUpdate = () => loadUpcomingAppointments();
    window.addEventListener('sq:appointment-updated', onUpdate);
    window.addEventListener('focus', onUpdate);

    const channel = supabase
      .channel('home_appointments_live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'appointments' },
        () => {
          loadUpcomingAppointments();
        }
      )
      .subscribe();

    return () => {
      window.removeEventListener('sq:appointment-updated', onUpdate);
      window.removeEventListener('focus', onUpdate);
      supabase.removeChannel(channel);
    };
  }, [isCustomer, loadUpcomingAppointments]);

  const portalHref = !isAuthenticated
    ? '/customer'
    : user?.role === UserRole.CUSTOMER
      ? '/customer'
      : user?.role === UserRole.STAFF
        ? '/admin/staff-queue'
        : '/admin/dashboard';

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Activity className="h-4 w-4" />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-sm font-semibold tracking-tight text-foreground">Smart Queue</span>
              <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground border border-border">
                2.0
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-muted-foreground">
            <Link to="/customer" className="hover:text-foreground transition-colors">
              Customer Portal
            </Link>
            <Link to="/customer/walk-in" className="hover:text-foreground transition-colors">
              Walk-In Ticket
            </Link>
            <Link to={bookAppointmentHref} className="hover:text-foreground transition-colors">
              Book Appointment
            </Link>
            <Link to="/register?mode=organization" className="hover:text-foreground transition-colors">
              For Organizations
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card text-muted-foreground hover:text-foreground transition-colors"
            >
              {theme === 'light' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            </button>

            {isAuthenticated ? (
              <>
                <Link to={portalHref}>
                  <Button size="sm">
                    Open Workspace
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
                <Button variant="outline" size="sm" onClick={handleLogout}>
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Logout</span>
                </Button>
              </>
            ) : (
              <>
                <Link to="/login?role=customer&redirect=%2Fcustomer">
                  <Button variant="outline" size="sm">
                    Customer Login
                  </Button>
                </Link>
                <Link to="/login" className="hidden sm:inline-flex">
                  <Button variant="ghost" size="sm">
                    Staff Login
                  </Button>
                </Link>
                <Link to="/register" className="hidden sm:inline-flex">
                  <Button size="sm">Register</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Hero */}
      <main className="flex-1">
        <section className="border-b border-border bg-card">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-7 space-y-6">
                <div className="inline-flex items-center gap-2 rounded-md border border-border bg-muted/60 px-2.5 py-1 text-xs font-medium text-foreground">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                  Enterprise Healthcare &amp; Service Queue Platform
                </div>

                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-foreground leading-[1.12]">
                  Structured patient &amp; visitor flow across every branch and counter.
                </h1>

                <p className="max-w-2xl text-sm sm:text-base text-muted-foreground leading-relaxed">
                  Smart Queue 2.0 unifies walk-in token issuance, scheduled appointments, staff counter dispatch,
                  real-time customer tracking, wait-time analytics, and multi-channel notifications in a single
                  multi-tenant platform.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link to="/customer">
                    <Button size="lg">
                      Customer Queue Portal
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                  <Link to="/register?mode=organization">
                    <Button variant="outline" size="lg">
                      <Building2 className="h-4 w-4" />
                      Register Organization
                    </Button>
                  </Link>
                  <Link to="/login">
                    <Button variant="ghost" size="lg">
                      Staff &amp; Admin Sign In
                    </Button>
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-border">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>Atomic server-side ticketing</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>Real-time status sync</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>Role &amp; branch scoped access</span>
                  </div>
                </div>
              </div>

              {/* Right Operational Architecture Matrix */}
              <div className="lg:col-span-5">
                <div className="rounded-lg border border-border bg-background p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-border pb-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                        Platform Modules
                      </p>
                      <h2 className="text-sm font-semibold text-foreground">
                        End-to-end queue lifecycle
                      </h2>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                      Realtime Ready
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {[
                      {
                        icon: Ticket,
                        title: 'Walk-In Ticketing',
                        desc: 'Atomic sequence generation by branch, department, and service.',
                      },
                      {
                        icon: CalendarClock,
                        title: 'Appointments',
                        desc: 'Capacity-enforced slot booking, rescheduling, and cancellations.',
                      },
                      {
                        icon: Users,
                        title: 'Staff Counter Desk',
                        desc: 'Call next, recall, start service, complete, or mark no-show.',
                      },
                      {
                        icon: Clock,
                        title: 'Wait Analytics',
                        desc: 'Historical throughput, peak hours, and wait-time estimates.',
                      },
                      {
                        icon: MessageSquare,
                        title: 'Alerts & IVR',
                        desc: 'In-app notifications, WhatsApp templates, and Kannada/English IVR.',
                      },
                      {
                        icon: Monitor,
                        title: 'Lobby Displays',
                        desc: 'PII-free waiting room boards synchronized over live updates.',
                      },
                    ].map((item) => (
                      <div
                        key={item.title}
                        className="rounded-md border border-border bg-card p-3 space-y-1"
                      >
                        <div className="flex items-center gap-2">
                          <item.icon className="h-3.5 w-3.5 text-primary shrink-0" />
                          <span className="text-xs font-semibold text-foreground">{item.title}</span>
                        </div>
                        <p className="text-[11px] text-muted-foreground leading-relaxed">
                          {item.desc}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Upcoming Appointments for Authenticated Customers */}
        {isCustomer && (
          <section className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 lg:px-8">
            <div className="rounded-lg border border-border bg-card p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                    Your Schedule
                  </p>
                  <h2 className="text-base font-semibold text-foreground">
                    Upcoming Appointments
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={loadUpcomingAppointments}
                    disabled={isLoadingAppts}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isLoadingAppts ? 'animate-spin' : ''}`} />
                    Refresh
                  </Button>
                  <Link to="/customer/book-appointment">
                    <Button size="sm">Book Appointment</Button>
                  </Link>
                  <Link to="/customer">
                    <Button variant="ghost" size="sm">
                      Full History
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </div>

              {apptError && <Alert variant="error" message={apptError} />}

              {isLoadingAppts && appointments.length === 0 ? (
                <div className="py-6 text-center text-xs text-muted-foreground">
                  Loading your upcoming appointments...
                </div>
              ) : appointments.length === 0 ? (
                <EmptyState
                  icon={<Calendar className="h-5 w-5" />}
                  title="No upcoming appointments"
                  description="Schedule a visit to reserve a dedicated time slot at your preferred branch."
                  action={
                    <Link to="/customer/book-appointment">
                      <Button size="sm">Schedule an Appointment</Button>
                    </Link>
                  }
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {appointments.map((appt) => (
                    <div
                      key={appt.id}
                      className="rounded-md border border-border bg-background p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground truncate">
                          {appt.services?.name || 'Service'}
                        </span>
                        <Badge
                          variant={
                            appt.status === AppointmentStatus.CHECKED_IN ? 'success' : 'default'
                          }
                        >
                          {appt.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        {appt.branches?.name || 'Branch'}
                      </p>
                      <div className="flex items-center gap-2 text-xs font-medium text-foreground tabular-nums pt-1 border-t border-border">
                        <CalendarClock className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span>
                          {appt.appointment_date} · {String(appt.start_time).slice(0, 5)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* Role-Based Entry Points */}
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="mb-6">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
              Access Portals
            </p>
            <h2 className="text-xl font-semibold tracking-tight text-foreground">
              Designed for every participant in the service journey
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="flex flex-col justify-between rounded-lg border border-border bg-card p-5">
              <div className="space-y-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-muted text-primary">
                  <Ticket className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-semibold text-foreground">Patients &amp; Visitors</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Request a walk-in queue ticket, book an appointment slot, or monitor your live position
                  ahead from any mobile browser.
                </p>
              </div>
              <div className="mt-5 flex flex-wrap gap-2 pt-4 border-t border-border">
                <Link to={bookAppointmentHref}>
                  <Button size="sm">Book Appointment</Button>
                </Link>
                <Link to="/customer/walk-in">
                  <Button variant="outline" size="sm">Walk-In Ticket</Button>
                </Link>
                {!isAuthenticated && (
                  <Link to="/login?role=customer&redirect=%2Fcustomer">
                    <Button variant="ghost" size="sm">Customer Login</Button>
                  </Link>
                )}
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-lg border border-border bg-card p-5">
              <div className="space-y-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-muted text-primary">
                  <Users className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-semibold text-foreground">Counter Staff &amp; Clinicians</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Manage assigned counter queues with validated state transitions, concurrent claim locks,
                  and instant lobby display updates.
                </p>
              </div>
              <div className="mt-5 pt-4 border-t border-border">
                <Link to="/login">
                  <Button variant="outline" size="sm">
                    Staff Console Sign In
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-lg border border-border bg-card p-5">
              <div className="space-y-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-muted text-primary">
                  <LayoutDashboard className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-semibold text-foreground">Hospital &amp; Branch Admins</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Configure organizations, branches, departments, services, counters, staff rosters, and
                  monitor real-time operational analytics.
                </p>
              </div>
              <div className="mt-5 flex flex-wrap gap-2 pt-4 border-t border-border">
                <Link to="/register?mode=organization">
                  <Button size="sm">Onboard Organization</Button>
                </Link>
                <Link to="/login">
                  <Button variant="outline" size="sm">Admin Sign In</Button>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <Activity className="h-3.5 w-3.5 text-primary" />
            <span className="font-medium text-foreground">Smart Queue 2.0</span>
            <span>— Enterprise Queue &amp; Appointment Operations</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/customer" className="hover:text-foreground transition-colors">Customer Portal</Link>
            <Link to="/login" className="hover:text-foreground transition-colors">Sign In</Link>
            <Link to="/register" className="hover:text-foreground transition-colors">Register</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
