import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.js';
import { api } from '../../lib/api.js';
import { CustomerNavbar } from '../../components/layout/CustomerNavbar.js';
import { Button } from '../../components/ui/Button.js';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.js';
import { Input } from '../../components/ui/Input.js';
import { Select } from '../../components/ui/Select.js';
import {
  Building2,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { Branch, Department, Service } from '@smart-queue/shared';

interface CatalogBranch extends Branch {
  organizations?: { id: string; name: string; code: string } | null;
}

export function AppointmentBookingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isLoadingBranches, setIsLoadingBranches] = useState<boolean>(true);
  const [isLoadingDepts, setIsLoadingDepts] = useState<boolean>(false);
  const [isLoadingServices, setIsLoadingServices] = useState<boolean>(false);
  const [isLoadingSlots, setIsLoadingSlots] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [bookingResult, setBookingResult] = useState<any | null>(null);

  const [branches, setBranches] = useState<CatalogBranch[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [availableSlots, setAvailableSlots] = useState<{ startTime: string; endTime: string; isAvailable: boolean }[]>([]);

  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');

  const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
  const [appointmentDate, setAppointmentDate] = useState<string>(tomorrow);
  const [selectedSlotTime, setSelectedSlotTime] = useState<string>('');

  const [fullName, setFullName] = useState<string>(
    user ? `${user.profile?.first_name || ''} ${user.profile?.last_name || ''}`.trim() : ''
  );
  const [phone, setPhone] = useState<string>(user?.profile?.phone || '');
  const [email, setEmail] = useState<string>(user?.email || '');
  const [notes, setNotes] = useState<string>('');

  useEffect(() => {
    async function loadBranches() {
      setIsLoadingBranches(true);
      setError(null);
      try {
        const res = await api.get<CatalogBranch[]>('/branches');
        if (res.success && res.data) {
          setBranches(res.data.filter((b) => b.is_active));
        }
      } catch (err: any) {
        setError(err?.message || 'Unable to load available branches.');
      } finally {
        setIsLoadingBranches(false);
      }
    }
    loadBranches();
  }, []);

  useEffect(() => {
    if (!selectedBranchId) {
      setDepartments([]);
      setSelectedDeptId('');
      return;
    }
    async function loadDepartments() {
      setIsLoadingDepts(true);
      try {
        const res = await api.get<Department[]>(`/departments/branch/${selectedBranchId}`);
        if (res.success && res.data) {
          setDepartments(res.data.filter((d) => d.is_active));
        }
      } catch (err: any) {
        setError(err?.message || 'Unable to load departments.');
      } finally {
        setIsLoadingDepts(false);
      }
    }
    loadDepartments();
  }, [selectedBranchId]);

  useEffect(() => {
    if (!selectedDeptId) {
      setServices([]);
      setSelectedServiceId('');
      return;
    }
    async function loadServices() {
      setIsLoadingServices(true);
      try {
        const res = await api.get<Service[]>(`/departments/${selectedDeptId}/services`);
        if (res.success && res.data) {
          setServices(res.data.filter((s) => s.is_active));
        }
      } catch (err: any) {
        setError(err?.message || 'Unable to load services.');
      } finally {
        setIsLoadingServices(false);
      }
    }
    loadServices();
  }, [selectedDeptId]);

  useEffect(() => {
    if (!selectedBranchId || !selectedServiceId || !appointmentDate) {
      setAvailableSlots([]);
      return;
    }
    async function loadSlots() {
      setIsLoadingSlots(true);
      setError(null);
      try {
        const res = await api.get<any[]>(
          `/appointments/slots?branchId=${selectedBranchId}&serviceId=${selectedServiceId}&date=${appointmentDate}`
        );
        if (res.success && res.data) {
          setAvailableSlots(res.data);
        }
      } catch (err: any) {
        setError(err?.message || 'Unable to load time slots for the selected date.');
      } finally {
        setIsLoadingSlots(false);
      }
    }
    loadSlots();
  }, [selectedBranchId, selectedServiceId, appointmentDate]);

  const selectedBranch = branches.find((b) => b.id === selectedBranchId);

  const handleBook = async () => {
    if (!selectedBranchId || !selectedServiceId || !appointmentDate || !selectedSlotTime || !fullName.trim() || !phone.trim()) {
      setError('Please complete all required appointment fields.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const res = await api.post<any>('/appointments', {
        organizationId: selectedBranch?.organization_id,
        branchId: selectedBranchId,
        departmentId: selectedDeptId || undefined,
        serviceId: selectedServiceId,
        appointmentDate,
        startTime: selectedSlotTime,
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim() || null,
        notes: notes.trim() || null,
      });

      if (res.success && res.data) {
        setBookingResult(res.data);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to book appointment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (bookingResult) {
    return (
      <div className="min-h-screen bg-background">
        <CustomerNavbar />
        <main className="mx-auto max-w-lg px-4 py-12">
          <Card className="border-border text-center">
            <CardContent className="p-8 space-y-4">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg font-semibold text-foreground">Appointment Confirmed</h2>
                <p className="text-xs text-muted-foreground">
                  Present your booking code at the branch desk or check in online when you arrive.
                </p>
              </div>
              <div className="rounded-md border border-border bg-muted/50 py-3 px-4">
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Booking Code
                </div>
                <div className="text-2xl font-mono font-bold text-foreground mt-0.5">
                  #{bookingResult.id?.slice(0, 8).toUpperCase()}
                </div>
                <div className="text-xs text-muted-foreground mt-1 tabular-nums">
                  {bookingResult.appointment_date} at {bookingResult.start_time}
                </div>
              </div>
              <Button size="sm" onClick={() => navigate('/customer')} className="w-full">
                Return to Customer Portal
              </Button>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <CustomerNavbar />

      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <Link
              to="/customer"
              className="inline-flex items-center text-xs font-medium text-muted-foreground hover:text-foreground mb-1"
            >
              <ArrowLeft className="mr-1 h-3.5 w-3.5" />
              Back to Portal
            </Link>
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Schedule an Appointment
            </h1>
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            {[1, 2, 3].map((s) => (
              <span
                key={s}
                className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-medium tabular-nums ${
                  step >= s ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                }`}
              >
                {s}
              </span>
            ))}
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <Card className="border-border">
          <CardHeader className="pb-4 border-b border-border">
            <CardTitle className="text-base font-semibold">
              {step === 1 && 'Step 1: Choose Branch & Service'}
              {step === 2 && 'Step 2: Select Date & Time Slot'}
              {step === 3 && 'Step 3: Visitor Information'}
            </CardTitle>
            <CardDescription className="text-xs">
              {step === 1 && 'Pick an active hospital/branch, department, and service'}
              {step === 2 && 'Select an open time slot for your visit'}
              {step === 3 && 'Enter your contact information to confirm the booking'}
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-6 space-y-5">
            {step === 1 && (
              <>
                {isLoadingBranches ? (
                  <div className="flex items-center justify-center py-12 text-xs text-muted-foreground gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading branches...
                  </div>
                ) : branches.length === 0 ? (
                  <div className="rounded-md border border-dashed border-border p-8 text-center space-y-2">
                    <Building2 className="mx-auto h-7 w-7 text-muted-foreground" />
                    <p className="text-sm font-medium text-foreground">No Active Branches Available</p>
                    <p className="text-xs text-muted-foreground max-w-md mx-auto">
                      An administrator must configure an organization, branch, department, and service before appointments can be booked.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <Select
                      label="Branch Location"
                      value={selectedBranchId}
                      onChange={(e) => {
                        setSelectedBranchId(e.target.value);
                        setSelectedDeptId('');
                        setSelectedServiceId('');
                      }}
                      options={[
                        { label: 'Select a branch...', value: '' },
                        ...branches.map((b) => ({
                          label: `${b.name}${b.city ? ` — ${b.city}` : ''}`,
                          value: b.id,
                        })),
                      ]}
                    />

                    {selectedBranchId && (
                      isLoadingDepts ? (
                        <div className="text-xs text-muted-foreground">Loading departments...</div>
                      ) : (
                        <Select
                          label="Department"
                          value={selectedDeptId}
                          onChange={(e) => {
                            setSelectedDeptId(e.target.value);
                            setSelectedServiceId('');
                          }}
                          options={[
                            { label: 'Select a department...', value: '' },
                            ...departments.map((d) => ({ label: d.name, value: d.id })),
                          ]}
                        />
                      )
                    )}

                    {selectedDeptId && (
                      isLoadingServices ? (
                        <div className="text-xs text-muted-foreground">Loading services...</div>
                      ) : (
                        <Select
                          label="Service"
                          value={selectedServiceId}
                          onChange={(e) => setSelectedServiceId(e.target.value)}
                          options={[
                            { label: 'Select a service...', value: '' },
                            ...services.map((s) => ({
                              label: `${s.name} (~${s.estimated_duration_minutes} min)`,
                              value: s.id,
                            })),
                          ]}
                        />
                      )
                    )}
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <Button
                    size="sm"
                    disabled={!selectedBranchId || !selectedServiceId}
                    onClick={() => setStep(2)}
                  >
                    Choose Time Slot
                    <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                  </Button>
                </div>
              </>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <Input
                  label="Appointment Date"
                  type="date"
                  min={new Date().toISOString().split('T')[0]}
                  value={appointmentDate}
                  onChange={(e) => {
                    setAppointmentDate(e.target.value);
                    setSelectedSlotTime('');
                  }}
                />

                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">Available Time Slots</label>
                  {isLoadingSlots ? (
                    <div className="text-xs text-muted-foreground py-4">Loading available slots...</div>
                  ) : availableSlots.length === 0 ? (
                    <div className="rounded-md border border-dashed border-border p-4 text-xs text-muted-foreground">
                      No time slots available for this date.
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {availableSlots.map((slot) => (
                        <button
                          key={slot.startTime}
                          type="button"
                          disabled={!slot.isAvailable}
                          onClick={() => setSelectedSlotTime(slot.startTime)}
                          className={`rounded-md border py-2 px-3 text-xs font-medium tabular-nums transition-colors ${
                            !slot.isAvailable
                              ? 'border-border bg-muted text-muted-foreground opacity-50 cursor-not-allowed'
                              : selectedSlotTime === slot.startTime
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'border-border hover:bg-muted text-foreground'
                          }`}
                        >
                          {slot.startTime}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex justify-between pt-2">
                  <Button variant="outline" size="sm" onClick={() => setStep(1)}>
                    <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                    Back
                  </Button>
                  <Button size="sm" disabled={!selectedSlotTime} onClick={() => setStep(3)}>
                    Continue
                    <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Full Name"
                    placeholder="Enter full name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                  <Input
                    label="Phone Number"
                    placeholder="+91 98765 43210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                  />
                </div>
                <Input
                  label="Email (Optional)"
                  type="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <Input
                  label="Notes (Optional)"
                  placeholder="Reason for visit"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />

                <div className="flex justify-between pt-2">
                  <Button variant="outline" size="sm" onClick={() => setStep(2)}>
                    <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                    Back
                  </Button>
                  <Button
                    size="sm"
                    disabled={!fullName.trim() || !phone.trim()}
                    onClick={handleBook}
                    isLoading={isSubmitting}
                  >
                    <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                    Confirm Appointment
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
