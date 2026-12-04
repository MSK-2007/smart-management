import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from './auditService.js';
import { Branch, BranchSettings } from '@smart-queue/shared';

export class BranchService {
  /**
   * List active branches for customer/kiosk catalog (strictly belonging to active organizations)
   */
  async listPublicBranches(
    organizationId?: string,
    filters?: { search?: string; location?: string }
  ) {
    const supabase = getSupabaseAdmin();
    let query = supabase
      .from('branches')
      .select(
        'id, organization_id, name, code, address_line1, address_line2, city, state, postal_code, country, phone, email, is_active, organizations!inner(id, name, code, website, is_active)'
      )
      .eq('is_active', true)
      .eq('organizations.is_active', true)
      .order('name');

    if (organizationId) {
      query = query.eq('organization_id', organizationId);
    }

    const { data, error } = await query;
    if (error) {
      throw new AppError(`Failed to fetch active branches: ${error.message}`, 500);
    }

    let result = data || [];
    const search = filters?.search?.trim().toLowerCase();
    if (search) {
      result = result.filter(
        (b: any) =>
          b.name?.toLowerCase().includes(search) ||
          b.code?.toLowerCase().includes(search) ||
          b.city?.toLowerCase().includes(search) ||
          b.state?.toLowerCase().includes(search) ||
          b.address_line1?.toLowerCase().includes(search)
      );
    }

    const location = filters?.location?.trim().toLowerCase();
    if (location) {
      result = result.filter(
        (b: any) =>
          b.city?.toLowerCase().includes(location) ||
          b.state?.toLowerCase().includes(location) ||
          b.postal_code?.toLowerCase().includes(location)
      );
    }

    return result;
  }

  /**
   * Get public branch details (strictly active branch & active organization)
   */
  async getPublicBranchById(branchId: string) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('branches')
      .select(
        'id, organization_id, name, code, address_line1, address_line2, city, state, postal_code, country, phone, email, is_active, organizations!inner(id, name, code, website, is_active), branch_settings(timezone, operating_hours, max_capacity, allow_walkins, allow_appointments), departments(id, name, code, description, is_active)'
      )
      .eq('id', branchId)
      .eq('is_active', true)
      .eq('organizations.is_active', true)
      .single();

    if (error || !data) {
      throw new AppError('Branch not found', 404);
    }

