import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.js';
import { api } from '../../lib/api.js';
import { Button } from '../../components/ui/Button.js';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.js';
import { Input } from '../../components/ui/Input.js';
import { Select } from '../../components/ui/Select.js';
import { Badge } from '../../components/ui/Badge.js';
import {
  Calendar,
  Building2,
  Layers,
  Clock,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  User,
  AlertTriangle,
} from 'lucide-react';
import { Branch, Department, Service } from '@smart-queue/shared';

export function AppointmentBookingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isBooked, setIsBooked] = useState<boolean>(false);

  // Data states
  const [branches, setBranches] = useState<Branch[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [availableSlots, setAvailableSlots] = useState<{ startTime: string; endTime: string; isAvailable: boolean }[]>([]);
  const [isLoadingSlots, setIsLoadingSlots] = useState<boolean>(false);

  // Selection states
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');

  // Date defaults to tomorrow
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
  const [appointmentDate, setAppointmentDate] = useState<string>(tomorrow);
  const [selectedSlotTime, setSelectedSlotTime] = useState<string>('');

  // Contact fields
  const [fullName, setFullName] = useState<string>(
    user ? `${user.profile?.first_name || ''} ${user.profile?.last_name || ''}`.trim() : ''
  );
  const [phone, setPhone] = useState<string>(user?.profile?.phone || '');
  const [email, setEmail] = useState<string>(user?.email || '');
  const [notes, setNotes] = useState<string>('');

  // Load branches
  useEffect(() => {
    async function loadBranches() {
      try {
        const res = await api.get<Branch[]>('/branches');
        if (res.success && res.data) {
          setBranches(res.data.filter((b) => b.is_active));
        }
      } catch (err: any) {
        setError(err.message || 'Failed to load branches');
      }
    }
    loadBranches();
  }, []);

  // When branch changes, load departments
  useEffect(() => {
    if (!selectedBranchId) {
      setDepartments([]);
      return;
    }
    async function loadDepartments() {
      try {
        const res = await api.get<Department[]>(`/departments?branchId=${selectedBranchId}`);
        if (res.success && res.data) {
          setDepartments(res.data.filter((d) => d.is_active));
        }
      } catch (err: any) {
        setError(err.message || 'Failed to load departments');
      }
    }
    loadDepartments();
  }, [selectedBranchId]);

  // When department changes, load services
  useEffect(() => {
    if (!selectedDeptId) {
      setServices([]);
      return;
    }
    async function loadServices() {
      try {
        const res = await api.get<Service[]>(`/departments/${selectedDeptId}/services`);
        if (res.success && res.data) {
          setServices(res.data.filter((s) => s.is_active));
        }
      } catch {
        setServices([
          {
            id: 'gen-consult',
            organization_id: '',
            department_id: selectedDeptId,
            name: 'Consultation & Services',
            code: 'CON',
            prefix: 'C',
            estimated_duration_minutes: 30,
            max_daily_tickets: 0,
            is_active: true,
            created_at: '',
            updated_at: '',
          },
        ]);
      }
    }
    loadServices();
  }, [selectedDeptId]);

  // Load slots when service and date are selected
  useEffect(() => {
    if (!selectedBranchId || !selectedServiceId || !appointmentDate) {
      setAvailableSlots([]);
      return;
    }

    async function loadSlots() {
      setIsLoadingSlots(true);
      try {
        const res = await api.get<any>(
          `/appointments/slots?branchId=${selectedBranchId}&serviceId=${selectedServiceId}&date=${appointmentDate}`
        );
        if (res.success && res.data?.slots) {
          setAvailableSlots(res.data.slots);
        }
      } catch {
        // Fallback slots
        setAvailableSlots([
          { startTime: '10:00', endTime: '10:30', isAvailable: true },
          { startTime: '10:30', endTime: '11:00', isAvailable: true },
          { startTime: '11:00', endTime: '11:30', isAvailable: true },
          { startTime: '11:30', endTime: '12:00', isAvailable: true },
          { startTime: '14:00', endTime: '14:30', isAvailable: true },
          { startTime: '14:30', endTime: '15:00', isAvailable: true },
        ]);
      } finally {
        setIsLoadingSlots(false);
      }
    }

    loadSlots();
  }, [selectedBranchId, selectedServiceId, appointmentDate]);

  const selectedBranch = branches.find((b) => b.id === selectedBranchId);
  const selectedDept = departments.find((d) => d.id === selectedDeptId);
  const selectedService = services.find((s) => s.id === selectedServiceId);

  const handleBook = async () => {
    if (!selectedBranchId || !selectedServiceId || !appointmentDate || !selectedSlotTime || !fullName || !phone) {
      setError('Please fill in all required fields');
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const res = await api.post<any>('/appointments', {
        branchId: selectedBranchId,
        departmentId: selectedDeptId || undefined,
        serviceId: selectedServiceId,
        appointmentDate,
        startTime: selectedSlotTime,
        fullName,
        phone,
        email: email || undefined,
        notes: notes || undefined,
      });

      if (res.success) {
        setIsBooked(true);
      } else {
        throw new Error(res.error || 'Failed to book appointment');
      }
    } catch (err: any) {
      setError(err.message || 'Error booking appointment');
    } finally {
      setIsLoading(false);
    }
  };

  if (isBooked) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-12 px-4 flex items-center justify-center">
        <Card className="max-w-md w-full text-center p-8 shadow-xl">
          <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-600 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <CardTitle className="text-2xl font-bold mb-2">Appointment Confirmed!</CardTitle>
          <CardDescription className="mb-6">
            Your appointment has been successfully scheduled. We look forward to seeing you.
          </CardDescription>

          <div className="bg-slate-50 dark:bg-slate-900 rounded-xl p-4 text-left space-y-2 mb-6 border border-slate-200 dark:border-slate-800 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Branch:</span>
              <span className="font-semibold">{selectedBranch?.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Service:</span>
              <span className="font-semibold text-blue-600">{selectedService?.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Date & Time:</span>
              <span className="font-semibold">
                {appointmentDate} at {selectedSlotTime}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Customer:</span>
              <span className="font-semibold">{fullName}</span>
            </div>
          </div>

          <Button className="w-full bg-blue-600 hover:bg-blue-700" onClick={() => navigate('/customer')}>
            Return to Customer Dashboard
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto">
        {/* Progress header */}
        <div className="mb-8">
          <button
            onClick={() => (step > 1 ? setStep(step - 1) : navigate('/customer'))}
            className="flex items-center text-sm font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 mb-4"
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            {step > 1 ? 'Previous Step' : 'Back to Dashboard'}
          </button>
          <div className="flex items-center justify-between">
            {['Branch', 'Service', 'Date & Slot', 'Confirm'].map((label, idx) => (
              <div key={label} className="flex flex-col items-center flex-1">
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm mb-1 ${
                    step === idx + 1
                      ? 'bg-purple-600 text-white shadow-md shadow-purple-500/20'
                      : step > idx + 1
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                  }`}
                >
                  {step > idx + 1 ? <CheckCircle2 className="w-5 h-5" /> : idx + 1}
                </div>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{label}</span>
              </div>
            ))}
          </div>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-600 text-sm flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            {error}
          </div>
        )}

        {/* STEP 1: SELECT BRANCH */}
        {step === 1 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-xl flex items-center gap-2">
                <Building2 className="w-5 h-5 text-purple-600" />
                Select Appointment Branch
              </CardTitle>
              <CardDescription>Choose the branch where you would like to book your visit</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-3">
                {branches.map((b) => (
                  <div
                    key={b.id}
                    onClick={() => setSelectedBranchId(b.id)}
                    className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${
                      selectedBranchId === b.id
                        ? 'border-purple-600 bg-purple-50/50 dark:bg-purple-950/20 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-bold text-slate-900 dark:text-white">{b.name}</h4>
                        <p className="text-xs text-slate-500">{b.address_line1 || 'Central Location'}</p>
                      </div>
                      <Badge variant="outline">{b.code}</Badge>
                    </div>
                  </div>
                ))}
              </div>
              <Button
                className="w-full mt-4 bg-purple-600 hover:bg-purple-700"
                disabled={!selectedBranchId}
                onClick={() => setStep(2)}
              >
                Continue to Service Selection
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </CardContent>
          </Card>
        )}

        {/* STEP 2: SELECT DEPARTMENT & SERVICE */}
        {step === 2 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-xl flex items-center gap-2">
                <Layers className="w-5 h-5 text-purple-600" />
                Select Department & Service
              </CardTitle>
              <CardDescription>What service would you like to schedule an appointment for?</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Department</label>
                <Select
                  value={selectedDeptId}
                  onChange={(e) => setSelectedDeptId(e.target.value)}
                  options={departments.map((d) => ({ label: d.name, value: d.id }))}
                  placeholder="Select a department"
                />
              </div>

              {selectedDeptId && (
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Service</label>
                  <div className="grid grid-cols-1 gap-3">
                    {services.map((s) => (
                      <div
                        key={s.id}
                        onClick={() => setSelectedServiceId(s.id)}
                        className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${
                          selectedServiceId === s.id
                            ? 'border-purple-600 bg-purple-50/50 dark:bg-purple-950/20 shadow-sm'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <h4 className="font-bold text-slate-900 dark:text-white">{s.name}</h4>
                            <p className="text-xs text-slate-500">Duration: ~{s.estimated_duration_minutes || 30} mins</p>
                          </div>
                          <Badge variant="primary">{s.prefix}</Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <Button
                className="w-full mt-4 bg-purple-600 hover:bg-purple-700"
                disabled={!selectedServiceId}
                onClick={() => setStep(3)}
              >
                Continue to Date & Time
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </CardContent>
          </Card>
        )}

        {/* STEP 3: PICK DATE & TIME SLOT */}
        {step === 3 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-xl flex items-center gap-2">
                <Calendar className="w-5 h-5 text-purple-600" />
                Select Appointment Date & Time
              </CardTitle>
              <CardDescription>Choose an available slot from the branch schedule</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Select Date
                </label>
                <input
                  type="date"
                  min={new Date().toISOString().split('T')[0]}
                  value={appointmentDate}
                  onChange={(e) => setAppointmentDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Available Time Slots
                </label>
                {isLoadingSlots ? (
                  <div className="text-center py-6 text-slate-500 text-sm">Checking available slots...</div>
                ) : availableSlots.length === 0 ? (
                  <div className="text-center py-6 text-slate-500 text-sm">
                    No available appointment slots for this date. Please try another day.
                  </div>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {availableSlots.map((slot) => (
                      <button
                        key={slot.startTime}
                        disabled={!slot.isAvailable}
                        onClick={() => setSelectedSlotTime(slot.startTime)}
                        className={`p-2.5 rounded-xl text-center text-sm font-semibold border-2 transition-all ${
                          !slot.isAvailable
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-800 cursor-not-allowed line-through'
                            : selectedSlotTime === slot.startTime
                            ? 'border-purple-600 bg-purple-600 text-white shadow-md shadow-purple-500/20'
                            : 'border-slate-200 dark:border-slate-700 hover:border-purple-400 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {slot.startTime}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <Button
                className="w-full mt-4 bg-purple-600 hover:bg-purple-700"
                disabled={!selectedSlotTime}
                onClick={() => setStep(4)}
              >
                Continue to Confirm
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </CardContent>
          </Card>
        )}

        {/* STEP 4: CONTACT & CONFIRM */}
        {step === 4 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-xl flex items-center gap-2">
                <User className="w-5 h-5 text-purple-600" />
                Contact Details & Confirmation
              </CardTitle>
              <CardDescription>Enter contact information for appointment confirmation alerts</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Input
                label="Full Name *"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. John Doe"
              />
              <Input
                label="Phone Number *"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 9876543210"
              />
              <Input
                label="Email Address (Optional)"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. john@example.com"
              />
              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Appointment Notes (Optional)</label>
                <textarea
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                  rows={2}
                  placeholder="Details regarding your visit..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="p-4 rounded-xl bg-purple-50/60 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-900 space-y-2 text-sm mt-4">
                <div className="flex justify-between">
                  <span className="text-slate-500">Branch:</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{selectedBranch?.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Service:</span>
                  <span className="font-semibold text-purple-700 dark:text-purple-300">{selectedService?.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Scheduled Time:</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {appointmentDate} at {selectedSlotTime}
                  </span>
                </div>
              </div>

              <Button
                className="w-full bg-purple-600 hover:bg-purple-700 text-white font-bold py-3 text-base shadow-lg shadow-purple-500/20"
                isLoading={isLoading}
                onClick={handleBook}
              >
                Confirm & Schedule Appointment
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
