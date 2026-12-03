import React, { useState, useEffect, useCallback } from 'react';
import {
  MonitorCheck,
  Plus,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { Badge } from '../../components/ui/Badge.js';
import { Modal } from '../../components/ui/Modal.js';
import { Input } from '../../components/ui/Input.js';
import { Select } from '../../components/ui/Select.js';
import { Tabs } from '../../components/ui/Tabs.js';
import { CounterStatus, Counter } from '@smart-queue/shared';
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
  const [counters, setCounters] = useState<Counter[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    number: '',
    departmentId: '',
  });

  const branchId = selectedBranchId;
  const orgId = selectedOrgId;

  const fetchCounters = useCallback(async () => {
    if (!branchId) {
      setCounters([]);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const response = await api.get<Counter[]>(`/counters/branch/${branchId}`);
      if (response.success && response.data) {
        setCounters(response.data);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to fetch counters');
    } finally {
      setIsLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    fetchCounters();
  }, [fetchCounters]);

  const handleCreateCounter = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const response = await api.post<Counter>('/counters', {
        organizationId: orgId,
        branchId,
        name: formData.name,
        number: formData.number,
        status: CounterStatus.OFFLINE,
        departmentId: formData.departmentId || null,
      });

      if (response.success && response.data) {
        setCounters((prev) => [...prev, response.data!]);
        setIsModalOpen(false);
        setFormData({ name: '', number: '', departmentId: '' });
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to create counter');
    }
  };

  const handleUpdateStatus = async (counterId: string, newStatus: CounterStatus) => {
    try {
      await api.patch(`/counters/${counterId}/status`, { status: newStatus });
      setCounters((prev) =>
        prev.map((c) => (c.id === counterId ? { ...c, status: newStatus } : c))
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to update counter status');
    }
  };

  const filteredCounters = counters.filter((c) => {
    if (activeTab === 'ALL') return true;
    return c.status === activeTab;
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
            Real-time counter operational states, department assignments, and staff bindings.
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
          <Button variant="outline" size="sm" onClick={fetchCounters} disabled={isLoading || isLoadingScope}>
            <RefreshCw className={`h-4 w-4 mr-1 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button size="sm" onClick={() => setIsModalOpen(true)} disabled={!branchId}>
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

      {/* Filter Tabs */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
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
          <Button className="mt-4" size="sm" onClick={() => setIsModalOpen(true)}>
            Add Counter
          </Button>
        </Card>
      ) : (
        /* Counters Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {filteredCounters.map((counter) => (
            <Card key={counter.id} className="relative overflow-hidden hover:border-primary/50 transition-all shadow-sm">
              <CardHeader className="pb-3">
                <div className="flex justify-between items-start">
                  <div className="flex items-center space-x-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted font-bold text-base text-foreground border border-border">
                      {counter.number}
                    </div>
                    <div>
                      <CardTitle className="text-sm font-semibold">{counter.name}</CardTitle>
                      <CardDescription className="text-[11px] truncate">Desk #{counter.number}</CardDescription>
                    </div>
                  </div>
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
                    onClick={() => handleUpdateStatus(counter.id, CounterStatus.AVAILABLE)}
                  >
                    Available
                  </Button>
                  <Button
                    size="sm"
                    variant={counter.status === CounterStatus.BREAK ? 'primary' : 'outline'}
                    className="text-[11px] h-7"
                    onClick={() => handleUpdateStatus(counter.id, CounterStatus.BREAK)}
                  >
                    Break
                  </Button>
                  <Button
                    size="sm"
                    variant={counter.status === CounterStatus.OCCUPIED ? 'primary' : 'outline'}
                    className="text-[11px] h-7"
                    onClick={() => handleUpdateStatus(counter.id, CounterStatus.OCCUPIED)}
                  >
                    Occupied
                  </Button>
                  <Button
                    size="sm"
                    variant={counter.status === CounterStatus.OFFLINE ? 'secondary' : 'outline'}
                    className="text-[11px] h-7"
                    onClick={() => handleUpdateStatus(counter.id, CounterStatus.OFFLINE)}
                  >
                    Offline
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Add Counter Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Add Counter"
        description="Provision a new physical service desk at the branch"
      >
        <form onSubmit={handleCreateCounter} className="space-y-4">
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

          <div className="flex justify-end space-x-2 pt-4 border-t border-border">
            <Button variant="outline" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Counter</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