    return {
      ...data,
      departments: Array.isArray((data as any).departments)
        ? (data as any).departments.filter((d: any) => d.is_active === true)
        : [],
    };
  }

  /**
   * List all branches for an organization
   */
  async listBranches(organizationId: string, includeInactive = false) {
    const supabase = getSupabaseAdmin();
    let query = supabase
      .from('branches')
      .select('*, branch_settings(*)')
      .eq('organization_id', organizationId)
      .order('name');

    if (!includeInactive) {
      query = query.eq('is_active', true);
    }

    const { data, error } = await query;
    if (error) {
      throw new AppError(`Failed to fetch branches: ${error.message}`, 500);
    }
    return data || [];
  }

  /**
   * Get single branch by ID with settings
   */
  async getBranchById(branchId: string) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('branches')
      .select('*, branch_settings(*), departments(*), counters(*)')
      .eq('id', branchId)
      .single();

    if (error || !data) {
      throw new AppError('Branch not found', 404);
    }
    return data;
  }

  /**
   * Create a new branch with initial settings
   */
  async createBranch(
    data: {
      organizationId: string;
      name: string;
      code: string;
      addressLine1: string;
      addressLine2?: string | null;
      city: string;
      state: string;
      postalCode: string;
      country?: string;
      phone?: string | null;
      email?: string | null;
      settings?: Partial<BranchSettings>;
    },
    userId?: string
  ) {
    const supabase = getSupabaseAdmin();

    // 1. Create branch record
    const { data: branch, error: branchError } = await supabase
      .from('branches')
      .insert({
        organization_id: data.organizationId,
        name: data.name,
        code: data.code,
        address_line1: data.addressLine1,
        address_line2: data.addressLine2 || null,
        city: data.city,
        state: data.state,
        postal_code: data.postalCode,
        country: data.country || 'India',
        phone: data.phone || null,
        email: data.email || null,
        is_active: true,
      })
      .select()
      .single();

    if (branchError || !branch) {
      throw new AppError(`Failed to create branch: ${branchError?.message}`, 400);
    }

    // 2. Initialize default branch settings
    const defaultHours = [
      { day: 'MONDAY', is_open: true, open_time: '09:00', close_time: '17:00' },
      { day: 'TUESDAY', is_open: true, open_time: '09:00', close_time: '17:00' },
      { day: 'WEDNESDAY', is_open: true, open_time: '09:00', close_time: '17:00' },
      { day: 'THURSDAY', is_open: true, open_time: '09:00', close_time: '17:00' },
      { day: 'FRIDAY', is_open: true, open_time: '09:00', close_time: '17:00' },
      { day: 'SATURDAY', is_open: true, open_time: '09:00', close_time: '13:00' },
      { day: 'SUNDAY', is_open: false, open_time: '00:00', close_time: '00:00' },
    ];

    const { data: settings } = await supabase
      .from('branch_settings')
      .insert({
        branch_id: branch.id,
        operating_hours: data.settings?.operating_hours || defaultHours,
        holidays: data.settings?.holidays || [],
        timezone: data.settings?.timezone || 'Asia/Kolkata',
        max_capacity: data.settings?.max_capacity || 500,
        allow_walkins: data.settings?.allow_walkins ?? true,
        allow_appointments: data.settings?.allow_appointments ?? true,
        estimated_wait_calculation_method: data.settings?.estimated_wait_calculation_method || 'HISTORICAL',
        no_show_timeout_minutes: data.settings?.no_show_timeout_minutes || 15,
      })
      .select()
      .single();

    await recordAuditLog({
      organizationId: data.organizationId,
      userId,
      action: 'BRANCH_CREATED',
      entityType: 'BRANCH',
      entityId: branch.id,
      newValues: { name: branch.name, code: branch.code },
    });

    return { ...branch, branch_settings: settings };
  }

  /**
   * Update branch information
   */
  async updateBranch(
    branchId: string,
    data: Partial<{
      name: string;
      code: string;
      addressLine1: string;
      addressLine2: string | null;
      city: string;
      state: string;
      postalCode: string;
      country: string;
      phone: string | null;
      email: string | null;
      isActive: boolean;
      settings: Partial<BranchSettings>;
    }>,
    userId?: string
  ) {
    const supabase = getSupabaseAdmin();

    const updatePayload: Record<string, unknown> = {};
    if (data.name !== undefined) updatePayload.name = data.name;
    if (data.code !== undefined) updatePayload.code = data.code;
    if (data.addressLine1 !== undefined) updatePayload.address_line1 = data.addressLine1;
    if (data.addressLine2 !== undefined) updatePayload.address_line2 = data.addressLine2;
    if (data.city !== undefined) updatePayload.city = data.city;
    if (data.state !== undefined) updatePayload.state = data.state;
    if (data.postalCode !== undefined) updatePayload.postal_code = data.postalCode;
    if (data.country !== undefined) updatePayload.country = data.country;
    if (data.phone !== undefined) updatePayload.phone = data.phone;
    if (data.email !== undefined) updatePayload.email = data.email;
    if (data.isActive !== undefined) updatePayload.is_active = data.isActive;

    let branch = null;
    if (Object.keys(updatePayload).length > 0) {
      const { data: updated, error } = await supabase
        .from('branches')
        .update(updatePayload)
        .eq('id', branchId)
        .select()
        .single();

      if (error) throw new AppError(`Failed to update branch: ${error.message}`, 400);
      branch = updated;
    }

    if (data.settings) {
      const settingsPayload: Record<string, unknown> = {};
      if (data.settings.operating_hours !== undefined) settingsPayload.operating_hours = data.settings.operating_hours;
      if (data.settings.holidays !== undefined) settingsPayload.holidays = data.settings.holidays;
      if (data.settings.timezone !== undefined) settingsPayload.timezone = data.settings.timezone;
      if (data.settings.max_capacity !== undefined) settingsPayload.max_capacity = data.settings.max_capacity;
      if (data.settings.allow_walkins !== undefined) settingsPayload.allow_walkins = data.settings.allow_walkins;
      if (data.settings.allow_appointments !== undefined) settingsPayload.allow_appointments = data.settings.allow_appointments;
      if (data.settings.no_show_timeout_minutes !== undefined) settingsPayload.no_show_timeout_minutes = data.settings.no_show_timeout_minutes;

      await supabase
        .from('branch_settings')
        .update(settingsPayload)
        .eq('branch_id', branchId);
    }

    await recordAuditLog({
      userId,
      action: 'BRANCH_UPDATED',
      entityType: 'BRANCH',
      entityId: branchId,
      newValues: updatePayload,
    });

    return this.getBranchById(branchId);
  }

  /**
   * Deactivate a branch
   */
  async deactivateBranch(branchId: string, userId?: string) {
    return this.updateBranch(branchId, { isActive: false }, userId);
  }

  /**
   * Permanently delete a branch only when safe (no active tickets or appointments)
   */
  async deleteBranch(branchId: string, userId?: string) {
    const supabase = getSupabaseAdmin();
    const existing = await this.getBranchById(branchId);

    const [{ count: activeTicketCount }, { count: activeApptCount }] = await Promise.all([
      supabase
        .from('queue_tickets')
        .select('id', { count: 'exact', head: true })
        .eq('branch_id', branchId)
        .in('status', ['WAITING', 'CALLED', 'SERVING']),
      supabase
        .from('appointments')
        .select('id', { count: 'exact', head: true })
        .eq('branch_id', branchId)
        .in('status', ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS']),
    ]);

    if ((activeTicketCount ?? 0) > 0 || (activeApptCount ?? 0) > 0) {
      throw new AppError(
        'Cannot delete branch while it has active queue tickets or appointments. Deactivate it instead.',
        409
      );
    }

    const { error } = await supabase.from('branches').delete().eq('id', branchId);
    if (error) {
      throw new AppError(
        `Cannot delete branch because it is referenced by existing records. Deactivate it instead. (${error.message})`,
        409
      );
    }

    await recordAuditLog({
      organizationId: existing.organization_id,
      userId,
      action: 'BRANCH_DELETED',
      entityType: 'BRANCH',
      entityId: branchId,
      oldValues: { name: existing.name, code: existing.code },
    });

    return { id: branchId, deleted: true };
  }
}

export const branchService = new BranchService();
