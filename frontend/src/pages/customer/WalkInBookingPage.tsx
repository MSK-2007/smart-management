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
  Ticket,
  Building2,
  Layers,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Clock,
  User,
  Phone,
  Mail,
  AlertTriangle,
} from 'lucide-react';
import { Branch, Department, Service, PriorityLevel } from '@smart-queue/shared';

export function WalkInBookingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Data states
  const [branches, setBranches] = useState<Branch[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [services, setServices] = useState<Service[]>([]);

  // Selection states
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');

  // Form states
  const [fullName, setFullName] = useState<string>(
    user ? `${user.profile?.first_name || ''} ${user.profile?.last_name || ''}`.trim() : ''
  );
  const [phone, setPhone] = useState<string>(user?.profile?.phone || '');
  const [email, setEmail] = useState<string>(user?.email || '');
  const [priorityLevel, setPriorityLevel] = useState<PriorityLevel>(PriorityLevel.REGULAR);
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
        // Fallback: fetch services from branch
        setServices([
          {
            id: 'general-service',
            organization_id: '',
            department_id: selectedDeptId,
            name: 'General Inquiries',
            code: 'GEN',
            prefix: 'A',
            estimated_duration_minutes: 15,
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

  const selectedBranch = branches.find((b) => b.id === selectedBranchId);
  const selectedDept = departments.find((d) => d.id === selectedDeptId);
  const selectedService = services.find((s) => s.id === selectedServiceId);

  const handleSubmit = async () => {
    if (!selectedBranchId || !selectedServiceId || !fullName || !phone) {
      setError('Please fill in all required fields');
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const res = await api.post<any>('/queue/tickets', {
        branchId: selectedBranchId,
        departmentId: selectedDeptId || undefined,
        serviceId: selectedServiceId,
        fullName,
        phone,
        email: email || undefined,
        priorityLevel,
        notes: notes || undefined,
        isAppointment: false,
      });

      if (res.success && res.data) {
        localStorage.setItem('sq_active_ticket_id', res.data.id);
        navigate(`/customer/ticket/${res.data.id}`);
      } else {
        throw new Error(res.error || 'Failed to issue ticket');
      }
    } catch (err: any) {
      setError(err.message || 'Error generating token');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto">
        {/* Progress Indicator */}
        <div className="mb-8">
          <button
            onClick={() => (step > 1 ? setStep(step - 1) : navigate('/customer'))}
            className="flex items-center text-sm font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 mb-4"
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            {step > 1 ? 'Previous Step' : 'Back to Dashboard'}
          </button>
          <div className="flex items-center justify-between">
            {['Branch', 'Service', 'Details', 'Confirm'].map((label, idx) => (
              <div key={label} className="flex flex-col items-center flex-1">
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm mb-1 ${
                    step === idx + 1
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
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
                <Building2 className="w-5 h-5 text-blue-600" />
                Select Branch Location
              </CardTitle>
              <CardDescription>Choose the branch you are currently visiting or wish to join</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-3">
                {branches.length === 0 ? (
                  <div className="text-center py-8 text-slate-500">Loading branches...</div>
                ) : (
                  branches.map((b) => (
                    <div
                      key={b.id}
                      onClick={() => setSelectedBranchId(b.id)}
                      className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${
                        selectedBranchId === b.id
                          ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/20 shadow-sm'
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
                  ))
                )}
              </div>
              <Button
                className="w-full mt-4 bg-blue-600 hover:bg-blue-700"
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
                <Layers className="w-5 h-5 text-blue-600" />
                Select Department & Service
              </CardTitle>
              <CardDescription>Which service desk do you need to visit today?</CardDescription>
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
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Service Category</label>
                  <div className="grid grid-cols-1 gap-3">
                    {services.map((s) => (
                      <div
                        key={s.id}
                        onClick={() => setSelectedServiceId(s.id)}
                        className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${
                          selectedServiceId === s.id
                            ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/20 shadow-sm'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <h4 className="font-bold text-slate-900 dark:text-white">{s.name}</h4>
                            <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                              <Clock className="w-3.5 h-3.5" />
                              Estimated: ~{s.estimated_duration_minutes || 15} mins
                            </p>
                          </div>
                          <Badge variant="primary">{s.prefix}</Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <Button
                className="w-full mt-4 bg-blue-600 hover:bg-blue-700"
                disabled={!selectedServiceId}
                onClick={() => setStep(3)}
              >
                Continue to Customer Details
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </CardContent>
          </Card>
        )}

        {/* STEP 3: CUSTOMER DETAILS & PRIORITY */}
        {step === 3 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-xl flex items-center gap-2">
                <User className="w-5 h-5 text-blue-600" />
                Customer Contact & Priority
              </CardTitle>
              <CardDescription>Enter details to receive your digital ticket notification</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Input
                label="Full Name *"
                placeholder="e.g. John Doe"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
              <Input
                label="Phone Number (for SMS token updates) *"
                placeholder="e.g. 9876543210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <Input
                label="Email Address (Optional)"
                type="email"
                placeholder="e.g. john@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />

              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Priority Eligibility</label>
                <Select
                  value={priorityLevel}
                  onChange={(e) => setPriorityLevel(e.target.value as PriorityLevel)}
                  options={[
                    { label: 'Regular Customer', value: PriorityLevel.REGULAR },
                    { label: 'Senior Citizen (60+ years)', value: PriorityLevel.SENIOR_CITIZEN },
                    { label: 'Persons with Disabilities (PWD)', value: PriorityLevel.DISABILITY },
                    { label: 'Emergency Case', value: PriorityLevel.EMERGENCY },
                  ]}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Notes / Requests (Optional)</label>
                <textarea
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  rows={2}
                  placeholder="Any special assistance required..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <Button
                className="w-full mt-4 bg-blue-600 hover:bg-blue-700"
                disabled={!fullName || !phone}
                onClick={() => setStep(4)}
              >
                Review & Confirm
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </CardContent>
          </Card>
        )}

        {/* STEP 4: REVIEW & CONFIRM */}
        {step === 4 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-xl flex items-center gap-2">
                <Ticket className="w-5 h-5 text-blue-600" />
                Confirm & Issue Queue Token
              </CardTitle>
              <CardDescription>Review your details before entering the live queue</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Branch:</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{selectedBranch?.name}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Department:</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{selectedDept?.name}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Service:</span>
                  <span className="font-semibold text-blue-600">{selectedService?.name}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Customer Name:</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{fullName}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Phone:</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{phone}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Priority:</span>
                  <Badge variant={priorityLevel === PriorityLevel.REGULAR ? 'default' : 'warning'}>
                    {priorityLevel}
                  </Badge>
                </div>
              </div>

              <Button
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 text-base shadow-lg shadow-blue-500/20"
                isLoading={isLoading}
                onClick={handleSubmit}
              >
                Generate Live Token Now
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
