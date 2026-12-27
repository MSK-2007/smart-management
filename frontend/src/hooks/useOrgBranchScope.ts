import { useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.js';
import { Organization, Branch, UserRole } from '@smart-queue/shared';

export function useOrgBranchScope() {
  const { user } = useAuth();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string>('');
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [isLoadingScope, setIsLoadingScope] = useState<boolean>(true);
  const [scopeError, setScopeError] = useState<string | null>(null);

  const loadOrganizations = useCallback(async () => {
    if (!user) {
      setIsLoadingScope(false);
      return;
    }
    setIsLoadingScope(true);
    setScopeError(null);
    try {
      const res = await api.get<Organization[]>('/organizations');
      const orgList = res.success && res.data ? res.data : [];
      setOrganizations(orgList);
      if (user.organizationId) {
        setSelectedOrgId(user.organizationId);
      } else if (orgList.length > 0) {
        setSelectedOrgId((prev) => (prev && orgList.some((o) => o.id === prev) ? prev : orgList[0].id));
      } else {
        setSelectedOrgId('');
      }
    } catch (err: any) {
      setScopeError(err?.message || 'Failed to load organizations');
    } finally {
      setIsLoadingScope(false);
    }
  }, [user]);

  const loadBranches = useCallback(async (orgId: string) => {
    if (!orgId) {
      setBranches([]);
      setSelectedBranchId('');
      return;
    }
    try {
      const res = await api.get<Branch[]>(`/branches/organization/${orgId}?includeInactive=true`);
      const list = res.success && res.data ? res.data : [];
      setBranches(list);
      if (user?.branchId && list.some((b) => b.id === user.branchId)) {
        setSelectedBranchId(user.branchId);
      } else if (list.length > 0) {
        setSelectedBranchId((prev) => (prev && list.some((b) => b.id === prev) ? prev : list[0].id));
      } else {
        setSelectedBranchId('');
      }
    } catch (err: any) {
      setScopeError(err?.message || 'Failed to load branches');
      setBranches([]);
    }
  }, [user?.branchId]);

  useEffect(() => {
    loadOrganizations();
  }, [loadOrganizations]);

  useEffect(() => {
    if (selectedOrgId) {
      loadBranches(selectedOrgId);
    } else {
      setBranches([]);
      setSelectedBranchId('');
    }
  }, [selectedOrgId, loadBranches]);

  const isSuperAdmin = user?.role === UserRole.SUPER_ADMIN;

  return {
    organizations,
    selectedOrgId,
    setSelectedOrgId,
    branches,
    selectedBranchId,
    setSelectedBranchId,
    isLoadingScope,
    scopeError,
    isSuperAdmin,
    reloadScope: loadOrganizations,
    reloadBranches: () => (selectedOrgId ? loadBranches(selectedOrgId) : Promise.resolve()),
  };
}
