import { Request } from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';

export interface AuditLogInput {
  organizationId?: string | null;
  userId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  req?: Request;
}

export class PlatformService {
  async recordAuditLog(input: AuditLogInput): Promise<void> {
    const { error } = await supabaseAdmin.from('audit_logs').insert({
      organization_id: input.organizationId ?? null,
      user_id: input.userId ?? null,
      action: input.action,
      entity_type: input.entityType,
      entity_id: input.entityId ?? null,
      old_values: input.oldValues ?? null,
      new_values: input.newValues ?? null,
      ip_address: input.req?.ip || null,
      user_agent: input.req?.get('user-agent') || null,
    });

    if (error) {
      throw new AppError(`Failed to record audit log: ${error.message}`, 500);
    }
  }

  async listOrganizationsWithStats() {
    const [
      { data: orgs, error: orgErr },
      { data: branches },
      { data: staffRows },
      { data: tickets },
      { data: appointments },
      { data: members },
    ] = await Promise.all([
      supabaseAdmin.from('organizations').select('*').order('created_at', { ascending: false }),
      supabaseAdmin.from('branches').select('id, organization_id, is_active'),
      supabaseAdmin.from('staff').select('id, organization_id, status'),
      supabaseAdmin.from('queue_tickets').select('id, organization_id, status'),
      supabaseAdmin.from('appointments').select('id, organization_id, status'),
      supabaseAdmin.from('organization_members').select('id, organization_id'),
    ]);

    if (orgErr) throw new AppError(orgErr.message, 500);

    return (orgs || []).map((org: any) => {
      const orgBranches = (branches || []).filter((b: any) => b.organization_id === org.id);
      const orgStaff = (staffRows || []).filter((s: any) => s.organization_id === org.id);
      const orgTickets = (tickets || []).filter((t: any) => t.organization_id === org.id);
      const orgAppts = (appointments || []).filter((a: any) => a.organization_id === org.id);
      const orgMembers = (members || []).filter((m: any) => m.organization_id === org.id);

      return {
        ...org,
        stats: {
          branchesCount: orgBranches.length,
          activeBranchesCount: orgBranches.filter((b: any) => b.is_active).length,
          staffCount: orgStaff.length,
          activeStaffCount: orgStaff.filter((s: any) => s.status === 'ACTIVE').length,
          ticketsCount: orgTickets.length,
          waitingTicketsCount: orgTickets.filter((t: any) => t.status === 'WAITING').length,
          appointmentsCount: orgAppts.length,
          membersCount: orgMembers.length,
        },
      };
    });
  }

  async getOrganizationDetailWithBranchStats(organizationId: string) {
    const { data: org, error: orgErr } = await supabaseAdmin
      .from('organizations')
      .select('*')
      .eq('id', organizationId)
      .single();

    if (orgErr || !org) {
      throw new AppError('Organization not found', 404);
    }

    const [
      { data: branches },
      { data: departments },
      { data: counters },
      { data: staffRows },
      { data: tickets },
      { data: appointments },
    ] = await Promise.all([
      supabaseAdmin.from('branches').select('*').eq('organization_id', organizationId).order('name'),
      supabaseAdmin.from('departments').select('id, branch_id, is_active').eq('organization_id', organizationId),
      supabaseAdmin.from('counters').select('id, branch_id, status, is_active').eq('organization_id', organizationId),
      supabaseAdmin.from('staff').select('id, branch_id, status').eq('organization_id', organizationId),
      supabaseAdmin.from('queue_tickets').select('id, branch_id, status').eq('organization_id', organizationId),
      supabaseAdmin.from('appointments').select('id, branch_id, status').eq('organization_id', organizationId),
    ]);

    const branchStats = (branches || []).map((br: any) => {
      const brDepts = (departments || []).filter((d: any) => d.branch_id === br.id);
      const brCounters = (counters || []).filter((c: any) => c.branch_id === br.id);
      const brStaff = (staffRows || []).filter((s: any) => s.branch_id === br.id);
      const brTickets = (tickets || []).filter((t: any) => t.branch_id === br.id);
      const brAppts = (appointments || []).filter((a: any) => a.branch_id === br.id);

      return {
        id: br.id,
        name: br.name,
        code: br.code,
        city: br.city,
        state: br.state,
        is_active: br.is_active,
        departmentsCount: brDepts.length,
        countersCount: brCounters.length,
        staffCount: brStaff.length,
        waitingTicketsCount: brTickets.filter((t: any) => t.status === 'WAITING').length,
        servingTicketsCount: brTickets.filter((t: any) => t.status === 'SERVING' || t.status === 'CALLED').length,
        completedTicketsCount: brTickets.filter((t: any) => t.status === 'COMPLETED').length,
        totalTicketsCount: brTickets.length,
        appointmentsCount: brAppts.length,
      };
    });

    return {
      organization: org,
      branchStats,
      summary: {
        branchesCount: (branches || []).length,
        departmentsCount: (departments || []).length,
        countersCount: (counters || []).length,
        staffCount: (staffRows || []).length,
        ticketsCount: (tickets || []).length,
        appointmentsCount: (appointments || []).length,
      },
    };
  }

