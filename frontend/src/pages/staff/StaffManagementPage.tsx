import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Plus,
  MonitorCheck,
  Search,
  RefreshCw,
  AlertCircle,
  Pencil,
  Power,
} from 'lucide-react';
import { Card } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { Badge } from '../../components/ui/Badge.js';
import { Modal } from '../../components/ui/Modal.js';
import { Input } from '../../components/ui/Input.js';
import { Select } from '../../components/ui/Select.js';
import { UserRole, StaffStatus, Staff, Counter, Department } from '@smart-queue/shared';
import { api } from '../../lib/api.js';
import { useAuth } from '../../context/AuthContext.js';
import { useOrgBranchScope } from '../../hooks/useOrgBranchScope.js';

type StaffRow = Staff & {
  profiles?: any;
  branches?: { id: string; name: string; code: string } | null;
  departments?: { id: string; name: string } | null;
  staff_assignments?: Array<{
    id: string;
    is_active: boolean;
    counters?: { id: string; name: string; number: string } | null;
  }>;
};

export function StaffManagementPage() {
  const { user } = useAuth();
  const {
    organizations,
    selectedOrgId,
    setSelectedOrgId,
    branches,
    selectedBranchId,
    setSelectedBranchId,
    isLoadingScope,
    scopeError,
    isSuperAdmin,
  } = useOrgBranchScope();

  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [branchFilter, setBranchFilter] = useState<string>('ALL');

  const [staffList, setStaffList] = useState<StaffRow[]>([]);
  const [modalDepartments, setModalDepartments] = useState<Department[]>([]);
  const [assignCounters, setAssignCounters] = useState<Counter[]>([]);

  const [isLoading, setIsLoading] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffRow | null>(null);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState<StaffRow | null>(null);
  const [selectedCounterId, setSelectedCounterId] = useState('');

  const orgId = selectedOrgId;
  const branchId = selectedBranchId;
  const isBranchManager = user?.role === UserRole.BRANCH_MANAGER;

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    password: '',
    employeeId: '',
    role: UserRole.STAFF as UserRole,
    branchId: '',
    departmentId: '',
  });

  const fetchStaff = useCallback(async () => {
    if (!orgId) {
      setStaffList([]);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const response = await api.get<StaffRow[]>(`/staff/organization/${orgId}`);
      if (response.success && response.data) {
        setStaffList(response.data);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to fetch staff members');
    } finally {
      setIsLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    fetchStaff();
  }, [fetchStaff]);

  useEffect(() => {
    if (!formData.branchId) {
      setModalDepartments([]);
      return;
    }
    api
      .get<Department[]>(`/departments/branch/${formData.branchId}?includeInactive=true`)
      .then((res) => {
        if (res.success && res.data) setModalDepartments(res.data);
      })
      .catch(() => setModalDepartments([]));
  }, [formData.branchId]);

  const openAddStaffModal = () => {
    setEditingStaff(null);
    setFormData({
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      password: '',
      employeeId: '',
      role: UserRole.STAFF,
      branchId: branchId || branches[0]?.id || '',
      departmentId: '',
    });
    setIsStaffModalOpen(true);
  };

  const openEditStaffModal = (staff: StaffRow) => {
    const prof = staff.profiles || staff.profile;
    setEditingStaff(staff);
    setFormData({
      firstName: prof?.first_name || '',
      lastName: prof?.last_name || '',
      phone: prof?.phone || '',
      email: prof?.email || '',
      password: '',
      employeeId: staff.employee_id,
      role: staff.role,
      branchId: staff.branch_id,
      departmentId: staff.department_id || '',
    });
    setIsStaffModalOpen(true);
  };

  const openAssignCounterModal = async (staff: StaffRow) => {
    setSelectedStaff(staff);
    const activeAssignment = staff.staff_assignments?.find((a) => a.is_active);
    setSelectedCounterId(activeAssignment?.counters?.id || '');
    setIsAssignModalOpen(true);
    try {
      const res = await api.get<Counter[]>(`/counters/branch/${staff.branch_id}`);
      if (res.success && res.data) {
        setAssignCounters(res.data.filter((c) => c.is_active));
      } else {
        setAssignCounters([]);
      }
    } catch {
      setAssignCounters([]);
    }
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsMutating(true);
    setError(null);
    try {
      if (editingStaff) {
        await api.patch(`/staff/${editingStaff.id}`, {
          firstName: formData.firstName.trim(),
          lastName: formData.lastName.trim(),
          phone: formData.phone.trim() || null,
          employeeId: formData.employeeId.trim(),
          role: formData.role,
          branchId: formData.branchId,
          departmentId: formData.departmentId || null,
        });
      } else {
        await api.post<StaffRow>('/staff', {
          organizationId: orgId,
          branchId: formData.branchId || branchId,
          departmentId: formData.departmentId || null,
          firstName: formData.firstName.trim(),
          lastName: formData.lastName.trim(),
          email: formData.email.trim(),
          phone: formData.phone.trim() || null,
          password: formData.password,
          employeeId: formData.employeeId.trim(),
          role: formData.role,
        });
      }
      setIsStaffModalOpen(false);
      await fetchStaff();
    } catch (err: any) {
      setError(err?.message || 'Failed to save staff member');
    } finally {
      setIsMutating(false);
    }
  };

  const handleToggleActive = async (staff: StaffRow) => {
    const prof = staff.profiles || staff.profile;
    const currentlyActive = (prof?.is_active ?? true) && staff.status === StaffStatus.ACTIVE;
    setIsMutating(true);
    setError(null);
    try {
      await api.patch(`/staff/${staff.id}`, {
        isActive: !currentlyActive,
        status: !currentlyActive ? StaffStatus.ACTIVE : StaffStatus.INACTIVE,
      });
      await fetchStaff();
    } catch (err: any) {
      setError(err?.message || 'Failed to update staff status');
    } finally {
      setIsMutating(false);
    }
  };

  const handleAssignCounter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaff || !selectedCounterId) return;
    setIsMutating(true);
    setError(null);
    try {
      await api.post('/staff/assign-counter', {
        staffId: selectedStaff.id,
        counterId: selectedCounterId,
      });
      setIsAssignModalOpen(false);
      await fetchStaff();
    } catch (err: any) {
      setError(err?.message || 'Failed to assign counter');
    } finally {
      setIsMutating(false);
    }
  };

  const filteredStaff = staffList.filter((s) => {
    const prof = s.profiles || s.profile;
    const fullName = `${prof?.first_name || ''} ${prof?.last_name || ''}`.toLowerCase();
    const email = (prof?.email || '').toLowerCase();
    const empId = s.employee_id.toLowerCase();
    const q = searchTerm.trim().toLowerCase();

    const matchesSearch = !q || fullName.includes(q) || email.includes(q) || empId.includes(q);
    const matchesRole = roleFilter === 'ALL' || s.role === roleFilter;
    const isActive = (prof?.is_active ?? true) && s.status === StaffStatus.ACTIVE;
    const matchesStatus =
      statusFilter === 'ALL' ||
      (statusFilter === 'ACTIVE' && isActive) ||
      (statusFilter === 'INACTIVE' && !isActive);
    const matchesBranch = branchFilter === 'ALL' || s.branch_id === branchFilter;

    return matchesSearch && matchesRole && matchesStatus && matchesBranch;
  });

  const getRoleBadge = (role: UserRole) => {
    switch (role) {
      case UserRole.SUPER_ADMIN:
        return <Badge variant="destructive">Super Admin</Badge>;
      case UserRole.ADMIN:
        return <Badge variant="default">Admin</Badge>;
      case UserRole.BRANCH_MANAGER:
        return <Badge variant="warning">Branch Manager</Badge>;
      case UserRole.STAFF:
        return <Badge variant="secondary">Staff</Badge>;
      default:
        return <Badge variant="outline">{role}</Badge>;
    }
  };

  const roleOptions = isBranchManager
    ? [{ value: UserRole.STAFF, label: 'Staff' }]
    : [
        { value: UserRole.STAFF, label: 'Staff' },
        { value: UserRole.BRANCH_MANAGER, label: 'Branch Manager' },
        { value: UserRole.ADMIN, label: 'Admin' },
      ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Users className="h-6 w-6 text-primary" />
            Staff Management
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage employee accounts, role privileges, branch assignments, and active counter bindings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSuperAdmin && organizations.length > 0 && (
            <div className="w-44">
              <Select
                value={selectedOrgId}
                onChange={(e) => setSelectedOrgId(e.target.value)}
                options={organizations.map((o) => ({ label: o.name, value: o.id }))}
              />
            </div>
          )}
          {branches.length > 0 && (
            <div className="w-44">
              <Select
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                options={branches.map((b) => ({ label: b.name, value: b.id }))}
              />
            </div>
          )}
          <Button variant="outline" size="sm" onClick={fetchStaff} disabled={isLoading || isLoadingScope || isMutating}>
            <RefreshCw className={`h-4 w-4 mr-1 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button size="sm" onClick={openAddStaffModal} disabled={!orgId || branches.length === 0 || isMutating}>
            <Plus className="mr-1.5 h-4 w-4" />
            Add Staff Member
          </Button>
        </div>
      </div>

      {scopeError && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{scopeError}</span>
        </div>
      )}

      {error && (
        <div className="rounded-lg bg-red-500/10 border border-red-500/20 p-3 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Search & Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-center">
        <div className="relative lg:col-span-2">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name, email, or employee ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          options={[
            { label: 'All Roles', value: 'ALL' },
            { label: 'Staff', value: UserRole.STAFF },
            { label: 'Branch Manager', value: UserRole.BRANCH_MANAGER },
            { label: 'Admin', value: UserRole.ADMIN },
          ]}
        />
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          options={[
            { label: 'All Statuses', value: 'ALL' },
            { label: 'Active', value: 'ACTIVE' },
            { label: 'Inactive', value: 'INACTIVE' },
          ]}
        />
        <Select
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          options={[
            { label: 'All Branches', value: 'ALL' },
            ...branches.map((b) => ({ label: b.name, value: b.id })),
          ]}
        />
      </div>

      {/* Staff Table */}
      {isLoading && staffList.length === 0 ? (
        <div className="py-12 flex flex-col items-center justify-center space-y-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-xs text-muted-foreground">Loading staff records from database...</p>
        </div>
      ) : staffList.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          <Users className="h-10 w-10 mx-auto mb-2 text-muted-foreground/50" />
          <h3 className="font-semibold text-foreground">No staff members found</h3>
          <p className="text-xs mt-1">Add staff members to your branch to assign them to service counters.</p>
          <Button className="mt-4" size="sm" onClick={openAddStaffModal} disabled={!orgId || branches.length === 0}>
            Add Staff
          </Button>
        </Card>
      ) : filteredStaff.length === 0 ? (
        <Card className="p-6 text-center text-xs text-muted-foreground">
          No staff members match your search or filters.
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-xs uppercase font-semibold text-muted-foreground border-b border-border">
                <tr>
                  <th className="px-5 py-3.5">Employee</th>
                  <th className="px-5 py-3.5">Emp ID</th>
                  <th className="px-5 py-3.5">Branch / Dept</th>
                  <th className="px-5 py-3.5">Counter</th>
                  <th className="px-5 py-3.5">Role</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredStaff.map((staff) => {
                  const prof = staff.profiles || staff.profile;
                  const isActive = (prof?.is_active ?? true) && staff.status === StaffStatus.ACTIVE;
                  const activeAssignment = staff.staff_assignments?.find((a) => a.is_active);
                  return (
                    <tr key={staff.id} className="hover:bg-muted/40 transition-colors">
                      <td className="px-5 py-4">
                        <div className="flex items-center space-x-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary font-bold text-xs border border-primary/20">
                            {prof?.first_name?.charAt(0) || 'S'}
                          </div>
                          <div>
                            <div className="font-semibold text-foreground">
                              {prof ? `${prof.first_name} ${prof.last_name}` : 'Staff Member'}
                            </div>
                            <div className="text-xs text-muted-foreground">{prof?.email || 'No email'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4 font-mono text-xs font-medium text-foreground">
                        {staff.employee_id}
                      </td>
                      <td className="px-5 py-4 text-xs">
                        <div className="font-medium text-foreground">{staff.branches?.name || 'Branch'}</div>
                        {staff.departments?.name && (
                          <div className="text-muted-foreground">{staff.departments.name}</div>
                        )}
                      </td>
                      <td className="px-5 py-4 text-xs">
                        {activeAssignment?.counters ? (
                          <Badge variant="outline" className="font-mono text-[11px]">
                            #{activeAssignment.counters.number} {activeAssignment.counters.name}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">Unassigned</span>
                        )}
                      </td>
                      <td className="px-5 py-4">{getRoleBadge(staff.role)}</td>
                      <td className="px-5 py-4">
                        <Badge variant={isActive ? 'success' : 'secondary'} className="text-[11px]">
                          {isActive ? 'ACTIVE' : 'INACTIVE'}
                        </Badge>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs h-8"
                            disabled={isMutating || !isActive}
                            onClick={() => openAssignCounterModal(staff)}
                          >
                            <MonitorCheck className="mr-1 h-3.5 w-3.5 text-primary" />
                            Assign Desk
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 px-2"
                            disabled={isMutating}
                            onClick={() => openEditStaffModal(staff)}
                            title="Edit staff details"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 px-2"
                            disabled={isMutating}
                            onClick={() => handleToggleActive(staff)}
                            title={isActive ? 'Deactivate staff' : 'Activate staff'}
                          >
                            <Power className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Add / Edit Staff Modal */}
      <Modal
        isOpen={isStaffModalOpen}
        onClose={() => setIsStaffModalOpen(false)}
        title={editingStaff ? 'Edit Staff Member' : 'Add Staff Member'}
        description={
          editingStaff
            ? 'Update staff details, role privileges, and branch/department assignment'
            : 'Provision enterprise role, Supabase Auth credentials, and branch deployment'
        }
      >
        <form onSubmit={handleSaveStaff} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="First Name"
              placeholder="Vikram"
              value={formData.firstName}
              onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
              required
            />
            <Input
              label="Last Name"
              placeholder="Patel"
              value={formData.lastName}
              onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Email Address"
              type="email"
              placeholder="vikram@enterprise.com"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              disabled={Boolean(editingStaff)}
              required
            />
            <Input
              label="Employee ID"
              placeholder="EMP-0412"
              value={formData.employeeId}
              onChange={(e) => setFormData({ ...formData, employeeId: e.target.value })}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Phone (Optional)"
              placeholder="+91 98765 43210"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
            />
            <Select
              label="Role"
              value={formData.role}
              onChange={(e) => setFormData({ ...formData, role: e.target.value as UserRole })}
              options={roleOptions}
            />
          </div>

          {!editingStaff && (
            <Input
              label="Temporary Password"
              type="password"
              minLength={8}
              placeholder="Min 8 chars, uppercase, lowercase, number"
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              required
            />
          )}

          <div className="grid grid-cols-2 gap-4">
            <Select
              label="Assigned Branch"
              value={formData.branchId}
              onChange={(e) => setFormData({ ...formData, branchId: e.target.value, departmentId: '' })}
              options={branches.map((b) => ({ label: b.name, value: b.id }))}
            />
            <Select
              label="Department (Optional)"
              value={formData.departmentId}
              onChange={(e) => setFormData({ ...formData, departmentId: e.target.value })}
              options={[
                { label: 'General / Unassigned', value: '' },
                ...modalDepartments.map((d) => ({ label: d.name, value: d.id })),
              ]}
            />
          </div>

          <div className="flex justify-end space-x-2 pt-4 border-t border-border">
            <Button variant="outline" type="button" onClick={() => setIsStaffModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isMutating}>
              {editingStaff ? 'Save Changes' : 'Add Staff Member'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Assign Counter Modal */}
      <Modal
        isOpen={isAssignModalOpen}
        onClose={() => setIsAssignModalOpen(false)}
        title={`Assign Desk — ${(selectedStaff?.profiles || selectedStaff?.profile)?.first_name || 'Staff'}`}
        description="Bind this staff member to an operational counter desk at their assigned branch"
      >
        <form onSubmit={handleAssignCounter} className="space-y-4">
          {assignCounters.length > 0 ? (
            <Select
              label="Target Counter"
              value={selectedCounterId}
              onChange={(e) => setSelectedCounterId(e.target.value)}
              options={[
                { value: '', label: 'Select a counter...' },
                ...assignCounters.map((c) => ({
                  value: c.id,
                  label: `${c.name} (#${c.number})`,
                })),
              ]}
            />
          ) : (
            <div className="rounded-md border border-dashed border-border p-4 text-xs text-muted-foreground">
              No active counters found for this staff member&apos;s branch. Create a counter first.
            </div>
          )}

          <div className="p-3 bg-muted/40 rounded-xl border border-border text-xs text-muted-foreground">
            Assigning a staff member will bind their upcoming queue ticket calls directly to this counter display screen.
          </div>

          <div className="flex justify-end space-x-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setIsAssignModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!selectedCounterId} isLoading={isMutating}>
              Confirm Assignment
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
