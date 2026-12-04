import React, { useState, useEffect, useCallback } from 'react';
import {
  GitBranch,
  Plus,
  MapPin,
  Phone,
  AlertCircle,
  RefreshCw,
  Layers,
  Power,
  Pencil,
  Trash2,
  Search,
  Loader2,
  CalendarClock,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { Badge } from '../../components/ui/Badge.js';
import { Modal } from '../../components/ui/Modal.js';
import { Input } from '../../components/ui/Input.js';
import { Select } from '../../components/ui/Select.js';
import { api } from '../../lib/api.js';
import { useOrgBranchScope } from '../../hooks/useOrgBranchScope.js';
import { Branch, Department, Service } from '@smart-queue/shared';

export function BranchManagementPage() {
  const {
    organizations,
    selectedOrgId,
    setSelectedOrgId,
    branches,
    isLoadingScope,
    scopeError,
    isSuperAdmin,
    reloadBranches,
  } = useOrgBranchScope();

  const [error, setError] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(false);

  const [branchSearch, setBranchSearch] = useState('');
  const [branchStatusFilter, setBranchStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [catalogSearch, setCatalogSearch] = useState('');

  // Branch Modal (create or edit)
  const [isBranchModalOpen, setIsBranchModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [branchForm, setBranchForm] = useState({
    name: '',
    code: '',
    addressLine1: '',
    city: '',
    state: '',
    postalCode: '560001',
    phone: '',
    email: '',
  });

  // Department Modal (create or edit)
  const [isDeptModalOpen, setIsDeptModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [deptForm, setDeptForm] = useState({ name: '', code: '', description: '' });

  // Service Modal (create or edit)
  const [isSvcModalOpen, setIsSvcModalOpen] = useState(false);
  const [editingSvc, setEditingSvc] = useState<Service | null>(null);
  const [svcForm, setSvcForm] = useState({
    departmentId: '',
    name: '',
    code: '',
    prefix: 'A',
    estimatedDurationMinutes: '15',
  });

  const [activeBranch, setActiveBranch] = useState<Branch | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [servicesByDept, setServicesByDept] = useState<Record<string, Service[]>>({});

  // Appointment Schedule & Bookings Modal
  const [isApptModalOpen, setIsApptModalOpen] = useState(false);
  const [apptTab, setApptTab] = useState<'bookings' | 'schedule'>('bookings');
  const [branchAppts, setBranchAppts] = useState<any[]>([]);
  const [apptConfig, setApptConfig] = useState<{
    allowAppointments: boolean;
    timezone: string;
    maxCapacity: number;
    defaultSlotCapacity: number;
    operatingHours: any[];
  }>({
    allowAppointments: true,
    timezone: 'Asia/Kolkata',
    maxCapacity: 500,
    defaultSlotCapacity: 1,
    operatingHours: [],
  });
  const [isLoadingAppts, setIsLoadingAppts] = useState(false);

  const openBranchAppointmentsModal = async () => {
    if (!activeBranch) return;
    setIsApptModalOpen(true);
    setIsLoadingAppts(true);
    setError(null);
    try {
      const [apptsRes, cfgRes] = await Promise.all([
        api.get<any[]>(`/appointments/branch/${activeBranch.id}`),
        api.get<any>(`/appointments/config/${activeBranch.id}`),
      ]);
      if (apptsRes.success && Array.isArray(apptsRes.data)) {
        setBranchAppts(apptsRes.data);
      }
      if (cfgRes.success && cfgRes.data) {
        setApptConfig({
          allowAppointments: cfgRes.data.allowAppointments ?? true,
          timezone: cfgRes.data.timezone || 'Asia/Kolkata',
          maxCapacity: cfgRes.data.maxCapacity ?? 500,
          defaultSlotCapacity: cfgRes.data.defaultSlotCapacity ?? 1,
          operatingHours: Array.isArray(cfgRes.data.operatingHours) ? cfgRes.data.operatingHours : [],
        });
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load branch appointments and schedule');
    } finally {
      setIsLoadingAppts(false);
    }
  };

  const handleSaveApptConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBranch) return;
    setIsMutating(true);
    setError(null);
    try {
      await api.patch(`/appointments/config/${activeBranch.id}`, {
        allowAppointments: apptConfig.allowAppointments,
        timezone: apptConfig.timezone,
        maxCapacity: Number(apptConfig.maxCapacity) || 500,
        defaultSlotCapacity: Number(apptConfig.defaultSlotCapacity) || 1,
        operatingHours: apptConfig.operatingHours,
      });
      await openBranchAppointmentsModal();
    } catch (err: any) {
      setError(err?.message || 'Failed to save appointment schedule');
    } finally {
      setIsMutating(false);
    }
  };

  const handleAdminCheckIn = async (apptId: string) => {
    setIsMutating(true);
    setError(null);
    try {
      await api.post(`/appointments/${apptId}/check-in`, {});
      await openBranchAppointmentsModal();
    } catch (err: any) {
      setError(err?.message || 'Failed to check in appointment');
    } finally {
      setIsMutating(false);
    }
  };

  const handleAdminCancelAppt = async (apptId: string) => {
    setIsMutating(true);
    setError(null);
    try {
      await api.post(`/appointments/${apptId}/cancel`, { reason: 'Cancelled by administrator' });
      await openBranchAppointmentsModal();
    } catch (err: any) {
      setError(err?.message || 'Failed to cancel appointment');
    } finally {
      setIsMutating(false);
    }
  };

  const loadBranchCatalog = useCallback(async (branch: Branch) => {
    setActiveBranch(branch);
    setIsLoadingCatalog(true);
    try {
      const deptRes = await api.get<Department[]>(`/departments/branch/${branch.id}?includeInactive=true`);
      const deptList = deptRes.success && deptRes.data ? deptRes.data : [];
      setDepartments(deptList);

      const svcMap: Record<string, Service[]> = {};
      await Promise.all(
        deptList.map(async (d) => {
          const sRes = await api.get<Service[]>(`/departments/${d.id}/services?includeInactive=true`);
          svcMap[d.id] = sRes.success && sRes.data ? sRes.data : [];
        })
      );
      setServicesByDept(svcMap);
    } catch (err: any) {
      setError(err?.message || 'Failed to load branch departments and services');
    } finally {
      setIsLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    if (branches.length > 0) {
      const current = activeBranch ? branches.find((b) => b.id === activeBranch.id) : null;
      if (!current) {
        loadBranchCatalog(branches[0]);
      } else {
        setActiveBranch(current);
      }
    } else {
      setActiveBranch(null);
      setDepartments([]);
      setServicesByDept({});
    }
  }, [branches, loadBranchCatalog]);

  const openCreateBranch = () => {
    setEditingBranch(null);
    setBranchForm({
      name: '',
      code: '',
      addressLine1: '',
      city: '',
      state: '',
      postalCode: '560001',
      phone: '',
      email: '',
    });
    setIsBranchModalOpen(true);
  };

  const openEditBranch = (branch: Branch) => {
    setEditingBranch(branch);
    setBranchForm({
      name: branch.name,
      code: branch.code,
      addressLine1: branch.address_line1,
      city: branch.city,
      state: branch.state,
      postalCode: branch.postal_code,
      phone: branch.phone || '',
      email: branch.email || '',
    });
    setIsBranchModalOpen(true);
  };

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrgId) {
      setError('Select or create an organization first.');
      return;
    }
    setIsMutating(true);
    setError(null);
    try {
      const payload = {
        name: branchForm.name.trim(),
        code: branchForm.code.trim().toUpperCase(),
        addressLine1: branchForm.addressLine1.trim(),
        city: branchForm.city.trim(),
        state: branchForm.state.trim(),
        postalCode: branchForm.postalCode.trim(),
        phone: branchForm.phone.trim() || null,
        email: branchForm.email.trim() || null,
      };
      if (editingBranch) {
        await api.patch(`/branches/${editingBranch.id}`, payload);
      } else {
        await api.post('/branches', { ...payload, organizationId: selectedOrgId });
      }
      setIsBranchModalOpen(false);
      await reloadBranches();
    } catch (err: any) {
      setError(err?.message || 'Failed to save branch');
    } finally {
      setIsMutating(false);
    }
  };

  const toggleBranchStatus = async (branch: Branch) => {
    setIsMutating(true);
    setError(null);
    try {
      await api.patch(`/branches/${branch.id}`, { isActive: !branch.is_active });
      await reloadBranches();
    } catch (err: any) {
      setError(err?.message || 'Failed to update branch status');
    } finally {
      setIsMutating(false);
    }
  };

  const handleDeleteBranch = async (branch: Branch) => {
    if (!window.confirm(`Permanently delete branch "${branch.name}"? This is only allowed if no active tickets or appointments exist.`)) {
      return;
    }
    setIsMutating(true);
    setError(null);
    try {
      await api.delete(`/branches/${branch.id}?permanent=true`);
      await reloadBranches();
    } catch (err: any) {
      setError(err?.message || 'Failed to delete branch');
    } finally {
      setIsMutating(false);
    }
  };

  const openCreateDept = () => {
    setEditingDept(null);
    setDeptForm({ name: '', code: '', description: '' });
    setIsDeptModalOpen(true);
  };

  const openEditDept = (dept: Department) => {
    setEditingDept(dept);
    setDeptForm({
      name: dept.name,
      code: dept.code,
      description: dept.description || '',
    });
    setIsDeptModalOpen(true);
  };

  const handleSaveDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBranch || !selectedOrgId) return;
    setIsMutating(true);
    setError(null);
    try {
      if (editingDept) {
        await api.patch(`/departments/${editingDept.id}`, {
          name: deptForm.name.trim(),
          code: deptForm.code.trim().toUpperCase(),
          description: deptForm.description.trim() || null,
        });
      } else {
        await api.post('/departments', {
          organizationId: selectedOrgId,
          branchId: activeBranch.id,
          name: deptForm.name.trim(),
          code: deptForm.code.trim().toUpperCase(),
          description: deptForm.description.trim() || null,
        });
      }
      setIsDeptModalOpen(false);
      await loadBranchCatalog(activeBranch);
    } catch (err: any) {
      setError(err?.message || 'Failed to save department');
    } finally {
      setIsMutating(false);
    }
  };

  const toggleDeptStatus = async (dept: Department) => {
    if (!activeBranch) return;
    setIsMutating(true);
    setError(null);
    try {
      await api.patch(`/departments/${dept.id}`, { isActive: !dept.is_active });
      await loadBranchCatalog(activeBranch);
    } catch (err: any) {
      setError(err?.message || 'Failed to update department status');
    } finally {
      setIsMutating(false);
    }
  };

  const handleDeleteDept = async (dept: Department) => {
    if (!activeBranch) return;
    if (!window.confirm(`Delete department "${dept.name}"?`)) return;
    setIsMutating(true);
    setError(null);
    try {
      await api.delete(`/departments/${dept.id}`);
      await loadBranchCatalog(activeBranch);
    } catch (err: any) {
      setError(err?.message || 'Failed to delete department');
    } finally {
      setIsMutating(false);
    }
  };

  const openCreateService = (defaultDeptId?: string) => {
    setEditingSvc(null);
    setSvcForm({
      departmentId: defaultDeptId || departments[0]?.id || '',
      name: '',
      code: '',
      prefix: 'A',
      estimatedDurationMinutes: '15',
    });
    setIsSvcModalOpen(true);
  };

  const openEditService = (svc: Service) => {
    setEditingSvc(svc);
    setSvcForm({
      departmentId: svc.department_id,
      name: svc.name,
      code: svc.code,
      prefix: svc.prefix,
      estimatedDurationMinutes: String(svc.estimated_duration_minutes || 15),
    });
    setIsSvcModalOpen(true);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrgId || !svcForm.departmentId || !activeBranch) return;
    setIsMutating(true);
    setError(null);
    try {
      const payload = {
        departmentId: svcForm.departmentId,
        name: svcForm.name.trim(),
        code: svcForm.code.trim().toUpperCase(),
        prefix: svcForm.prefix.trim().toUpperCase(),
        estimatedDurationMinutes: parseInt(svcForm.estimatedDurationMinutes, 10) || 15,
      };
      if (editingSvc) {
        await api.patch(`/departments/services/${editingSvc.id}`, payload);
      } else {
        await api.post('/departments/services', {
          ...payload,
          organizationId: selectedOrgId,
        });
      }
      setIsSvcModalOpen(false);
      await loadBranchCatalog(activeBranch);
    } catch (err: any) {
      setError(err?.message || 'Failed to save service');
    } finally {
      setIsMutating(false);
    }
  };

  const toggleServiceStatus = async (svc: Service) => {
    if (!activeBranch) return;
    setIsMutating(true);
    setError(null);
    try {
      await api.patch(`/departments/services/${svc.id}`, { isActive: !svc.is_active });
      await loadBranchCatalog(activeBranch);
    } catch (err: any) {
      setError(err?.message || 'Failed to update service status');
    } finally {
      setIsMutating(false);
    }
  };

  const handleDeleteService = async (svc: Service) => {
    if (!activeBranch) return;
    if (!window.confirm(`Delete service "${svc.name}"?`)) return;
    setIsMutating(true);
    setError(null);
    try {
      await api.delete(`/departments/services/${svc.id}`);
      await loadBranchCatalog(activeBranch);
    } catch (err: any) {
      setError(err?.message || 'Failed to delete service');
    } finally {
      setIsMutating(false);
    }
  };

  const filteredBranches = branches.filter((b) => {
    const q = branchSearch.trim().toLowerCase();
    const matchesQuery =
      !q ||
      b.name.toLowerCase().includes(q) ||
      b.code.toLowerCase().includes(q) ||
      b.city.toLowerCase().includes(q);
    const matchesStatus =
      branchStatusFilter === 'ALL' ||
      (branchStatusFilter === 'ACTIVE' && b.is_active) ||
      (branchStatusFilter === 'INACTIVE' && !b.is_active);
    return matchesQuery && matchesStatus;
  });

  const filteredDepartments = departments.filter((dept) => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return true;
    const deptMatch = dept.name.toLowerCase().includes(q) || dept.code.toLowerCase().includes(q);
    const svcMatch = (servicesByDept[dept.id] || []).some(
      (s) => s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)
    );
    return deptMatch || svcMatch;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Branches, Departments & Services
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Configure service locations and the departments/services available for customer booking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSuperAdmin && organizations.length > 0 && (
            <div className="w-48">
              <Select
                value={selectedOrgId}
                onChange={(e) => setSelectedOrgId(e.target.value)}
                options={organizations.map((o) => ({ label: o.name, value: o.id }))}
              />
            </div>
          )}
          <Button variant="outline" size="sm" onClick={reloadBranches} disabled={isLoadingScope || isMutating}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isLoadingScope ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button size="sm" onClick={openCreateBranch} disabled={!selectedOrgId || isMutating}>
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            New Branch
          </Button>
        </div>
      </div>

      {(error || scopeError) && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error || scopeError}</span>
        </div>
      )}

      {!selectedOrgId && !isLoadingScope ? (
        <Card className="border-dashed border-border">
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Create an organization under <strong>Organizations</strong> before adding branches.
          </CardContent>
        </Card>
      ) : branches.length === 0 ? (
        <Card className="border-dashed border-border">
          <CardContent className="py-10 text-center space-y-2">
            <GitBranch className="mx-auto h-7 w-7 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">No branches created yet</p>
            <p className="text-xs text-muted-foreground">
              Add your first hospital or branch location to configure departments and services.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Branches List */}
          <div className="lg:col-span-5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="sm:col-span-2 relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search branches..."
                  value={branchSearch}
                  onChange={(e) => setBranchSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Select
                value={branchStatusFilter}
                onChange={(e) => setBranchStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
                options={[
                  { label: 'All', value: 'ALL' },
                  { label: 'Active', value: 'ACTIVE' },
                  { label: 'Inactive', value: 'INACTIVE' },
                ]}
              />
            </div>

            {filteredBranches.length === 0 ? (
              <Card className="border-dashed border-border">
                <CardContent className="py-6 text-center text-xs text-muted-foreground">
                  No branches match your search/filter.
                </CardContent>
              </Card>
            ) : (
              filteredBranches.map((branch) => {
                const isSelected = activeBranch?.id === branch.id;
                return (
                  <Card
                    key={branch.id}
                    onClick={() => loadBranchCatalog(branch)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/40'
                    }`}
                  >
                    <CardContent className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-sm text-foreground">{branch.name}</div>
                          <div className="text-xs font-mono text-muted-foreground">{branch.code}</div>
                        </div>
                        <Badge variant={branch.is_active ? 'success' : 'outline'}>
                          {branch.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{branch.address_line1}, {branch.city}</span>
                      </div>
                      {branch.phone && (
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Phone className="h-3.5 w-3.5 shrink-0" />
                          <span>{branch.phone}</span>
                        </div>
                      )}
                      <div className="pt-2 flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={isMutating}
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditBranch(branch);
                          }}
                        >
                          <Pencil className="mr-1 h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={isMutating}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleBranchStatus(branch);
                          }}
                        >
                          <Power className="mr-1 h-3.5 w-3.5" />
                          {branch.is_active ? 'Deactivate' : 'Activate'}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          disabled={isMutating}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteBranch(branch);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>

          {/* Departments & Services for Active Branch */}
          <div className="lg:col-span-7">
            {activeBranch && (
              <Card className="border-border">
                <CardHeader className="pb-3 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base font-semibold">
                      {activeBranch.name} — Departments & Services
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Manage service lines offered at this branch
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={openBranchAppointmentsModal} disabled={isMutating}>
                      <CalendarClock className="mr-1 h-3.5 w-3.5" />
                      Appointments
                    </Button>
                    <Button variant="outline" size="sm" onClick={openCreateDept} disabled={isMutating}>
                      <Plus className="mr-1 h-3.5 w-3.5" />
                      Department
                    </Button>
                    <Button
                      size="sm"
                      disabled={departments.length === 0 || isMutating}
                      onClick={() => openCreateService()}
                    >
                      <Plus className="mr-1 h-3.5 w-3.5" />
                      Service
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="pt-4 space-y-4">
                  {departments.length > 0 && (
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder="Filter departments or services..."
                        value={catalogSearch}
                        onChange={(e) => setCatalogSearch(e.target.value)}
                        className="pl-9"
                      />
                    </div>
                  )}

                  {isLoadingCatalog ? (
                    <div className="flex items-center justify-center py-8 text-xs text-muted-foreground gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Loading departments and services...
                    </div>
                  ) : departments.length === 0 ? (
                    <div className="rounded-md border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
                      <Layers className="mx-auto h-6 w-6 mb-2" />
                      No departments yet. Add a department first, then add services under it.
                    </div>
                  ) : filteredDepartments.length === 0 ? (
                    <div className="rounded-md border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
                      No departments or services match "{catalogSearch}".
                    </div>
                  ) : (
                    filteredDepartments.map((dept) => {
                      const deptServices = servicesByDept[dept.id] || [];
                      return (
                        <div key={dept.id} className="rounded-md border border-border p-3.5 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-foreground">{dept.name}</span>
                              <span className="text-xs font-mono text-muted-foreground">({dept.code})</span>
                              <Badge variant={dept.is_active ? 'success' : 'outline'} className="text-[10px]">
                                {dept.is_active ? 'Active' : 'Inactive'}
                              </Badge>
                            </div>
                            <div className="flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={isMutating}
                                onClick={() => openCreateService(dept.id)}
                                title="Add service to this department"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={isMutating}
                                onClick={() => openEditDept(dept)}
                                title="Edit department"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={isMutating}
                                onClick={() => toggleDeptStatus(dept)}
                                title={dept.is_active ? 'Deactivate department' : 'Activate department'}
                              >
                                <Power className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:text-destructive"
                                disabled={isMutating}
                                onClick={() => handleDeleteDept(dept)}
                                title="Delete department"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>

                          {deptServices.length === 0 ? (
                            <p className="text-xs text-muted-foreground">No services added to this department.</p>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {deptServices.map((svc) => (
                                <div key={svc.id} className="rounded border border-border bg-muted/40 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-medium text-foreground truncate">{svc.name}</span>
                                      {!svc.is_active && (
                                        <Badge variant="outline" className="text-[9px]">Inactive</Badge>
                                      )}
                                    </div>
                                    <div className="text-muted-foreground tabular-nums">
                                      Prefix: {svc.prefix} · ~{svc.estimated_duration_minutes}m · {svc.code}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      disabled={isMutating}
                                      onClick={() => openEditService(svc)}
                                      className="p-1 text-muted-foreground hover:text-foreground"
                                      title="Edit service"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isMutating}
                                      onClick={() => toggleServiceStatus(svc)}
                                      className="p-1 text-muted-foreground hover:text-foreground"
                                      title={svc.is_active ? 'Deactivate service' : 'Activate service'}
                                    >
                                      <Power className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isMutating}
                                      onClick={() => handleDeleteService(svc)}
                                      className="p-1 text-destructive/80 hover:text-destructive"
                                      title="Delete service"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* Create / Edit Branch Modal */}
      <Modal
        isOpen={isBranchModalOpen}
        onClose={() => setIsBranchModalOpen(false)}
        title={editingBranch ? 'Edit Branch' : 'Create Branch'}
      >
        <form onSubmit={handleSaveBranch} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Branch Name" value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} required />
            <Input label="Code" placeholder="DWTN" value={branchForm.code} onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value })} required />
          </div>
          <Input label="Address Line 1" value={branchForm.addressLine1} onChange={(e) => setBranchForm({ ...branchForm, addressLine1: e.target.value })} required />
          <div className="grid grid-cols-3 gap-3">
            <Input label="City" value={branchForm.city} onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })} required />
            <Input label="State" value={branchForm.state} onChange={(e) => setBranchForm({ ...branchForm, state: e.target.value })} required />
            <Input label="Postal Code" value={branchForm.postalCode} onChange={(e) => setBranchForm({ ...branchForm, postalCode: e.target.value })} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Phone" value={branchForm.phone} onChange={(e) => setBranchForm({ ...branchForm, phone: e.target.value })} />
            <Input label="Email" type="email" value={branchForm.email} onChange={(e) => setBranchForm({ ...branchForm, email: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setIsBranchModalOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" isLoading={isMutating}>
              {editingBranch ? 'Save Branch' : 'Create Branch'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create / Edit Department Modal */}
      <Modal
        isOpen={isDeptModalOpen}
        onClose={() => setIsDeptModalOpen(false)}
        title={editingDept ? 'Edit Department' : 'Add Department'}
      >
        <form onSubmit={handleSaveDept} className="space-y-3">
          <Input label="Department Name" placeholder="Cardiology / Billing" value={deptForm.name} onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })} required />
          <Input label="Code" placeholder="CARD" value={deptForm.code} onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })} required />
          <Input label="Description" value={deptForm.description} onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setIsDeptModalOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" isLoading={isMutating}>
              {editingDept ? 'Save Department' : 'Create Department'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create / Edit Service Modal */}
      <Modal
        isOpen={isSvcModalOpen}
        onClose={() => setIsSvcModalOpen(false)}
        title={editingSvc ? 'Edit Service' : 'Add Service'}
      >
        <form onSubmit={handleSaveService} className="space-y-3">
          <Select
            label="Department"
            value={svcForm.departmentId}
            onChange={(e) => setSvcForm({ ...svcForm, departmentId: e.target.value })}
            options={departments.map((d) => ({ label: d.name, value: d.id }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Service Name" placeholder="General Consultation" value={svcForm.name} onChange={(e) => setSvcForm({ ...svcForm, name: e.target.value })} required />
            <Input label="Code" placeholder="CONS" value={svcForm.code} onChange={(e) => setSvcForm({ ...svcForm, code: e.target.value })} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Token Prefix" maxLength={5} placeholder="A" value={svcForm.prefix} onChange={(e) => setSvcForm({ ...svcForm, prefix: e.target.value })} required />
            <Input label="Avg Duration (min)" type="number" min="1" max="480" value={svcForm.estimatedDurationMinutes} onChange={(e) => setSvcForm({ ...svcForm, estimatedDurationMinutes: e.target.value })} required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setIsSvcModalOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" isLoading={isMutating}>
              {editingSvc ? 'Save Service' : 'Create Service'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Branch Appointments & Schedule Modal */}
      <Modal
        isOpen={isApptModalOpen}
        onClose={() => setIsApptModalOpen(false)}
        title={`${activeBranch?.name || 'Branch'} — Appointments & Schedule`}
      >
        <div className="space-y-4">
          <div className="flex gap-2 border-b border-border pb-2">
            <Button
              type="button"
              size="sm"
              variant={apptTab === 'bookings' ? 'primary' : 'outline'}
              onClick={() => setApptTab('bookings')}
            >
              Bookings ({branchAppts.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={apptTab === 'schedule' ? 'primary' : 'outline'}
              onClick={() => setApptTab('schedule')}
            >
              Availability & Capacity
            </Button>
          </div>

          {isLoadingAppts ? (
            <div className="py-6 text-center text-xs text-muted-foreground">Loading...</div>
          ) : apptTab === 'bookings' ? (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {branchAppts.length === 0 ? (
                <div className="py-6 text-center text-xs text-muted-foreground">
                  No appointments scheduled for this branch.
                </div>
              ) : (
                branchAppts.map((a) => (
                  <div key={a.id} className="rounded border border-border p-3 text-xs flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-foreground">
                        {a.customers?.full_name || 'Customer'} · {a.services?.name}
                      </div>
                      <div className="text-muted-foreground tabular-nums">
                        {a.appointment_date} · {String(a.start_time).slice(0, 5)} · {a.status}
                      </div>
                    </div>
                    {a.status === 'CONFIRMED' && (
                      <div className="flex items-center gap-1">
                        <Button size="sm" variant="outline" disabled={isMutating} onClick={() => handleAdminCheckIn(a.id)}>
                          <CheckCircle2 className="mr-1 h-3 w-3" /> Check In
                        </Button>
                        <Button size="sm" variant="ghost" disabled={isMutating} onClick={() => handleAdminCancelAppt(a.id)}>
                          <XCircle className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : (
            <form onSubmit={handleSaveApptConfig} className="space-y-3">
              <label className="flex items-center gap-2 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={apptConfig.allowAppointments}
                  onChange={(e) => setApptConfig({ ...apptConfig, allowAppointments: e.target.checked })}
                />
                Allow Appointment Bookings
              </label>
              <div className="grid grid-cols-3 gap-3">
                <Input
                  label="Timezone"
                  value={apptConfig.timezone}
                  onChange={(e) => setApptConfig({ ...apptConfig, timezone: e.target.value })}
                />
                <Input
                  label="Slot Capacity"
                  type="number"
                  min={1}
                  max={100}
                  value={String(apptConfig.defaultSlotCapacity)}
                  onChange={(e) => setApptConfig({ ...apptConfig, defaultSlotCapacity: parseInt(e.target.value, 10) || 1 })}
                />
                <Input
                  label="Daily Capacity"
                  type="number"
                  min={1}
                  value={String(apptConfig.maxCapacity)}
                  onChange={(e) => setApptConfig({ ...apptConfig, maxCapacity: parseInt(e.target.value, 10) || 500 })}
                />
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {apptConfig.operatingHours.map((dayRow, idx) => (
                  <div key={dayRow.day} className="grid grid-cols-4 gap-2 items-center text-xs">
                    <label className="flex items-center gap-1.5 font-medium">
                      <input
                        type="checkbox"
                        checked={dayRow.is_open}
                        onChange={(e) => {
                          const next = [...apptConfig.operatingHours];
                          next[idx] = { ...dayRow, is_open: e.target.checked };
                          setApptConfig({ ...apptConfig, operatingHours: next });
                        }}
                      />
                      {dayRow.day.slice(0, 3)}
                    </label>
                    <Input
                      type="time"
                      value={dayRow.open_time}
                      disabled={!dayRow.is_open}
                      onChange={(e) => {
                        const next = [...apptConfig.operatingHours];
                        next[idx] = { ...dayRow, open_time: e.target.value };
                        setApptConfig({ ...apptConfig, operatingHours: next });
                      }}
                    />
                    <Input
                      type="time"
                      value={dayRow.close_time}
                      disabled={!dayRow.is_open}
                      onChange={(e) => {
                        const next = [...apptConfig.operatingHours];
                        next[idx] = { ...dayRow, close_time: e.target.value };
                        setApptConfig({ ...apptConfig, operatingHours: next });
                      }}
                    />
                  </div>
                ))}
              </div>
              <div className="flex justify-end pt-2">
                <Button type="submit" size="sm" isLoading={isMutating}>
                  Save Schedule & Capacity
                </Button>
              </div>
            </form>
          )}
        </div>
      </Modal>
    </div>
  );
}
