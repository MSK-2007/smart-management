import React, { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  Plus,
  Globe,
  ExternalLink,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { Badge } from '../../components/ui/Badge.js';
import { Modal } from '../../components/ui/Modal.js';
import { Input } from '../../components/ui/Input.js';
import { api } from '../../lib/api.js';
import { Organization } from '@smart-queue/shared';

export function OrganizationManagementPage() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    slug: '',
    code: '',
    website: '',
  });

  const fetchOrganizations = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await api.get<Organization[]>('/organizations');
      if (response.success && response.data) {
        setOrganizations(response.data);
      }
    } catch (err: any) {
      console.warn('API error fetching organizations:', err?.message);
      setError(err?.message || 'Failed to fetch organizations');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrganizations();
  }, [fetchOrganizations]);

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const response = await api.post<Organization>('/organizations', {
        name: formData.name,
        slug: formData.slug || formData.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        code: formData.code.toUpperCase(),
        website: formData.website || null,
      });

      if (response.success && response.data) {
        setOrganizations((prev) => [...prev, response.data!]);
        setIsModalOpen(false);
        setFormData({ name: '', slug: '', code: '', website: '' });
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to create organization');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Building2 className="h-6 w-6 text-primary" />
            Organization Multi-Tenancy
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Super Administrator console for enterprise tenant isolation, licensing tiers, and organization entities.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <Button variant="outline" size="sm" onClick={fetchOrganizations} disabled={isLoading}>
            <RefreshCw className={`h-4 w-4 mr-1 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button onClick={() => setIsModalOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            Create Organization
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-500/10 border border-red-500/20 p-3 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Organizations Grid */}
      {isLoading && organizations.length === 0 ? (
        <div className="py-12 flex flex-col items-center justify-center space-y-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-xs text-muted-foreground">Loading organizations from database...</p>
        </div>
      ) : organizations.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          <Building2 className="h-10 w-10 mx-auto mb-2 text-muted-foreground/50" />
          <h3 className="font-semibold text-foreground">No tenant organizations found</h3>
          <p className="text-xs mt-1">Provision an organization tenant to begin managing branch operations.</p>
          <Button className="mt-4" size="sm" onClick={() => setIsModalOpen(true)}>
            Create Organization
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {organizations.map((org) => (
            <Card key={org.id} className="relative overflow-hidden hover:shadow-md transition-shadow">
              <div className="h-1.5 w-full bg-primary" />
              <CardHeader className="pb-3">
                <div className="flex justify-between items-start">
                  <div className="flex items-center space-x-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary font-bold text-base border border-primary/20">
                      {org.code.substring(0, 2)}
                    </div>
                    <div>
                      <CardTitle className="text-lg">{org.name}</CardTitle>
                      <CardDescription className="font-mono text-xs mt-0.5">
                        Slug: {org.slug} • Code: {org.code}
                      </CardDescription>
                    </div>
                  </div>
                  <Badge variant={org.is_active ? 'success' : 'secondary'} className="text-xs">
                    {org.is_active ? 'Active Tenant' : 'Inactive'}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                {org.website && (
                  <div className="flex items-center text-xs text-muted-foreground gap-2">
                    <Globe className="h-4 w-4 text-muted-foreground" />
                    <a
                      href={org.website}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary hover:underline flex items-center gap-1"
                    >
                      {org.website}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}

                <div className="p-3 bg-muted/40 rounded-xl border border-border text-xs text-muted-foreground">
                  ID: <span className="font-mono text-foreground">{org.id}</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create Org Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Provision New Tenant Organization"
        description="Creates an isolated multi-tenant organization entity with row-level security boundary"
      >
        <form onSubmit={handleCreateOrg} className="space-y-4">
          <Input
            label="Organization Name"
            placeholder="e.g. City Public Service Authority"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            required
          />

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Unique Slug"
              placeholder="e.g. city-psa"
              value={formData.slug}
              onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
            />
            <Input
              label="Organization Code"
              placeholder="e.g. CPSA"
              value={formData.code}
              onChange={(e) => setFormData({ ...formData, code: e.target.value })}
              required
            />
          </div>

          <Input
            label="Official Website"
            type="url"
            placeholder="https://psa.gov.example.com"
            value={formData.website}
            onChange={(e) => setFormData({ ...formData, website: e.target.value })}
          />

          <div className="flex justify-end space-x-2 pt-4 border-t border-border">
            <Button variant="outline" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Tenant</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
