import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Eye,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
  FileText,
  Power,
} from 'lucide-react';
import { api } from '../../lib/api.js';
import { PageHeader } from '../../components/ui/PageHeader.js';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { Badge } from '../../components/ui/Badge.js';
import { Input } from '../../components/ui/Input.js';
import { Select } from '../../components/ui/Select.js';
import { Modal } from '../../components/ui/Modal.js';
import { Tabs } from '../../components/ui/Tabs.js';
import { Alert } from '../../components/ui/Alert.js';
import { EmptyState } from '../../components/ui/EmptyState.js';
import { useAuth } from '../../context/AuthContext.js';

interface OrgWithStats {
  id: string;
  name: string;
  slug: string;
  code: string;
  website?: string | null;
  is_active: boolean;
  settings?: { is_demo?: boolean };
  created_at: string;
  stats: {
    branchesCount: number;
    activeBranchesCount: number;
    staffCount: number;
    activeStaffCount: number;
    ticketsCount: number;
    waitingTicketsCount: number;
    appointmentsCount: number;
    membersCount: number;
  };
}

interface BranchStatRow {
  id: string;
  name: string;
  code: string;
  city: string;
  state: string;
  is_active: boolean;
  departmentsCount: number;
  countersCount: number;
  staffCount: number;
  waitingTicketsCount: number;
  servingTicketsCount: number;
  completedTicketsCount: number;
  totalTicketsCount: number;
  appointmentsCount: number;
}

interface OrgDetailPayload {
  organization: OrgWithStats;
  branchStats: BranchStatRow[];
  summary: {
    branchesCount: number;
    departmentsCount: number;
    countersCount: number;
    staffCount: number;
    ticketsCount: number;
    appointmentsCount: number;
  };
}

interface PlatformUserRow {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: string;
  is_active: boolean;
  created_at: string;
  organization?: { id: string; name: string; code: string } | null;
}

interface UsersPayload {
  roleCounts: {
    total: number;
    active: number;
    SUPER_ADMIN: number;
    ADMIN: number;
    BRANCH_MANAGER: number;
    STAFF: number;
    CUSTOMER: number;
  };
  users: PlatformUserRow[];
}

interface AuditLogRow {
  id: string;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  old_values?: Record<string, unknown> | null;
  new_values?: Record<string, unknown> | null;
  ip_address?: string | null;
  created_at: string;
  profiles?: { email?: string; role?: string } | null;
  organizations?: { name?: string; code?: string } | null;
}

