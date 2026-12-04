import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from './auditService.js';
import { UserRole } from '@smart-queue/shared';

export interface PublicOrganizationSummary {
  id: string;
  name: string;
  slug: string;
  code: string;
  logo_url: string | null;
  website: string | null;
  is_active: boolean;
  organization_type: string | null;
  contact_phone: string | null;
  active_branch_count: number;
  created_at: string;
}

export class OrganizationService {
  private async getOrganizationProfilesMap(orgIds: string[]): Promise<Map<string, { organization_type?: string; contact_phone?: string }>> {
    const map = new Map<string, { organization_type?: string; contact_phone?: string }>();
    if (orgIds.length === 0) return map;

    const supabase = getSupabaseAdmin();
    const { data } = await supabase
      .from('system_settings')
      .select('organization_id, value')
      .in('organization_id', orgIds)
      .eq('key', 'organization_profile');

    for (const row of data || []) {
      const val = (row as any).value;
      if (row.organization_id && val && typeof val === 'object') {
        map.set(row.organization_id, {
          organization_type: typeof val.organization_type === 'string' ? val.organization_type : undefined,
          contact_phone: typeof val.contact_phone === 'string' ? val.contact_phone : undefined,
        });
      }
    }
    return map;
  }

  async listPublicOrganizations(filters?: { search?: string; type?: string }): Promise<PublicOrganizationSummary[]> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('organizations')
      .select('id, name, slug, code, logo_url, website, is_active, created_at, branches(id, is_active)')
      .eq('is_active', true)
      .order('name');

    if (error) throw new AppError(`Failed to fetch organizations: ${error.message}`, 500);

    const rows = data || [];
    const profileMap = await this.getOrganizationProfilesMap(rows.map((r: any) => r.id));

    let result: PublicOrganizationSummary[] = rows.map((org: any) => {
      const meta = profileMap.get(org.id);
      const activeBranchCount = Array.isArray(org.branches)
        ? org.branches.filter((b: any) => b.is_active === true).length
        : 0;
      return {
        id: org.id,
        name: org.name,
        slug: org.slug,
        code: org.code,
        logo_url: org.logo_url ?? null,
        website: org.website ?? null,
        is_active: org.is_active,
        organization_type: meta?.organization_type ?? null,
        contact_phone: meta?.contact_phone ?? null,
        active_branch_count: activeBranchCount,
        created_at: org.created_at,
      };
    });

    const search = filters?.search?.trim().toLowerCase();
    if (search) {
      result = result.filter(
        (org) =>
          org.name.toLowerCase().includes(search) ||
          org.code.toLowerCase().includes(search) ||
          (org.organization_type && org.organization_type.toLowerCase().includes(search))
      );
    }

    const typeFilter = filters?.type?.trim().toUpperCase();
    if (typeFilter && typeFilter !== 'ALL') {
      result = result.filter((org) => org.organization_type?.toUpperCase() === typeFilter);
    }

    return result;
  }

  async getPublicOrganizationById(orgId: string) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('organizations')
      .select('id, name, slug, code, logo_url, website, is_active, created_at, branches(id, organization_id, name, code, address_line1, address_line2, city, state, postal_code, country, phone, email, is_active)')
      .eq('id', orgId)
      .eq('is_active', true)
      .single();

    if (error || !data) throw new AppError('Organization not found', 404);

    const profileMap = await this.getOrganizationProfilesMap([data.id]);
    const meta = profileMap.get(data.id);
    const activeBranches = Array.isArray((data as any).branches)
      ? (data as any).branches.filter((b: any) => b.is_active === true)
      : [];

    return {
      id: data.id,
      name: data.name,
      slug: data.slug,
      code: data.code,
      logo_url: data.logo_url ?? null,
      website: data.website ?? null,
      is_active: data.is_active,
      created_at: data.created_at,
      organization_type: meta?.organization_type ?? null,
      contact_phone: meta?.contact_phone ?? null,
      branches: activeBranches,
    };
  }

  async listOrganizations() {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('organizations')
      .select('*, branches(count)')
      .order('name');

    if (error) throw new AppError(`Failed to fetch organizations: ${error.message}`, 500);
    return data || [];
  }

  async getOrganizationById(orgId: string) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('organizations')
      .select('*, branches(*), organization_members(*, profiles(*))')
      .eq('id', orgId)
      .single();

    if (error || !data) throw new AppError('Organization not found', 404);
    return data;
  }

  async createOrganization(
    data: {
      name: string;
      slug: string;
      code: string;
      organizationType?: string;
      contactPhone?: string | null;
      website?: string | null;
      logoUrl?: string | null;
    },
    userId?: string
  ) {
    const supabase = getSupabaseAdmin();
    const { data: org, error } = await supabase
      .from('organizations')
      .insert({
        name: data.name,
        slug: data.slug,
        code: data.code,
        website: data.website || null,
        logo_url: data.logoUrl || null,
        is_active: true,
      })
      .select()
      .single();

    if (error || !org) throw new AppError(`Failed to create organization: ${error?.message}`, 400);

    if (data.organizationType || data.contactPhone) {
      await supabase.from('system_settings').upsert(
        {
          organization_id: org.id,
          key: 'organization_profile',
          value: {
            organization_type: data.organizationType || 'OTHER',
            contact_phone: data.contactPhone || null,
          },
        },
        { onConflict: 'organization_id,key' }
      );
    }

    if (userId) {
      await supabase.from('organization_members').insert({
        organization_id: org.id,
        user_id: userId,
        role: UserRole.ADMIN,
        is_primary: true,
      });
    }

    await recordAuditLog({
      organizationId: org.id,
      userId,
      action: 'ORGANIZATION_CREATED',
      entityType: 'ORGANIZATION',
      entityId: org.id,
      newValues: { name: org.name, code: org.code },
    });

    return org;
  }

  async updateOrganization(orgId: string, data: Partial<{ name: string; website: string | null; logoUrl: string | null; isActive: boolean }>, userId?: string) {
    const supabase = getSupabaseAdmin();
    const payload: Record<string, unknown> = {};
    if (data.name !== undefined) payload.name = data.name;
    if (data.website !== undefined) payload.website = data.website;
    if (data.logoUrl !== undefined) payload.logo_url = data.logoUrl;
    if (data.isActive !== undefined) payload.is_active = data.isActive;

    const { data: updated, error } = await supabase
      .from('organizations')
      .update(payload)
      .eq('id', orgId)
      .select()
      .single();

    if (error || !updated) throw new AppError(`Failed to update organization: ${error?.message}`, 400);

    await recordAuditLog({
      organizationId: orgId,
      userId,
      action: 'ORGANIZATION_UPDATED',
      entityType: 'ORGANIZATION',
      entityId: orgId,
      newValues: payload,
    });

    return updated;
  }
}

export const organizationService = new OrganizationService();
