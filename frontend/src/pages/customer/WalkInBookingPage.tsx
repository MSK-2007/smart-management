import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.js';
import { api } from '../../lib/api.js';
import { CustomerNavbar } from '../../components/layout/CustomerNavbar.js';
import { Button } from '../../components/ui/Button.js';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.js';
import { Input } from '../../components/ui/Input.js';
import { Select } from '../../components/ui/Select.js';
import { Badge } from '../../components/ui/Badge.js';
import {
  Building2,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Clock,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { Branch, Department, Service, PriorityLevel } from '@smart-queue/shared';

interface CatalogBranch extends Branch {
  organizations?: { id: string; name: string; code: string } | null;
}

export function WalkInBookingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isLoadingBranches, setIsLoadingBranches] = useState<boolean>(true);
  const [isLoadingDepts, setIsLoadingDepts] = useState<boolean>(false);
  const [isLoadingServices, setIsLoadingServices] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [branches, setBranches] = useState<CatalogBranch[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [services, setServices] = useState<Service[]>([]);

  const [selectedOrgId, setSelectedOrgId] = useState<string>('');
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');

  const [fullName, setFullName] = useState<string>(
    user ? `${user.profile?.first_name || ''} ${user.profile?.last_name || ''}`.trim() : ''
  );
  const [phone, setPhone] = useState<string>(user?.profile?.phone || '');
  const [email, setEmail] = useState<string>(user?.email || '');
  const [priorityLevel, setPriorityLevel] = useState<PriorityLevel>(PriorityLevel.REGULAR);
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
        setError(err?.message || 'Unable to load available hospitals and branches.');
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
      setError(null);
      try {
        const res = await api.get<Department[]>(`/departments/branch/${selectedBranchId}`);
        if (res.success && res.data) {
          setDepartments(res.data.filter((d) => d.is_active));
        }
      } catch (err: any) {
        setError(err?.message || 'Unable to load departments for this branch.');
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
      setError(null);
      try {
        const res = await api.get<Service[]>(`/departments/${selectedDeptId}/services`);
        if (res.success && res.data) {
          setServices(res.data.filter((s) => s.is_active));
        }
      } catch (err: any) {
        setError(err?.message || 'Unable to load services for this department.');
      } finally {
        setIsLoadingServices(false);
      }
    }
    loadServices();
  }, [selectedDeptId]);

  // Distinct organizations derived from active branches
  const organizations = Array.from(
    new Map(
      branches
        .filter((b) => b.organizations?.id)
        .map((b) => [b.organizations!.id, b.organizations!])
    ).values()
  );

  const filteredBranches = selectedOrgId
    ? branches.filter((b) => b.organization_id === selectedOrgId)
    : branches;

  const selectedBranch = branches.find((b) => b.id === selectedBranchId);
  const selectedDept = departments.find((d) => d.id === selectedDeptId);
  const selectedService = services.find((s) => s.id === selectedServiceId);

  const handleSubmit = async () => {
    if (!selectedBranchId || !selectedServiceId || !fullName.trim() || !phone.trim()) {
      setError('Please complete all required fields before generating a token.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const res = await api.post<any>('/queue/tickets', {
        organizationId: selectedBranch?.organization_id,
        branchId: selectedBranchId,
        departmentId: selectedDeptId || undefined,
        serviceId: selectedServiceId,
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim() || null,
        priorityLevel,
        notes: notes.trim() || null,
      });

      if (res.success && res.data) {
        localStorage.setItem('sq_active_ticket_id', res.data.id);
        navigate(`/customer/ticket/${res.data.id}`);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to generate queue token.');
    } finally {
      setIsSubmitting(false);
    }
  };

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
              Join Walk-In Queue
            </h1>
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            {[1, 2, 3].map((s) => (
              <span
                key={s}
                className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-medium tabular-nums ${
                  step >= s
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground'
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
              {step === 1 && 'Step 1: Select Location & Service'}
              {step === 2 && 'Step 2: Visitor Details'}
              {step === 3 && 'Step 3: Review & Confirm Token'}
            </CardTitle>
            <CardDescription className="text-xs">
              {step === 1 && 'Choose the hospital/organization, branch, department, and service'}
              {step === 2 && 'Provide your contact information for live turn alerts'}
              {step === 3 && 'Verify your selection before joining the live queue'}
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-6 space-y-5">
            {step === 1 && (
              <>
                {isLoadingBranches ? (
                  <div className="flex items-center justify-center py-12 text-xs text-muted-foreground gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading hospitals and branches...
                  </div>
                ) : branches.length === 0 ? (
                  <div className="rounded-md border border-dashed border-border p-8 text-center space-y-2">
                    <Building2 className="mx-auto h-7 w-7 text-muted-foreground" />
                    <p className="text-sm font-medium text-foreground">
                      No Active Branches Configured
                    </p>
                    <p className="text-xs text-muted-foreground max-w-md mx-auto">
                      No hospitals or service branches have been set up in the system yet. An administrator must create an organization, branch, department, and service before walk-in tokens can be issued.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {organizations.length > 1 && (
                      <Select
                        label="Organization / Hospital"
                        value={selectedOrgId}
                        onChange={(e) => {
                          setSelectedOrgId(e.target.value);
                          setSelectedBranchId('');
                          setSelectedDeptId('');
                          setSelectedServiceId('');
                        }}
                        options={[
                          { label: 'All Organizations', value: '' },
                          ...organizations.map((o) => ({ label: o.name, value: o.id })),
                        ]}
                      />
                    )}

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
                        ...filteredBranches.map((b) => ({
                          label: `${b.name}${b.city ? ` — ${b.city}` : ''}${b.organizations?.name ? ` (${b.organizations.name})` : ''}`,
                          value: b.id,
                        })),
                      ]}
                    />

                    {selectedBranchId && (
                      isLoadingDepts ? (
                        <div className="text-xs text-muted-foreground flex items-center gap-2 py-2">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Loading departments...
                        </div>
                      ) : departments.length === 0 ? (
                        <div className="rounded-md border border-dashed border-border p-4 text-xs text-muted-foreground">
                          No active departments found for this branch.
                        </div>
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
                        <div className="text-xs text-muted-foreground flex items-center gap-2 py-2">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Loading services...
                        </div>
                      ) : services.length === 0 ? (
                        <div className="rounded-md border border-dashed border-border p-4 text-xs text-muted-foreground">
                          No active services found in this department.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <label className="text-sm font-medium text-foreground">Service</label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {services.map((svc) => (
                              <button
                                key={svc.id}
                                type="button"
                                onClick={() => setSelectedServiceId(svc.id)}
                                className={`rounded-md border p-3 text-left transition-colors ${
                                  selectedServiceId === svc.id
                                    ? 'border-primary bg-primary/5'
                                    : 'border-border hover:bg-muted/50'
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <span className="text-sm font-medium text-foreground">
                                    {svc.name}
                                  </span>
                                  <Badge variant="outline" className="text-[10px] font-mono">
                                    {svc.prefix}
                                  </Badge>
                                </div>
                                <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                                  <Clock className="h-3 w-3" />
                                  ~{svc.estimated_duration_minutes} min avg service
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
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
                    Continue
                    <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                  </Button>
                </div>
              </>
            )}

            {step === 2 && (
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Email (Optional)"
                    type="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <Select
                    label="Priority Category"
                    value={priorityLevel}
                    onChange={(e) => setPriorityLevel(e.target.value as PriorityLevel)}
                    options={[
                      { label: 'Regular Queue', value: PriorityLevel.REGULAR },
                      { label: 'Senior Citizen', value: PriorityLevel.SENIOR_CITIZEN },
                      { label: 'Accessibility / Disability', value: PriorityLevel.DISABILITY },
                      { label: 'Urgent / Critical', value: PriorityLevel.CRITICAL },
                    ]}
                  />
                </div>

                <Input
                  label="Notes (Optional)"
                  placeholder="Any helpful context for the counter staff"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />

                <div className="flex justify-between pt-2">
                  <Button variant="outline" size="sm" onClick={() => setStep(1)}>
                    <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                    Back
                  </Button>
                  <Button
                    size="sm"
                    disabled={!fullName.trim() || !phone.trim()}
                    onClick={() => setStep(3)}
                  >
                    Review Details
                    <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <div className="rounded-md border border-border bg-muted/40 p-4 space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Branch</span>
                    <span className="font-medium text-foreground">{selectedBranch?.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Department</span>
                    <span className="font-medium text-foreground">{selectedDept?.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Service</span>
                    <span className="font-medium text-foreground">{selectedService?.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Visitor</span>
                    <span className="font-medium text-foreground">{fullName} ({phone})</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Priority</span>
                    <Badge variant="outline">{priorityLevel}</Badge>
                  </div>
                </div>

                <div className="flex justify-between pt-2">
                  <Button variant="outline" size="sm" onClick={() => setStep(2)}>
                    <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                    Back
                  </Button>
                  <Button size="sm" onClick={handleSubmit} isLoading={isSubmitting}>
                    <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                    Generate Queue Token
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
