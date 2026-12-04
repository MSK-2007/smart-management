import React, { useState, useEffect, useCallback } from 'react';
import {
  MonitorCheck,
  Plus,
  RefreshCw,
  AlertCircle,
  Pencil,
  Trash2,
  Power,
  Search,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { Badge } from '../../components/ui/Badge.js';
import { Modal } from '../../components/ui/Modal.js';
import { Input } from '../../components/ui/Input.js';
import { Select } from '../../components/ui/Select.js';
import { Tabs } from '../../components/ui/Tabs.js';
import { CounterStatus, Counter, Department } from '@smart-queue/shared';
import { api } from '../../lib/api.js';
import { useOrgBranchScope } from '../../hooks/useOrgBranchScope.js';

export function CounterManagementPage() {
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

  const [activeTab, setActiveTab] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [deptFilter, setDeptFilter] = useState<string>('');
  const [counters, setCounters] = useState<Counter[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCounter, setEditingCounter] = useState<Counter | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    number: '',
    departmentId: '',
  });

  const branchId = selectedBranchId;
  const orgId = selectedOrgId;

  const fetchCountersAndDepts = useCallback(async () => {
    if (!branchId) {
      setCounters([]);
      setDepartments([]);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const [counterRes, deptRes] = await Promise.all([
        api.get<Counter[]>(`/counters/branch/${branchId}`),
        api.get<Department[]>(`/departments/branch/${branchId}?includeInactive=true`),
      ]);
      if (counterRes.success && counterRes.data) {
        setCounters(counterRes.data);
      }
      if (deptRes.success && deptRes.data) {
        setDepartments(deptRes.data);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to fetch counters');
    } finally {
      setIsLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    fetchCountersAndDepts();
  }, [fetchCountersAndDepts]);

  const openCreateModal = () => {
    setEditingCounter(null);
    setFormData({ name: '', number: '', departmentId: '' });
    setIsModalOpen(true);
  };

  const openEditModal = (counter: Counter) => {
    setEditingCounter(counter);
    setFormData({
      name: counter.name,
      number: counter.number,
      departmentId: counter.department_id || '',
    });
    setIsModalOpen(true);
  };

  const handleSaveCounter = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsMutating(true);
    setError(null);
    try {
      if (editingCounter) {
        await api.patch(`/counters/${editingCounter.id}`, {
          name: formData.name.trim(),
          number: formData.number.trim(),
          departmentId: formData.departmentId || null,
        });
      } else {
        await api.post<Counter>('/counters', {
          organizationId: orgId,
          branchId,
          name: formData.name.trim(),
          number: formData.number.trim(),
          status: CounterStatus.OFFLINE,
          departmentId: formData.departmentId || null,
        });
      }
      setIsModalOpen(false);
      await fetchCountersAndDepts();
    } catch (err: any) {
      setError(err?.message || 'Failed to save counter');
    } finally {
      setIsMutating(false);
    }
  };

  const handleUpdateStatus = async (counterId: string, newStatus: CounterStatus) => {
    setIsMutating(true);
    setError(null);
    try {
      await api.patch(`/counters/${counterId}/status`, { status: newStatus });
      setCounters((prev) =>
        prev.map((c) => (c.id === counterId ? { ...c, status: newStatus } : c))
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to update counter status');
    } finally {
      setIsMutating(false);
    }
  };

  const handleToggleActive = async (counter: Counter) => {
    setIsMutating(true);
    setError(null);
    try {
      await api.patch(`/counters/${counter.id}`, { isActive: !counter.is_active });
      await fetchCountersAndDepts();
    } catch (err: any) {
      setError(err?.message || 'Failed to update counter active state');
    } finally {
      setIsMutating(false);
    }
  };

  const handleDeleteCounter = async (counter: Counter) => {
    if (!window.confirm(`Delete counter "${counter.name}" (#${counter.number})?`)) return;
    setIsMutating(true);
    setError(null);
    try {
      await api.delete(`/counters/${counter.id}`);
      await fetchCountersAndDepts();
    } catch (err: any) {
      setError(err?.message || 'Failed to delete counter');
    } finally {
      setIsMutating(false);
    }
  };

  const filteredCounters = counters.filter((c) => {
    const matchesTab = activeTab === 'ALL' || c.status === activeTab;
    const matchesDept = !deptFilter || c.department_id === deptFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q || c.name.toLowerCase().includes(q) || c.number.toLowerCase().includes(q);
    return matchesTab && matchesDept && matchesSearch;
  });

  const getStatusBadge = (status: CounterStatus) => {
    switch (status) {
      case CounterStatus.AVAILABLE:
        return (
          <Badge variant="success" className="gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Available
          </Badge>
        );
      case CounterStatus.OCCUPIED:
        return (
          <Badge variant="default" className="gap-1.5 bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20">
            <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
            Occupied
          </Badge>
        );
      case CounterStatus.BREAK:
        return (
          <Badge variant="warning" className="gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            Break
          </Badge>
        );
      case CounterStatus.OFFLINE:
        return (
          <Badge variant="secondary" className="gap-1.5 text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground" />
            Offline
          </Badge>
        );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <MonitorCheck className="h-6 w-6 text-primary" />
            Counter Management
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Real-time counter operational states, department assignments, and lifecycle controls.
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
          <Button variant="outline" size="sm" onClick={fetchCountersAndDepts} disabled={isLoading || isLoadingScope || isMutating}>
            <RefreshCw className={`h-4 w-4 mr-1 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button size="sm" onClick={openCreateModal} disabled={!branchId || isMutating}>
            <Plus className="mr-1.5 h-4 w-4" />
            Add Counter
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

      {/* Filter Tabs & Search */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
        <Tabs
          activeTab={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: 'ALL', label: 'All Counters', count: counters.length },
            { id: CounterStatus.AVAILABLE, label: 'Available', count: counters.filter((c) => c.status === CounterStatus.AVAILABLE).length },
            { id: CounterStatus.OCCUPIED, label: 'Occupied', count: counters.filter((c) => c.status === CounterStatus.OCCUPIED).length },
            { id: CounterStatus.BREAK, label: 'On Break', count: counters.filter((c) => c.status === CounterStatus.BREAK).length },
            { id: CounterStatus.OFFLINE, label: 'Offline', count: counters.filter((c) => c.status === CounterStatus.OFFLINE).length },
          ]}
        />

        <div className="flex items-center gap-2 w-full lg:w-auto">
          <div className="relative flex-1 lg:w-52">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search name or #..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>
          {departments.length > 0 && (
            <div className="w-44">
              <Select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                options={[
                  { label: 'All Departments', value: '' },
                  ...departments.map((d) => ({ label: d.name, value: d.id })),
                ]}
              />
            </div>
          )}
        </div>
      </div>

      {/* Loading or Empty State */}
      {isLoading && counters.length === 0 ? (
        <div className="py-12 flex flex-col items-center justify-center space-y-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-xs text-muted-foreground">Loading counters from database...</p>
        </div>
      ) : counters.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          <MonitorCheck className="h-10 w-10 mx-auto mb-2 text-muted-foreground/50" />
          <h3 className="font-semibold text-foreground">No counters configured</h3>
          <p className="text-xs mt-1">Add physical counters to this branch to start serving queue tickets.</p>
          <Button className="mt-4" size="sm" onClick={openCreateModal} disabled={!branchId}>
            Add Counter
          </Button>
        </Card>
      ) : filteredCounters.length === 0 ? (
        <Card className="p-6 text-center text-xs text-muted-foreground">
          No counters match your current filter.
        </Card>
      ) : (
        /* Counters Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {filteredCounters.map((counter: any) => (
            <Card key={counter.id} className="relative overflow-hidden hover:border-primary/50 transition-all shadow-sm">
              <CardHeader className="pb-3">
                <div className="flex justify-between items-start gap-2">
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted font-bold text-base text-foreground border border-border">
                      {counter.number}
                    </div>
                    <div className="min-w-0">
                      <CardTitle className="text-sm font-semibold truncate">{counter.name}</CardTitle>
                      <CardDescription className="text-[11px] truncate">
                        {counter.departments?.name || `Desk #${counter.number}`}
                      </CardDescription>
                    </div>
                  </div>
                  <Badge variant={counter.is_active ? 'outline' : 'secondary'} className="text-[10px] shrink-0">
                    {counter.is_active ? 'Active' : 'Inactive'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 pt-0">
                <div className="flex justify-between items-center py-2 px-3 bg-muted/40 rounded-lg">
                  <span className="text-xs text-muted-foreground font-medium">Status</span>
                  {getStatusBadge(counter.status)}
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Current Ticket:</span>
                    <span className="font-mono font-medium text-foreground">
                      {counter.current_ticket_id || 'None'}
                    </span>
                  </div>
                </div>

                {/* Status Change Control Buttons */}
                <div className="pt-3 border-t border-border grid grid-cols-2 gap-1.5">
                  <Button
                    size="sm"
                    variant={counter.status === CounterStatus.AVAILABLE ? 'primary' : 'outline'}
                    className="text-[11px] h-7"
                    disabled={isMutating || !counter.is_active}
                    onClick={() => handleUpdateStatus(counter.id, CounterStatus.AVAILABLE)}
                  >
                    Available
                  </Button>
                  <Button
                    size="sm"
                    variant={counter.status === CounterStatus.BREAK ? 'primary' : 'outline'}
                    className="text-[11px] h-7"
                    disabled={isMutating || !counter.is_active}
                    onClick={() => handleUpdateStatus(counter.id, CounterStatus.BREAK)}
                  >
                    Break
                  </Button>
                  <Button
                    size="sm"
                    variant={counter.status === CounterStatus.OCCUPIED ? 'primary' : 'outline'}
                    className="text-[11px] h-7"
                    disabled={isMutating || !counter.is_active}
                    onClick={() => handleUpdateStatus(counter.id, CounterStatus.OCCUPIED)}
                  >
                    Occupied
                  </Button>
                  <Button
                    size="sm"
                    variant={counter.status === CounterStatus.OFFLINE ? 'secondary' : 'outline'}
                    className="text-[11px] h-7"
                    disabled={isMutating}
                    onClick={() => handleUpdateStatus(counter.id, CounterStatus.OFFLINE)}
                  >
                    Offline
                  </Button>
                </div>

                <div className="pt-2 border-t border-border flex justify-end gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs"
                    disabled={isMutating}
                    onClick={() => openEditModal(counter)}
                  >
                    <Pencil className="mr-1 h-3 w-3" />
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs"
                    disabled={isMutating}
                    onClick={() => handleToggleActive(counter)}
                  >
                    <Power className="mr-1 h-3 w-3" />
                    {counter.is_active ? 'Deactivate' : 'Activate'}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                    disabled={isMutating}
                    onClick={() => handleDeleteCounter(counter)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Add / Edit Counter Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingCounter ? 'Edit Counter' : 'Add Counter'}
        description={
          editingCounter
            ? 'Update counter display name, desk number, or department assignment'
            : 'Provision a new physical service desk at the branch'
        }
      >
        <form onSubmit={handleSaveCounter} className="space-y-4">
          <Input
            label="Counter Display Name"
            placeholder="e.g. VIP Assistance Desk"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            required
          />

          <Input
            label="Counter Number / Identifier"
            placeholder="e.g. 5"
            value={formData.number}
            onChange={(e) => setFormData({ ...formData, number: e.target.value })}
            required
          />

          <Select
            label="Department (Optional)"
            value={formData.departmentId}
            onChange={(e) => setFormData({ ...formData, departmentId: e.target.value })}
            options={[
              { label: 'General / Unassigned', value: '' },
              ...departments.map((d) => ({ label: d.name, value: d.id })),
            ]}
          />

          <div className="flex justify-end space-x-2 pt-4 border-t border-border">
            <Button variant="outline" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isMutating}>
              {editingCounter ? 'Save Counter' : 'Create Counter'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
