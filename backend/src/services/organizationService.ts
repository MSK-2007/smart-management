import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from './auditService.js';
import { UserRole } from '@smart-queue/shared';

export class OrganizationService {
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

  async createOrganization(data: { name: string; slug: string; code: string; website?: string | null; logoUrl?: string | null }, userId?: string) {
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
