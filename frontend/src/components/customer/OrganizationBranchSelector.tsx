import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  MapPin,
  Search,
  Globe,
  Phone,
  Mail,
  Clock,
  AlertCircle,
  Loader2,
  RefreshCw,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import { api } from '../../lib/api.js';
import { Input } from '../ui/Input.js';
import { Select } from '../ui/Select.js';
import { Badge } from '../ui/Badge.js';
import { Button } from '../ui/Button.js';

export interface PublicOrganization {
  id: string;
  name: string;
  slug: string;
  code: string;
  logo_url?: string | null;
  website?: string | null;
  is_active: boolean;
  organization_type?: string | null;
  contact_phone?: string | null;
  active_branch_count?: number;
}

export interface PublicBranch {
  id: string;
  organization_id: string;
  name: string;
  code: string;
  address_line1?: string | null;
  address_line2?: string | null;
  city?: string | null;
  state?: string | null;
  postal_code?: string | null;
  country?: string | null;
  phone?: string | null;
  email?: string | null;
  timezone?: string | null;
  is_active: boolean;
  organizations?: {
    id: string;
    name: string;
    code: string;
    website?: string | null;
    is_active?: boolean;
  } | null;
  branch_settings?: Array<{
    operating_hours?: Array<{
      day: string;
      is_open: boolean;
      open_time: string;
      close_time: string;
    }>;
    appointment_slot_duration_minutes?: number;
  }>;
}

const ORG_TYPE_OPTIONS = [
  { label: 'All Types', value: 'ALL' },
  { label: 'Hospital', value: 'HOSPITAL' },
  { label: 'Clinic', value: 'CLINIC' },
  { label: 'Bank', value: 'BANK' },
  { label: 'Government', value: 'GOVERNMENT' },
  { label: 'Retail', value: 'RETAIL' },
  { label: 'Other', value: 'OTHER' },
];

interface OrganizationBranchSelectorProps {
  selectedOrgId: string;
  selectedBranchId: string;
  onSelectOrg: (org: PublicOrganization | null) => void;
  onSelectBranch: (branch: PublicBranch | null) => void;
}

