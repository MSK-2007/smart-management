import React, { useState, useEffect, useCallback } from 'react';
import {
  GitBranch,
  Plus,
  MapPin,
  Clock,
  Phone,
  Mail,
  Calendar,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { Badge } from '../../components/ui/Badge.js';
import { Modal } from '../../components/ui/Modal.js';
import { Input } from '../../components/ui/Input.js';
import { api } from '../../lib/api.js';
import { useAuth } from '../../context/AuthContext.js';
import { Branch } from '@smart-queue/shared';

export function BranchManagementPage() {
  const { user } = useAuth();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isHoursModalOpen, setIsHoursModalOpen] = useState(false);
  const [selectedBranch, setSelectedBranch] = useState<Branch | null>(null);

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

  const orgId = user?.organizationId || 'a0000000-0000-0000-0000-000000000001';

  const fetchBranches = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await api.get<Branch[]>(`/branches/organization/${orgId}?includeInactive=true`);
      if (response.success && response.data) {
        setBranches(response.data);
      }
    } catch (err: any) {
      console.warn('API error fetching branches, using initial state:', err?.message);
      setError(err?.message || 'Failed to fetch branches');
    } finally {
      setIsLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    fetchBranches();
  }, [fetchBranches]);

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const response = await api.post<Branch>('/branches', {
        organizationId: orgId,
        name: formData.name,
        code: formData.code.toUpperCase(),
        addressLine1: formData.addressLine1,
        city: formData.city,
        state: formData.state,
        postalCode: formData.postalCode,
        phone: formData.phone || null,
        email: formData.email || null,
      });

      if (response.success && response.data) {
        setBranches((prev) => [...prev, response.data!]);
        setIsModalOpen(false);
        setFormData({ name: '', code: '', addressLine1: '', city: '', state: '', postalCode: '560001', phone: '', email: '' });
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to create branch');
    }
  };

  const toggleBranchStatus = async (branchId: string, currentStatus: boolean) => {
    try {
      if (currentStatus) {
        await api.delete(`/branches/${branchId}`);
      } else {
        await api.patch(`/branches/${branchId}`, { isActive: true });
      }
      setBranches((prev) =>
        prev.map((b) => (b.id === branchId ? { ...b, is_active: !currentStatus } : b))
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to update branch status');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <GitBranch className="h-6 w-6 text-primary" />
            Branch Management
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Configure enterprise physical branches, operating hours, and location metadata.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <Button variant="outline" size="sm" onClick={fetchBranches} disabled={isLoading}>
            <RefreshCw className={`h-4 w-4 mr-1 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button onClick={() => setIsModalOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            Add New Branch
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-500/10 border border-red-500/20 p-3 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Loading State */}
      {isLoading && branches.length === 0 ? (
        <div className="py-12 flex flex-col items-center justify-center space-y-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-xs text-muted-foreground">Loading branches from database...</p>
        </div>
      ) : branches.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          <GitBranch className="h-10 w-10 mx-auto mb-2 text-muted-foreground/50" />
          <h3 className="font-semibold text-foreground">No branches found</h3>
          <p className="text-xs mt-1">Create your first branch location to start configuring queues.</p>
          <Button className="mt-4" size="sm" onClick={() => setIsModalOpen(true)}>
            Create Branch
          </Button>
        </Card>
      ) : (
        /* Branches Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {branches.map((branch) => (
            <Card key={branch.id} className="relative overflow-hidden hover:shadow-md transition-shadow">
              <div className={`h-1.5 w-full ${branch.is_active ? 'bg-primary' : 'bg-muted'}`} />
              <CardHeader className="pb-3">
                <div className="flex justify-between items-start">
                  <div>
                    <CardTitle className="text-lg">{branch.name}</CardTitle>
                    <CardDescription className="font-mono text-xs mt-0.5">
                      Code: {branch.code}
                    </CardDescription>
                  </div>
                  <Badge variant={branch.is_active ? 'success' : 'secondary'}>
                    {branch.is_active ? 'Operational' : 'Deactivated'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span>{branch.address_line1}, {branch.city}, {branch.state} {branch.postal_code}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span>Mon - Fri 09:00 - 17:30</span>
                  </div>
                  {branch.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="h-4 w-4 text-muted-foreground shrink-0" />
                      <span>{branch.phone}</span>
                    </div>
                  )}
                  {branch.email && (
                    <div className="flex items-center gap-2">
                      <Mail className="h-4 w-4 text-muted-foreground shrink-0" />
                      <span>{branch.email}</span>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-border flex items-center justify-between">
                  <div className="text-xs text-muted-foreground">
                    Timezone: <span className="font-medium text-foreground">{branch.settings?.timezone || 'Asia/Kolkata'}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSelectedBranch(branch);
                        setIsHoursModalOpen(true);
                      }}
                    >
                      <Clock className="mr-1 h-3.5 w-3.5" />
                      Hours
                    </Button>
                    <Button
                      variant={branch.is_active ? 'ghost' : 'outline'}
                      size="sm"
                      onClick={() => toggleBranchStatus(branch.id, branch.is_active)}
                    >
                      {branch.is_active ? 'Deactivate' : 'Activate'}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Add Branch Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Add Enterprise Branch"
        description="Create a new physical service branch within your organization"
      >
        <form onSubmit={handleCreateBranch} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Branch Name"
              placeholder="Airport Express Branch"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
            <Input
              label="Branch Code"
              placeholder="APEX-AIR"
              value={formData.code}
              onChange={(e) => setFormData({ ...formData, code: e.target.value })}
              required
            />
          </div>

          <Input
            label="Street Address"
            placeholder="Terminal 1 Arrival Concourse"
            value={formData.addressLine1}
            onChange={(e) => setFormData({ ...formData, addressLine1: e.target.value })}
            required
          />

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="City"
              placeholder="Bangalore"
              value={formData.city}
              onChange={(e) => setFormData({ ...formData, city: e.target.value })}
              required
            />
            <Input
              label="State"
              placeholder="Karnataka"
              value={formData.state}
              onChange={(e) => setFormData({ ...formData, state: e.target.value })}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Phone"
              placeholder="+91 80 1234 5678"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
            />
            <Input
              label="Contact Email"
              type="email"
              placeholder="branch@enterprise.com"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            />
          </div>

          <div className="flex justify-end space-x-2 pt-4 border-t border-border">
            <Button variant="outline" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Branch</Button>
          </div>
        </form>
      </Modal>

      {/* Operating Hours & Holidays Modal */}
      <Modal
        isOpen={isHoursModalOpen}
        onClose={() => setIsHoursModalOpen(false)}
        title={`Operating Hours & Holidays — ${selectedBranch?.name || ''}`}
        description="Weekly operating schedule, lunch intervals, and gazetted holiday closures"
        maxWidth="lg"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-border overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-muted text-muted-foreground border-b border-border">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Day</th>
                  <th className="px-3 py-2 text-left font-medium">Status</th>
                  <th className="px-3 py-2 text-left font-medium">Working Hours</th>
                  <th className="px-3 py-2 text-left font-medium">Break Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map((day) => (
                  <tr key={day} className="hover:bg-muted/40">
                    <td className="px-3 py-2 font-medium text-foreground">{day}</td>
                    <td className="px-3 py-2">
                      <span className="text-emerald-500 font-semibold">Open</span>
                    </td>
                    <td className="px-3 py-2 text-muted-foreground font-mono">09:00 - 17:30</td>
                    <td className="px-3 py-2 text-muted-foreground font-mono">13:00 - 14:00</td>
                  </tr>
                ))}
                <tr className="hover:bg-muted/40">
                  <td className="px-3 py-2 font-medium text-foreground">Saturday</td>
                  <td className="px-3 py-2">
                    <span className="text-amber-500 font-semibold">Half Day</span>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground font-mono">09:00 - 13:30</td>
                  <td className="px-3 py-2 text-muted-foreground font-mono">None</td>
                </tr>
                <tr className="hover:bg-muted/40 bg-muted/20">
                  <td className="px-3 py-2 font-medium text-foreground">Sunday</td>
                  <td className="px-3 py-2">
                    <span className="text-red-500 font-semibold">Closed</span>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground font-mono">--:--</td>
                  <td className="px-3 py-2 text-muted-foreground font-mono">--:--</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="p-3 bg-muted/40 rounded-xl border border-border">
            <h4 className="text-xs font-semibold text-foreground mb-1.5 flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-primary" />
              Configured Holidays
            </h4>
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline" className="text-[11px]">
                2026-01-26 — Republic Day
              </Badge>
              <Badge variant="outline" className="text-[11px]">
                2026-08-15 — Independence Day
              </Badge>
              <Badge variant="outline" className="text-[11px]">
                2026-10-02 — Gandhi Jayanti
              </Badge>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button variant="primary" onClick={() => setIsHoursModalOpen(false)}>
              Close Schedule
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
