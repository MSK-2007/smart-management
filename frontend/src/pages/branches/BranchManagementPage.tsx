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
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDeptModalOpen, setIsDeptModalOpen] = useState(false);
  const [isSvcModalOpen, setIsSvcModalOpen] = useState(false);
  const [activeBranch, setActiveBranch] = useState<Branch | null>(null);

  // Departments & Services for selected branch
  const [departments, setDepartments] = useState<Department[]>([]);
  const [servicesByDept, setServicesByDept] = useState<Record<string, Service[]>>({});

  const [formData, setFormData] = useState({
    name: '',
    code: '',
    addressLine1: '',
    city: '',
    state: '',
    postalCode: '560001',
    phone: '',
    email: '',
  });

  const [deptForm, setDeptForm] = useState({ name: '', code: '', description: '' });
  const [svcForm, setSvcForm] = useState({
    departmentId: '',
    name: '',
    code: '',
    prefix: 'A',
    estimatedDurationMinutes: '15',
  });

  const loadBranchCatalog = useCallback(async (branch: Branch) => {
    setActiveBranch(branch);
    try {
      const deptRes = await api.get<Department[]>(`/departments/branch/${branch.id}`);
      const deptList = deptRes.success && deptRes.data ? deptRes.data : [];
      setDepartments(deptList);

      const svcMap: Record<string, Service[]> = {};
      await Promise.all(
        deptList.map(async (d) => {
          const sRes = await api.get<Service[]>(`/departments/${d.id}/services`);
          svcMap[d.id] = sRes.success && sRes.data ? sRes.data : [];
        })
      );
      setServicesByDept(svcMap);
    } catch (err: any) {
      setError(err?.message || 'Failed to load branch departments and services');
    }
  }, []);

  useEffect(() => {
    if (branches.length > 0 && (!activeBranch || !branches.some((b) => b.id === activeBranch.id))) {
      loadBranchCatalog(branches[0]);
    } else if (branches.length === 0) {
      setActiveBranch(null);
      setDepartments([]);
      setServicesByDept({});
    }
  }, [branches, activeBranch, loadBranchCatalog]);

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrgId) {
      setError('Select or create an organization first.');
      return;
    }
    setError(null);
    try {
      const res = await api.post<Branch>('/branches', {
        organizationId: selectedOrgId,
        name: formData.name,
        code: formData.code.toUpperCase(),
        addressLine1: formData.addressLine1,
        city: formData.city,
        state: formData.state,
        postalCode: formData.postalCode,
        phone: formData.phone || null,
        email: formData.email || null,
      });
      if (res.success) {
        setIsModalOpen(false);
        setFormData({ name: '', code: '', addressLine1: '', city: '', state: '', postalCode: '560001', phone: '', email: '' });
        await reloadBranches();
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to create branch');
    }
  };

  const toggleBranchStatus = async (branch: Branch) => {
    setError(null);
    try {
      if (branch.is_active) {
        await api.delete(`/branches/${branch.id}`);
      } else {
        await api.patch(`/branches/${branch.id}`, { isActive: true });
      }
      await reloadBranches();
    } catch (err: any) {
      setError(err?.message || 'Failed to update branch status');
    }
  };

  const handleCreateDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBranch || !selectedOrgId) return;
    setError(null);
    try {
      await api.post('/departments', {
        organizationId: selectedOrgId,
        branchId: activeBranch.id,
        name: deptForm.name,
        code: deptForm.code.toUpperCase(),
        description: deptForm.description || null,
      });
      setIsDeptModalOpen(false);
      setDeptForm({ name: '', code: '', description: '' });
      await loadBranchCatalog(activeBranch);
    } catch (err: any) {
      setError(err?.message || 'Failed to create department');
    }
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrgId || !svcForm.departmentId || !activeBranch) return;
    setError(null);
    try {
      await api.post('/departments/services', {
        organizationId: selectedOrgId,
        departmentId: svcForm.departmentId,
        name: svcForm.name,
        code: svcForm.code.toUpperCase(),
        prefix: svcForm.prefix.toUpperCase(),
        estimatedDurationMinutes: parseInt(svcForm.estimatedDurationMinutes, 10) || 15,
      });
      setIsSvcModalOpen(false);
      setSvcForm({ departmentId: '', name: '', code: '', prefix: 'A', estimatedDurationMinutes: '15' });
      await loadBranchCatalog(activeBranch);
    } catch (err: any) {
      setError(err?.message || 'Failed to create service');
    }
  };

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
          <Button variant="outline" size="sm" onClick={reloadBranches} disabled={isLoadingScope}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isLoadingScope ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button size="sm" onClick={() => setIsModalOpen(true)} disabled={!selectedOrgId}>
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
            <p className="text-xs text-muted-foreground">Add your first hospital or branch location to configure departments and services.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Branches List */}
          <div className="lg:col-span-5 space-y-3">
            {branches.map((branch) => {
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
                    <div className="pt-2 flex justify-end">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleBranchStatus(branch);
                        }}
                      >
                        <Power className="mr-1 h-3.5 w-3.5" />
                        {branch.is_active ? 'Deactivate' : 'Activate'}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Departments & Services for Active Branch */}
          <div className="lg:col-span-7">
            {activeBranch && (
              <Card className="border-border">
                <CardHeader className="pb-3 border-b border-border flex flex-row items-center justify-between">
                  <div>
                    <CardTitle className="text-base font-semibold">
                      {activeBranch.name} — Departments & Services
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Manage service lines offered at this branch
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => setIsDeptModalOpen(true)}>
                      <Plus className="mr-1 h-3.5 w-3.5" />
                      Department
                    </Button>
                    <Button
                      size="sm"
                      disabled={departments.length === 0}
                      onClick={() => {
                        setSvcForm((s) => ({ ...s, departmentId: departments[0]?.id || '' }));
                        setIsSvcModalOpen(true);
                      }}
                    >
                      <Plus className="mr-1 h-3.5 w-3.5" />
                      Service
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="pt-4 space-y-4">
                  {departments.length === 0 ? (
                    <div className="rounded-md border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
                      <Layers className="mx-auto h-6 w-6 mb-2" />
                      No departments yet. Add a department first, then add services under it.
                    </div>
                  ) : (
                    departments.map((dept) => {
                      const deptServices = servicesByDept[dept.id] || [];
                      return (
                        <div key={dept.id} className="rounded-md border border-border p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <div>
                              <span className="text-sm font-semibold text-foreground">{dept.name}</span>
                              <span className="ml-2 text-xs font-mono text-muted-foreground">({dept.code})</span>
                            </div>
                            <Badge variant="outline" className="text-[11px]">
                              {deptServices.length} service(s)
                            </Badge>
                          </div>
                          {deptServices.length === 0 ? (
                            <p className="text-xs text-muted-foreground">No services added to this department.</p>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {deptServices.map((svc) => (
                                <div key={svc.id} className="rounded border border-border bg-muted/40 px-3 py-2 flex items-center justify-between text-xs">
                                  <div>
                                    <div className="font-medium text-foreground">{svc.name}</div>
                                    <div className="text-muted-foreground tabular-nums">
                                      Prefix: {svc.prefix} · ~{svc.estimated_duration_minutes}m
                                    </div>
                                  </div>
                                  <Badge variant="outline" className="font-mono text-[10px]">{svc.code}</Badge>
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

      {/* New Branch Modal */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Create Branch">
        <form onSubmit={handleCreateBranch} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Branch Name" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} required />
            <Input label="Code" placeholder="DWTN" value={formData.code} onChange={(e) => setFormData({ ...formData, code: e.target.value })} required />
          </div>
          <Input label="Address Line 1" value={formData.addressLine1} onChange={(e) => setFormData({ ...formData, addressLine1: e.target.value })} required />
          <div className="grid grid-cols-3 gap-3">
            <Input label="City" value={formData.city} onChange={(e) => setFormData({ ...formData, city: e.target.value })} required />
            <Input label="State" value={formData.state} onChange={(e) => setFormData({ ...formData, state: e.target.value })} required />
            <Input label="Postal Code" value={formData.postalCode} onChange={(e) => setFormData({ ...formData, postalCode: e.target.value })} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Phone" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} />
            <Input label="Email" type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setIsModalOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm">Create Branch</Button>
          </div>
        </form>
      </Modal>

      {/* New Department Modal */}
      <Modal isOpen={isDeptModalOpen} onClose={() => setIsDeptModalOpen(false)} title="Add Department">
        <form onSubmit={handleCreateDept} className="space-y-3">
          <Input label="Department Name" placeholder="Cardiology / Billing" value={deptForm.name} onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })} required />
          <Input label="Code" placeholder="CARD" value={deptForm.code} onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })} required />
          <Input label="Description" value={deptForm.description} onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setIsDeptModalOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm">Create Department</Button>
          </div>
        </form>
      </Modal>

      {/* New Service Modal */}
      <Modal isOpen={isSvcModalOpen} onClose={() => setIsSvcModalOpen(false)} title="Add Service">
        <form onSubmit={handleCreateService} className="space-y-3">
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
            <Input label="Token Prefix" maxLength={3} placeholder="A" value={svcForm.prefix} onChange={(e) => setSvcForm({ ...svcForm, prefix: e.target.value })} required />
            <Input label="Avg Duration (min)" type="number" min="1" value={svcForm.estimatedDurationMinutes} onChange={(e) => setSvcForm({ ...svcForm, estimatedDurationMinutes: e.target.value })} required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setIsSvcModalOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm">Create Service</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