export function OrganizationBranchSelector({
  selectedOrgId,
  selectedBranchId,
  onSelectOrg,
  onSelectBranch,
}: OrganizationBranchSelectorProps) {
  const [organizations, setOrganizations] = useState<PublicOrganization[]>([]);
  const [selectedOrgDetail, setSelectedOrgDetail] = useState<PublicOrganization | null>(null);
  const [branches, setBranches] = useState<PublicBranch[]>([]);
  const [selectedBranchDetail, setSelectedBranchDetail] = useState<PublicBranch | null>(null);

  const [orgSearch, setOrgSearch] = useState('');
  const [orgType, setOrgType] = useState('ALL');
  const [branchSearch, setBranchSearch] = useState('');

  const [isLoadingOrgs, setIsLoadingOrgs] = useState(true);
  const [isLoadingOrgDetail, setIsLoadingOrgDetail] = useState(false);
  const [isLoadingBranches, setIsLoadingBranches] = useState(false);
  const [isLoadingBranchDetail, setIsLoadingBranchDetail] = useState(false);

  const [orgError, setOrgError] = useState<string | null>(null);
  const [branchError, setBranchError] = useState<string | null>(null);

  const loadOrganizations = useCallback(async () => {
    setIsLoadingOrgs(true);
    setOrgError(null);
    try {
      const res = await api.get<PublicOrganization[]>('/organizations/public');
      if (res.success && Array.isArray(res.data)) {
        setOrganizations(res.data.filter((o) => o.is_active));
      } else {
        setOrganizations([]);
      }
    } catch (err: any) {
      setOrgError(err?.message || 'Unable to load available organizations.');
    } finally {
      setIsLoadingOrgs(false);
    }
  }, []);

  useEffect(() => {
    loadOrganizations();
  }, [loadOrganizations]);

  // Fetch selected organization details
  useEffect(() => {
    if (!selectedOrgId) {
      setSelectedOrgDetail(null);
      setBranches([]);
      return;
    }
    let cancelled = false;
    async function loadOrgDetailAndBranches() {
      setIsLoadingOrgDetail(true);
      setIsLoadingBranches(true);
      setBranchError(null);
      try {
        const [detailRes, branchesRes] = await Promise.all([
          api.get<PublicOrganization>(`/organizations/public/${selectedOrgId}`),
          api.get<PublicBranch[]>(`/branches?organizationId=${encodeURIComponent(selectedOrgId)}`),
        ]);
        if (cancelled) return;
        if (detailRes.success && detailRes.data) {
          setSelectedOrgDetail(detailRes.data);
        }
        if (branchesRes.success && Array.isArray(branchesRes.data)) {
          setBranches(
            branchesRes.data.filter(
              (b) => b.is_active && b.organization_id === selectedOrgId
            )
          );
        } else {
          setBranches([]);
        }
      } catch (err: any) {
        if (!cancelled) {
          setBranchError(err?.message || 'Unable to load branches for the selected organization.');
          setBranches([]);
        }
      } finally {
        if (!cancelled) {
          setIsLoadingOrgDetail(false);
          setIsLoadingBranches(false);
        }
      }
    }
    loadOrgDetailAndBranches();
    return () => {
      cancelled = true;
    };
  }, [selectedOrgId]);

  // Fetch selected branch details
  useEffect(() => {
    if (!selectedBranchId) {
      setSelectedBranchDetail(null);
      return;
    }
    let cancelled = false;
    async function loadBranchDetail() {
      setIsLoadingBranchDetail(true);
      try {
        const res = await api.get<PublicBranch>(`/branches/public/${selectedBranchId}`);
        if (!cancelled && res.success && res.data) {
          setSelectedBranchDetail(res.data);
        }
      } catch {
        if (!cancelled) {
          setSelectedBranchDetail(null);
        }
      } finally {
        if (!cancelled) {
          setIsLoadingBranchDetail(false);
        }
      }
    }
    loadBranchDetail();
    return () => {
      cancelled = true;
    };
  }, [selectedBranchId]);

  const filteredOrgs = organizations.filter((org) => {
    const q = orgSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      org.name.toLowerCase().includes(q) ||
      org.code.toLowerCase().includes(q) ||
      (org.organization_type && org.organization_type.toLowerCase().includes(q));
    const matchesType =
      orgType === 'ALL' || org.organization_type?.toUpperCase() === orgType;
    return matchesSearch && matchesType;
  });

  const filteredBranches = branches.filter((b) => {
    const q = branchSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      b.name.toLowerCase().includes(q) ||
      b.code.toLowerCase().includes(q) ||
      (b.city && b.city.toLowerCase().includes(q)) ||
      (b.state && b.state.toLowerCase().includes(q)) ||
      (b.address_line1 && b.address_line1.toLowerCase().includes(q))
    );
  });

  const activeOrg = selectedOrgDetail || organizations.find((o) => o.id === selectedOrgId) || null;
  const activeBranch = selectedBranchDetail || branches.find((b) => b.id === selectedBranchId) || null;
  const openHoursCount =
    activeBranch?.branch_settings?.[0]?.operating_hours?.filter((h) => h.is_open).length ?? null;

  return (
    <div className="space-y-5">
      {/* Section 1: Organization Selection */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-sm font-medium text-foreground">
            1. Select Organization / Facility
          </label>
          {organizations.length > 0 && (
            <span className="text-xs text-muted-foreground tabular-nums">
              {filteredOrgs.length} of {organizations.length} active
            </span>
          )}
        </div>

        {orgError ? (
          <div className="flex items-center justify-between gap-3 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{orgError}</span>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={loadOrganizations}>
              <RefreshCw className="mr-1 h-3 w-3" />
              Retry
            </Button>
          </div>
        ) : isLoadingOrgs ? (
          <div className="flex items-center justify-center py-8 text-xs text-muted-foreground gap-2 rounded-md border border-border">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading registered organizations...
          </div>
        ) : organizations.length === 0 ? (
          <div className="rounded-md border border-dashed border-border p-6 text-center space-y-2.5">
            <Building2 className="mx-auto h-7 w-7 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">No Active Organizations Found</p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              No hospitals or service organizations are currently registered on the platform. An administrator must onboard an organization first.
            </p>
            <Link to="/register?mode=organization">
              <Button type="button" variant="outline" size="sm" className="mt-1">
                Administrator: Onboard Organization
              </Button>
            </Link>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2 relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search organizations by name or code..."
                  value={orgSearch}
                  onChange={(e) => setOrgSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Select
                value={orgType}
                onChange={(e) => setOrgType(e.target.value)}
                options={ORG_TYPE_OPTIONS}
              />
            </div>

            {filteredOrgs.length === 0 ? (
              <div className="rounded-md border border-dashed border-border p-5 text-center space-y-2">
                <p className="text-xs font-medium text-foreground">
                  No organizations match your search or type filter.
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setOrgSearch('');
                    setOrgType('ALL');
                  }}
                >
                  Clear filters
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto pr-1">
                {filteredOrgs.map((org) => {
                  const isSelected = org.id === selectedOrgId;
                  return (
                    <button
                      key={org.id}
                      type="button"
                      onClick={() => {
                        onSelectOrg(org);
                        onSelectBranch(null);
                        setBranchSearch('');
                      }}
                      className={`rounded-md border p-3 text-left transition-colors ${
                        isSelected
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : 'border-border hover:bg-muted/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-medium text-sm text-foreground truncate">
                          {org.name}
                        </div>
                        {org.organization_type && (
                          <Badge variant="outline" className="text-[10px] shrink-0">
                            {org.organization_type}
                          </Badge>
                        )}
                      </div>
                      <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                        <span className="font-mono">{org.code}</span>
                        <span>
                          {org.active_branch_count ?? 0}{' '}
                          {(org.active_branch_count ?? 0) === 1 ? 'branch' : 'branches'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* Selected Organization Details */}
        {selectedOrgId && activeOrg && (
          <div className="rounded-md border border-border bg-muted/30 p-3.5 text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-foreground">
                <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                {activeOrg.name}
              </div>
              {isLoadingOrgDetail && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
              {activeOrg.organization_type && <span>Type: {activeOrg.organization_type}</span>}
              {activeOrg.contact_phone && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3 w-3" />
                  {activeOrg.contact_phone}
                </span>
              )}
              {activeOrg.website && (
                <a
                  href={activeOrg.website}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-primary hover:underline"
                >
                  <Globe className="h-3 w-3" />
                  Website
                  <ExternalLink className="h-2.5 w-2.5" />
                </a>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Section 2: Branch Selection */}
      {selectedOrgId && (
        <div className="space-y-3 pt-2 border-t border-border">
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium text-foreground">
              2. Select Branch Location
            </label>
            {branches.length > 0 && (
              <span className="text-xs text-muted-foreground tabular-nums">
                {filteredBranches.length} of {branches.length} active
              </span>
            )}
          </div>

          {branchError ? (
            <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{branchError}</span>
            </div>
          ) : isLoadingBranches ? (
            <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Loading branches for {activeOrg?.name || 'organization'}...
            </div>
          ) : branches.length === 0 ? (
            <div className="rounded-md border border-dashed border-border p-4 text-xs text-muted-foreground">
              This organization has no active branches available yet.
            </div>
          ) : (
            <>
              {branches.length > 1 && (
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Filter branches by name, city, state, or address..."
                    value={branchSearch}
                    onChange={(e) => setBranchSearch(e.target.value)}
                    className="pl-9"
                  />
                </div>
              )}

              {filteredBranches.length === 0 ? (
                <div className="rounded-md border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  No branches match "{branchSearch}".
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {filteredBranches.map((branch) => {
                    const isSelected = branch.id === selectedBranchId;
                    return (
                      <button
                        key={branch.id}
                        type="button"
                        onClick={() => onSelectBranch(branch)}
                        className={`rounded-md border p-3 text-left transition-colors ${
                          isSelected
                            ? 'border-primary bg-primary/5 ring-1 ring-primary'
                            : 'border-border hover:bg-muted/50'
                        }`}
                      >
                        <div className="font-medium text-sm text-foreground">{branch.name}</div>
                        <div className="mt-1 text-xs text-muted-foreground flex items-center gap-1">
                          <MapPin className="h-3 w-3 shrink-0" />
                          <span className="truncate">
                            {[branch.city, branch.state].filter(Boolean).join(', ') ||
                              branch.address_line1 ||
                              branch.code}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* Selected Branch Details */}
          {selectedBranchId && activeBranch && (
            <div className="rounded-md border border-border bg-muted/30 p-3.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">{activeBranch.name}</span>
                {isLoadingBranchDetail && (
                  <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
                )}
              </div>
              {(activeBranch.address_line1 || activeBranch.city) && (
                <div className="flex items-start gap-1.5 text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>
                    {[
                      activeBranch.address_line1,
                      activeBranch.address_line2,
                      activeBranch.city,
                      activeBranch.state,
                      activeBranch.postal_code,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </span>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
                {activeBranch.phone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3 w-3" />
                    {activeBranch.phone}
                  </span>
                )}
                {activeBranch.email && (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="h-3 w-3" />
                    {activeBranch.email}
                  </span>
                )}
                {openHoursCount !== null && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    Open {openHoursCount} days/week
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