export function SuperAdminPlatformPage() {
  const { user: currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState<'orgs' | 'users' | 'audit'>('orgs');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Organizations state
  const [orgs, setOrgs] = useState<OrgWithStats[]>([]);
  const [orgSearch, setOrgSearch] = useState('');
  const [selectedOrgDetail, setSelectedOrgDetail] = useState<OrgDetailPayload | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);

  // Create org modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ name: '', slug: '', code: '', website: '' });
  const [isCreating, setIsCreating] = useState(false);

  // Confirm status modal (Org or User)
  const [confirmTarget, setConfirmTarget] = useState<{
    type: 'org' | 'user';
    id: string;
    label: string;
    nextActive: boolean;
  } | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  // Users state
  const [usersData, setUsersData] = useState<UsersPayload | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('');

  // Audit logs state
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [orgsRes, usersRes, auditRes] = await Promise.all([
        api.get<OrgWithStats[]>('/platform/organizations'),
        api.get<UsersPayload>('/platform/users'),
        api.get<AuditLogRow[]>('/platform/audit-logs?limit=100'),
      ]);
      if (orgsRes.success && orgsRes.data) setOrgs(orgsRes.data);
      if (usersRes.success && usersRes.data) setUsersData(usersRes.data);
      if (auditRes.success && auditRes.data) setAuditLogs(auditRes.data);
    } catch (err: any) {
      setError(err?.message || 'Failed to load platform governance data');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openOrgDetail = async (orgId: string) => {
    setIsDetailLoading(true);
    setError(null);
    try {
      const res = await api.get<OrgDetailPayload>(`/platform/organizations/${orgId}`);
      if (res.success && res.data) {
        setSelectedOrgDetail(res.data);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load organization details');
    } finally {
      setIsDetailLoading(false);
    }
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    setError(null);
    try {
      const res = await api.post('/organizations', {
        name: createForm.name.trim(),
        slug:
          createForm.slug.trim() ||
          createForm.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        code: createForm.code.trim().toUpperCase(),
        website: createForm.website.trim() || null,
      });
      if (res.success) {
        setIsCreateOpen(false);
        setCreateForm({ name: '', slug: '', code: '', website: '' });
        setSuccessMsg('Organization created and audit logged.');
        await loadAll();
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to create organization');
    } finally {
      setIsCreating(false);
    }
  };

  const handleConfirmStatusChange = async () => {
    if (!confirmTarget) return;
    setIsUpdatingStatus(true);
    setError(null);
    setSuccessMsg(null);
    try {
      if (confirmTarget.type === 'org') {
        await api.patch(`/platform/organizations/${confirmTarget.id}/status`, {
          isActive: confirmTarget.nextActive,
          reason: actionReason.trim() || undefined,
        });
      } else {
        await api.patch(`/platform/users/${confirmTarget.id}/status`, {
          isActive: confirmTarget.nextActive,
        });
      }
      setSuccessMsg(
        `${confirmTarget.label} ${confirmTarget.nextActive ? 'activated' : 'deactivated'} and recorded in audit logs.`
      );
      setConfirmTarget(null);
      setActionReason('');
      await loadAll();
      if (selectedOrgDetail && confirmTarget.type === 'org' && selectedOrgDetail.organization.id === confirmTarget.id) {
        await openOrgDetail(confirmTarget.id);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to apply status update');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const filteredOrgs = orgs.filter((o) => {
    if (!orgSearch.trim()) return true;
    const q = orgSearch.toLowerCase();
    return (
      o.name.toLowerCase().includes(q) ||
      o.code.toLowerCase().includes(q) ||
      o.slug.toLowerCase().includes(q)
    );
  });

  const filteredUsers = (usersData?.users || []).filter((u) => {
    if (userRoleFilter && u.role !== userRoleFilter) return false;
    if (!userSearch.trim()) return true;
    const q = userSearch.toLowerCase();
    return (
      (u.email || '').toLowerCase().includes(q) ||
      `${u.first_name || ''} ${u.last_name || ''}`.toLowerCase().includes(q) ||
      (u.organization?.name || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Super Admin Governance"
        title="Platform Control Center"
        description="Manage tenant organizations, inspect branch-level statistics, oversee platform users, and review privileged audit logs."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={loadAll} disabled={isLoading}>
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button size="sm" onClick={() => setIsCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              New Organization
            </Button>
          </>
        }
      />

      {error && <Alert variant="error" message={error} onDismiss={() => setError(null)} />}
      {successMsg && <Alert variant="success" message={successMsg} onDismiss={() => setSuccessMsg(null)} />}

      {/* Platform KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] font-medium text-muted-foreground">Organizations</p>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-semibold tabular-nums text-foreground">{orgs.length}</span>
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400 tabular-nums">
                {orgs.filter((o) => o.is_active).length} active
              </span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] font-medium text-muted-foreground">Total Branches</p>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-semibold tabular-nums text-foreground">
                {orgs.reduce((acc, o) => acc + o.stats.branchesCount, 0)}
              </span>
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {orgs.reduce((acc, o) => acc + o.stats.activeBranchesCount, 0)} active
              </span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] font-medium text-muted-foreground">Platform Users</p>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-semibold tabular-nums text-foreground">
                {usersData?.roleCounts.total ?? 0}
              </span>
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {usersData?.roleCounts.active ?? 0} active
              </span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] font-medium text-muted-foreground">Audit Events</p>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-semibold tabular-nums text-foreground">{auditLogs.length}</span>
              <span className="text-[11px] text-muted-foreground">Recorded</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as 'orgs' | 'users' | 'audit')}
        tabs={[
          { id: 'orgs', label: 'Organizations', count: orgs.length },
          { id: 'users', label: 'Platform Users', count: usersData?.roleCounts.total ?? 0 },
          { id: 'audit', label: 'Audit Logs', count: auditLogs.length },
        ]}
      />

      {/* TAB 1: ORGANIZATIONS & BRANCH STATS */}
      {activeTab === 'orgs' && (
        <Card>
          <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle>Tenant Organizations</CardTitle>
              <CardDescription>Real-time tenant counts, branch breakdown, and activation controls.</CardDescription>
            </div>
            <div className="w-full sm:w-64 relative">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-2.5" />
              <Input
                placeholder="Search name, code, or slug..."
                value={orgSearch}
                onChange={(e) => setOrgSearch(e.target.value)}
                className="pl-8"
              />
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="py-10 text-center text-xs text-muted-foreground">Loading organizations...</div>
            ) : filteredOrgs.length === 0 ? (
              <EmptyState
                icon={<Building2 className="h-5 w-5" />}
                title="No organizations found"
                description="Create a new organization or clear your search filter."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <th className="pb-2.5 pr-4">Organization</th>
                      <th className="pb-2.5 pr-4">Code</th>
                      <th className="pb-2.5 pr-4">Status</th>
                      <th className="pb-2.5 pr-4 text-right">Branches</th>
                      <th className="pb-2.5 pr-4 text-right">Staff</th>
                      <th className="pb-2.5 pr-4 text-right">Tickets</th>
                      <th className="pb-2.5 pr-4 text-right">Appts</th>
                      <th className="pb-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredOrgs.map((org) => (
                      <tr key={org.id} className="hover:bg-muted/30 transition-colors">
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-foreground">{org.name}</span>
                            {org.settings?.is_demo && <Badge variant="warning">DEMO</Badge>}
                          </div>
                          <div className="text-[11px] text-muted-foreground">{org.slug}</div>
                        </td>
                        <td className="py-3 pr-4 font-mono-token text-foreground">{org.code}</td>
                        <td className="py-3 pr-4">
                          <Badge variant={org.is_active ? 'success' : 'destructive'}>
                            {org.is_active ? 'ACTIVE' : 'INACTIVE'}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4 text-right tabular-nums">{org.stats.branchesCount}</td>
                        <td className="py-3 pr-4 text-right tabular-nums">{org.stats.staffCount}</td>
                        <td className="py-3 pr-4 text-right tabular-nums">{org.stats.ticketsCount}</td>
                        <td className="py-3 pr-4 text-right tabular-nums">{org.stats.appointmentsCount}</td>
                        <td className="py-3 text-right space-x-1.5 whitespace-nowrap">
                          <Button variant="outline" size="sm" onClick={() => openOrgDetail(org.id)}>
                            <Eye className="h-3.5 w-3.5" />
                            Details
                          </Button>
                          <Button
                            variant={org.is_active ? 'danger' : 'secondary'}
                            size="sm"
                            onClick={() =>
                              setConfirmTarget({
                                type: 'org',
                                id: org.id,
                                label: org.name,
                                nextActive: !org.is_active,
                              })
                            }
                          >
                            <Power className="h-3.5 w-3.5" />
                            {org.is_active ? 'Deactivate' : 'Activate'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 2: PLATFORM USERS */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          {usersData && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {[
                { label: 'Super Admins', val: usersData.roleCounts.SUPER_ADMIN },
                { label: 'Org Admins', val: usersData.roleCounts.ADMIN },
                { label: 'Branch Managers', val: usersData.roleCounts.BRANCH_MANAGER },
                { label: 'Staff', val: usersData.roleCounts.STAFF },
                { label: 'Customers', val: usersData.roleCounts.CUSTOMER },
              ].map((item) => (
                <Card key={item.label}>
                  <CardContent className="p-3.5">
                    <p className="text-[11px] text-muted-foreground">{item.label}</p>
                    <p className="text-lg font-semibold tabular-nums text-foreground mt-0.5">{item.val}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          <Card>
            <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle>Platform User Directory</CardTitle>
                <CardDescription>All registered accounts across roles and organizations.</CardDescription>
              </div>
              <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                <Input
                  placeholder="Search user or org..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="sm:w-52"
                />
                <Select
                  value={userRoleFilter}
                  onChange={(e) => setUserRoleFilter(e.target.value)}
                  className="sm:w-44"
                  options={[
                    { value: '', label: 'All Roles' },
                    { value: 'SUPER_ADMIN', label: 'Super Admin' },
                    { value: 'ADMIN', label: 'Admin' },
                    { value: 'BRANCH_MANAGER', label: 'Branch Manager' },
                    { value: 'STAFF', label: 'Staff' },
                    { value: 'CUSTOMER', label: 'Customer' },
                  ]}
                />
              </div>
            </CardHeader>
            <CardContent>
              {filteredUsers.length === 0 ? (
                <EmptyState
                  icon={<Users className="h-5 w-5" />}
                  title="No matching users"
                  description="Adjust your role filter or search query."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        <th className="pb-2.5 pr-4">User</th>
                        <th className="pb-2.5 pr-4">Role</th>
                        <th className="pb-2.5 pr-4">Organization</th>
                        <th className="pb-2.5 pr-4">Status</th>
                        <th className="pb-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredUsers.map((u) => (
                        <tr key={u.id} className="hover:bg-muted/30">
                          <td className="py-2.5 pr-4">
                            <div className="font-medium text-foreground">
                              {u.first_name} {u.last_name}
                            </div>
                            <div className="text-[11px] text-muted-foreground">{u.email}</div>
                          </td>
                          <td className="py-2.5 pr-4">
                            <Badge variant="outline">{u.role}</Badge>
                          </td>
                          <td className="py-2.5 pr-4 text-muted-foreground">
                            {u.organization?.name || '—'}
                          </td>
                          <td className="py-2.5 pr-4">
                            <Badge variant={u.is_active ? 'success' : 'destructive'}>
                              {u.is_active ? 'ACTIVE' : 'SUSPENDED'}
                            </Badge>
                          </td>
                          <td className="py-2.5 text-right">
                            <Button
                              variant={u.is_active ? 'outline' : 'secondary'}
                              size="sm"
                              disabled={u.id === currentUser?.id && u.is_active}
                              onClick={() =>
                                setConfirmTarget({
                                  type: 'user',
                                  id: u.id,
                                  label: u.email,
                                  nextActive: !u.is_active,
                                })
                              }
                            >
                              {u.is_active ? 'Suspend' : 'Activate'}
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: PLATFORM AUDIT LOGS */}
      {activeTab === 'audit' && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle>Privileged Audit Logs</CardTitle>
            <CardDescription>Immutable trail of Super Admin organization and user governance actions.</CardDescription>
          </CardHeader>
          <CardContent>
            {auditLogs.length === 0 ? (
              <EmptyState
                icon={<FileText className="h-5 w-5" />}
                title="No audit events recorded yet"
                description="Privileged actions such as organization creation or deactivation will appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <th className="pb-2.5 pr-4">Timestamp</th>
                      <th className="pb-2.5 pr-4">Action</th>
                      <th className="pb-2.5 pr-4">Actor</th>
                      <th className="pb-2.5 pr-4">Organization</th>
                      <th className="pb-2.5">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-muted/30">
                        <td className="py-2.5 pr-4 tabular-nums text-muted-foreground whitespace-nowrap">
                          {new Date(log.created_at).toLocaleString()}
                        </td>
                        <td className="py-2.5 pr-4">
                          <Badge variant={log.action.includes('DEACTIVATED') ? 'destructive' : 'default'}>
                            {log.action}
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-4 text-foreground">
                          {log.profiles?.email || 'System'}
                        </td>
                        <td className="py-2.5 pr-4 text-muted-foreground">
                          {log.organizations?.name || 'Platform-wide'}
                        </td>
                        <td className="py-2.5 font-mono-token text-[11px] text-muted-foreground max-w-xs truncate">
                          {log.new_values ? JSON.stringify(log.new_values) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ORGANIZATION DETAILS + BRANCH STATISTICS MODAL */}
      <Modal
        isOpen={Boolean(selectedOrgDetail) || isDetailLoading}
        onClose={() => setSelectedOrgDetail(null)}
        title={selectedOrgDetail ? selectedOrgDetail.organization.name : 'Loading organization...'}
        description={
          selectedOrgDetail
            ? `Code: ${selectedOrgDetail.organization.code} · Slug: ${selectedOrgDetail.organization.slug}`
            : undefined
        }
        maxWidth="2xl"
      >
        {isDetailLoading ? (
          <div className="py-8 text-center text-xs text-muted-foreground">Loading branch statistics...</div>
        ) : (
          selectedOrgDetail && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {[
                  { k: 'Branches', v: selectedOrgDetail.summary.branchesCount },
                  { k: 'Depts', v: selectedOrgDetail.summary.departmentsCount },
                  { k: 'Counters', v: selectedOrgDetail.summary.countersCount },
                  { k: 'Staff', v: selectedOrgDetail.summary.staffCount },
                  { k: 'Tickets', v: selectedOrgDetail.summary.ticketsCount },
                  { k: 'Appts', v: selectedOrgDetail.summary.appointmentsCount },
                ].map((s) => (
                  <div key={s.k} className="rounded-md border border-border bg-muted/40 p-2.5 text-center">
                    <div className="text-[10px] uppercase text-muted-foreground">{s.k}</div>
                    <div className="text-base font-semibold tabular-nums text-foreground">{s.v}</div>
                  </div>
                ))}
              </div>

              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                  Branch Statistics
                </h4>
                {selectedOrgDetail.branchStats.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No branches created for this organization.</p>
                ) : (
                  <div className="overflow-x-auto border border-border rounded-md">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-muted/50">
                        <tr className="border-b border-border text-[10px] font-semibold uppercase text-muted-foreground">
                          <th className="p-2.5">Branch</th>
                          <th className="p-2.5">Status</th>
                          <th className="p-2.5 text-right">Depts</th>
                          <th className="p-2.5 text-right">Counters</th>
                          <th className="p-2.5 text-right">Waiting</th>
                          <th className="p-2.5 text-right">Serving</th>
                          <th className="p-2.5 text-right">Completed</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {selectedOrgDetail.branchStats.map((br) => (
                          <tr key={br.id}>
                            <td className="p-2.5">
                              <div className="font-medium text-foreground">{br.name}</div>
                              <div className="text-[11px] text-muted-foreground">{br.city}, {br.state}</div>
                            </td>
                            <td className="p-2.5">
                              <Badge variant={br.is_active ? 'success' : 'outline'}>
                                {br.is_active ? 'Active' : 'Inactive'}
                              </Badge>
                            </td>
                            <td className="p-2.5 text-right tabular-nums">{br.departmentsCount}</td>
                            <td className="p-2.5 text-right tabular-nums">{br.countersCount}</td>
                            <td className="p-2.5 text-right tabular-nums">{br.waitingTicketsCount}</td>
                            <td className="p-2.5 text-right tabular-nums">{br.servingTicketsCount}</td>
                            <td className="p-2.5 text-right tabular-nums">{br.completedTicketsCount}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )
        )}
      </Modal>

      {/* CONFIRM DESTRUCTIVE / PRIVILEGED STATUS ACTION MODAL */}
      <Modal
        isOpen={Boolean(confirmTarget)}
        onClose={() => {
          setConfirmTarget(null);
          setActionReason('');
        }}
        title={
          confirmTarget?.nextActive
            ? `Confirm Activation: ${confirmTarget.label}`
            : `Confirm Deactivation: ${confirmTarget?.label}`
        }
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-200">
            {confirmTarget?.nextActive ? (
              <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            )}
            <span>
              {confirmTarget?.nextActive
                ? 'This will restore active access and record the change in the platform audit log.'
                : 'Deactivating this entity restricts active operations and is recorded in the platform audit log.'}
            </span>
          </div>

          {confirmTarget?.type === 'org' && (
            <Input
              label="Audit Reason (Optional)"
              placeholder="e.g., Scheduled maintenance or compliance review"
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
            />
          )}

          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setConfirmTarget(null);
                setActionReason('');
              }}
            >
              Cancel
            </Button>
            <Button
              variant={confirmTarget?.nextActive ? 'primary' : 'danger'}
              size="sm"
              isLoading={isUpdatingStatus}
              onClick={handleConfirmStatusChange}
            >
              {confirmTarget?.nextActive ? 'Confirm Activate' : 'Confirm Deactivate'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* CREATE ORGANIZATION MODAL */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Create Tenant Organization"
      >
        <form onSubmit={handleCreateOrg} className="space-y-3.5">
          <Input
            label="Organization Name"
            placeholder="Apollo Care Network"
            value={createForm.name}
            onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Code"
              placeholder="ACN"
              value={createForm.code}
              onChange={(e) => setCreateForm({ ...createForm, code: e.target.value })}
              required
            />
            <Input
              label="Slug (Optional)"
              placeholder="apollo-care"
              value={createForm.slug}
              onChange={(e) => setCreateForm({ ...createForm, slug: e.target.value })}
            />
          </div>
          <Input
            label="Website (Optional)"
            type="url"
            placeholder="https://example.org"
            value={createForm.website}
            onChange={(e) => setCreateForm({ ...createForm, website: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" isLoading={isCreating}>
              Create Organization
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