  async setOrganizationStatus(
    organizationId: string,
    isActive: boolean,
    actorId: string,
    reason?: string,
    req?: Request
  ) {
    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('organizations')
      .select('id, name, is_active')
      .eq('id', organizationId)
      .single();

    if (fetchErr || !existing) {
      throw new AppError('Organization not found', 404);
    }

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from('organizations')
      .update({
        is_active: isActive,
        updated_at: new Date().toISOString(),
      })
      .eq('id', organizationId)
      .select()
      .single();

    if (updateErr) {
      throw new AppError(`Failed to update organization status: ${updateErr.message}`, 500);
    }

    await this.recordAuditLog({
      organizationId,
      userId: actorId,
      action: isActive ? 'ORG_ACTIVATED' : 'ORG_DEACTIVATED',
      entityType: 'organization',
      entityId: organizationId,
      oldValues: { is_active: existing.is_active },
      newValues: { is_active: isActive, reason: reason || null },
      req,
    });

    return updated;
  }

  async getPlatformUsersOverview(filters?: { role?: string; search?: string }) {
    const [{ data: profiles, error: profErr }, { data: memberships }] = await Promise.all([
      supabaseAdmin
        .from('profiles')
        .select('id, email, first_name, last_name, phone, role, is_active, metadata, created_at')
        .order('created_at', { ascending: false }),
      supabaseAdmin
        .from('organization_members')
        .select('user_id, organization_id, role, is_primary, organizations(id, name, code)')
        .order('is_primary', { ascending: false }),
    ]);

    if (profErr) throw new AppError(profErr.message, 500);

    const allProfiles = profiles || [];
    const roleCounts = {
      total: allProfiles.length,
      active: allProfiles.filter((p: any) => p.is_active).length,
      SUPER_ADMIN: allProfiles.filter((p: any) => p.role === 'SUPER_ADMIN').length,
      ADMIN: allProfiles.filter((p: any) => p.role === 'ADMIN').length,
      BRANCH_MANAGER: allProfiles.filter((p: any) => p.role === 'BRANCH_MANAGER').length,
      STAFF: allProfiles.filter((p: any) => p.role === 'STAFF').length,
      CUSTOMER: allProfiles.filter((p: any) => p.role === 'CUSTOMER').length,
    };

    const membershipMap = new Map<string, any>();
    for (const m of memberships || []) {
      if (!membershipMap.has(m.user_id)) {
        membershipMap.set(m.user_id, m);
      }
    }

    let users = allProfiles.map((p: any) => {
      const m = membershipMap.get(p.id);
      return {
        ...p,
        organization: m?.organizations || null,
      };
    });

    if (filters?.role) {
      users = users.filter((u: any) => u.role === filters.role);
    }
    if (filters?.search) {
      const q = filters.search.toLowerCase();
      users = users.filter(
        (u: any) =>
          (u.email || '').toLowerCase().includes(q) ||
          `${u.first_name || ''} ${u.last_name || ''}`.toLowerCase().includes(q) ||
          (u.organization?.name || '').toLowerCase().includes(q)
      );
    }

    return { roleCounts, users };
  }

  async setUserStatus(targetUserId: string, isActive: boolean, actorId: string, req?: Request) {
    if (targetUserId === actorId && !isActive) {
      throw new AppError('Super Admin cannot deactivate their own account', 400);
    }

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('profiles')
      .select('id, email, role, is_active')
      .eq('id', targetUserId)
      .single();

    if (fetchErr || !existing) {
      throw new AppError('User profile not found', 404);
    }

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from('profiles')
      .update({
        is_active: isActive,
        updated_at: new Date().toISOString(),
      })
      .eq('id', targetUserId)
      .select('id, email, first_name, last_name, role, is_active')
      .single();

    if (updateErr) {
      throw new AppError(`Failed to update user status: ${updateErr.message}`, 500);
    }

    await this.recordAuditLog({
      organizationId: null,
      userId: actorId,
      action: isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
      entityType: 'profile',
      entityId: targetUserId,
      oldValues: { is_active: existing.is_active },
      newValues: { is_active: isActive, target_email: existing.email },
      req,
    });

    return updated;
  }

  async listAuditLogs(filters?: { organizationId?: string; action?: string; limit?: number }) {
    const limit = Math.min(Math.max(filters?.limit || 50, 1), 200);
    let query = supabaseAdmin
      .from('audit_logs')
      .select(`
        id,
        organization_id,
        user_id,
        action,
        entity_type,
        entity_id,
        old_values,
        new_values,
        ip_address,
        created_at,
        profiles(email, first_name, last_name, role),
        organizations(name, code)
      `)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (filters?.organizationId) {
      query = query.eq('organization_id', filters.organizationId);
    }
    if (filters?.action) {
      query = query.eq('action', filters.action);
    }

    const { data, error } = await query;
    if (error) throw new AppError(`Failed to fetch audit logs: ${error.message}`, 500);
    return data || [];
  }
}

export const platformService = new PlatformService();
