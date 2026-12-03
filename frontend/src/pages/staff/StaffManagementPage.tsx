import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Plus,
  MonitorCheck,
  Search,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { Card } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { Badge } from '../../components/ui/Badge.js';
import { Modal } from '../../components/ui/Modal.js';
import { Input } from '../../components/ui/Input.js';
import { Select } from '../../components/ui/Select.js';
import { UserRole, Staff, Counter } from '@smart-queue/shared';
import { api } from '../../lib/api.js';
import { useOrgBranchScope } from '../../hooks/useOrgBranchScope.js';

export function StaffManagementPage() {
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
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [branchCounters, setBranchCounters] = useState<Counter[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState<Staff | null>(null);
  const [selectedCounterId, setSelectedCounterId] = useState('');

  const orgId = selectedOrgId;
  const branchId = selectedBranchId;

  const fetchStaff = useCallback(async () => {
    if (!orgId) {
      setStaffList([]);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const response = await api.get<Staff[]>(`/staff/organization/${orgId}`);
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
    if (!branchId) {
      setBranchCounters([]);
      return;
    }
    api.get<Counter[]>(`/counters/branch/${branchId}`).then((res) => {
      if (res.success && res.data) setBranchCounters(res.data);
    }).catch(() => setBranchCounters([]));
  }, [branchId]);

  useEffect(() => {
    fetchStaff();
  }, [fetchStaff]);

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    employeeId: '',
    role: UserRole.STAFF,
  });

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const response = await api.post<Staff>('/staff', {
        organizationId: orgId,
        branchId,
        firstName: formData.firstName,
        lastName: formData.lastName,
        email: formData.email,
        password: formData.password || 'TemporaryStaffPass123!',
        employeeId: formData.employeeId,
        role: formData.role,
      });

      if (response.success && response.data) {
        setStaffList((prev) => [...prev, response.data!]);
        setIsAddModalOpen(false);
        setFormData({
          firstName: '',
          lastName: '',
          email: '',
          password: '',
          employeeId: '',
          role: UserRole.STAFF,
        });
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to add staff member');
    }
  };

  const handleAssignCounter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaff || !selectedCounterId) return;
    setError(null);
    try {
      await api.post('/staff/assign-counter', {
        staffId: selectedStaff.id,
        counterId: selectedCounterId,
      });
      setIsAssignModalOpen(false);
      fetchStaff();
    } catch (err: any) {
      setError(err?.message || 'Failed to assign counter');
    }
  };

  const filteredStaff = staffList.filter((s) => {
    const fullName = `${s.profile?.first_name || ''} ${s.profile?.last_name || ''}`.toLowerCase();
    const email = (s.profile?.email || '').toLowerCase();
    const empId = s.employee_id.toLowerCase();
    const q = searchTerm.toLowerCase();
    return fullName.includes(q) || email.includes(q) || empId.includes(q);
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
          <Button variant="outline" size="sm" onClick={fetchStaff} disabled={isLoading || isLoadingScope}>
            <RefreshCw className={`h-4 w-4 mr-1 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button size="sm" onClick={() => setIsAddModalOpen(true)} disabled={!orgId || !branchId}>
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

      {/* Search & Stats Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name, email, or ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="flex items-center space-x-2 text-xs text-muted-foreground font-medium">
          <span>Total Staff: <strong className="text-foreground">{staffList.length}</strong></span>
        </div>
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
          <Button className="mt-4" size="sm" onClick={() => setIsAddModalOpen(true)}>
            Add Staff
          </Button>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-xs uppercase font-semibold text-muted-foreground border-b border-border">
                <tr>
                  <th className="px-6 py-3.5">Employee</th>
                  <th className="px-6 py-3.5">Emp ID</th>
                  <th className="px-6 py-3.5">Role</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredStaff.map((staff) => (
                  <tr key={staff.id} className="hover:bg-muted/40 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center space-x-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary font-bold text-xs border border-primary/20">
                          {staff.profile?.first_name?.charAt(0) || 'S'}
                        </div>
                        <div>
                          <div className="font-semibold text-foreground">
                            {staff.profile ? `${staff.profile.first_name} ${staff.profile.last_name}` : 'Staff Member'}
                          </div>
                          <div className="text-xs text-muted-foreground">{staff.profile?.email || 'No email'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 font-mono text-xs font-medium text-foreground">
                      {staff.employee_id}
                    </td>
                    <td className="px-6 py-4">{getRoleBadge(staff.role)}</td>
                    <td className="px-6 py-4 text-xs font-medium text-emerald-600">
                      {staff.status}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-xs h-8"
                        onClick={() => {
                          setSelectedStaff(staff);
                          setIsAssignModalOpen(true);
                        }}
                      >
                        <MonitorCheck className="mr-1 h-3.5 w-3.5 text-primary" />
                        Assign Desk
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Add Staff Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Add Staff Member"
        description="Provision enterprise role, credentials, and initial branch deployment"
      >
        <form onSubmit={handleAddStaff} className="space-y-4">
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

          <Input
            label="Temporary Password"
            type="password"
            placeholder="Min 8 chars, 1 uppercase, 1 number"
            value={formData.password}
            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
            required
          />

          <Select
            label="Role"
            value={formData.role}
            onChange={(e) => setFormData({ ...formData, role: e.target.value as UserRole })}
            options={[
              { value: UserRole.STAFF, label: 'Staff' },
              { value: UserRole.BRANCH_MANAGER, label: 'Branch Manager' },
              { value: UserRole.ADMIN, label: 'Admin' },
            ]}
          />

          <div className="flex justify-end space-x-2 pt-4 border-t border-border">
            <Button variant="outline" type="button" onClick={() => setIsAddModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Add Staff Member</Button>
          </div>
        </form>
      </Modal>

      {/* Assign Counter Modal */}
      <Modal
        isOpen={isAssignModalOpen}
        onClose={() => setIsAssignModalOpen(false)}
        title={`Assign Desk — ${selectedStaff?.profile?.first_name || ''}`}
        description="Bind this staff member to an operational counter desk for their shift"
      >
        <form onSubmit={handleAssignCounter} className="space-y-4">
          {branchCounters.length > 0 ? (
            <Select
              label="Target Counter"
              value={selectedCounterId}
              onChange={(e) => setSelectedCounterId(e.target.value)}
              options={[
                { value: '', label: 'Select a counter...' },
                ...branchCounters.map((c) => ({
                  value: c.id,
                  label: `${c.name} (#${c.number})`,
                })),
              ]}
            />
          ) : (
            <Input
              label="Target Counter UUID"
              placeholder="No counters found in selected branch"
              value={selectedCounterId}
              onChange={(e) => setSelectedCounterId(e.target.value)}
              required
            />
          )}

          <div className="p-3 bg-muted/40 rounded-xl border border-border text-xs text-muted-foreground">
            Assigning a staff member will bind their upcoming queue ticket calls directly to this counter display screen.
          </div>

          <div className="flex justify-end space-x-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setIsAssignModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Confirm Assignment</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
