import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from './auditService.js';
import { UserRole, StaffStatus } from '@smart-queue/shared';

export class StaffService {
  /**
   * List all staff in an organization or specific branch
   */
  async listStaff(organizationId: string, branchId?: string) {
    const supabase = getSupabaseAdmin();
    let query = supabase
      .from('staff')
      .select('*, profiles(*), branches(id, name, code), departments(id, name), staff_assignments(*, counters(*))')
      .eq('organization_id', organizationId);

    if (branchId) {
      query = query.eq('branch_id', branchId);
    }

    const { data, error } = await query;
    if (error) {
      throw new AppError(`Failed to fetch staff: ${error.message}`, 500);
    }
    return data || [];
  }

  /**
   * Get single staff member by ID
   */
  async getStaffById(staffId: string) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('staff')
      .select('*, profiles(*), branches(*), departments(*), staff_assignments(*, counters(*))')
      .eq('id', staffId)
      .single();

    if (error || !data) {
      throw new AppError('Staff member not found', 404);
    }
    return data;
  }

  /**
   * Add new staff member (creates Supabase auth user, profile, staff record, and org membership)
   */
  async addStaff(
    data: {
      email: string;
      password: string;
      firstName: string;
      lastName: string;
      phone?: string | null;
      organizationId: string;
      branchId: string;
      departmentId?: string | null;
      employeeId: string;
      role: UserRole;
      skills?: string[];
    },
    adminUserId?: string
  ) {
    const supabase = getSupabaseAdmin();

    // 1. Create auth user
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: {
        first_name: data.firstName,
        last_name: data.lastName,
      },
    });

    if (authError || !authData.user) {
      throw new AppError(`Failed to create staff user account: ${authError?.message}`, 400);
    }

    const userId = authData.user.id;

    // 2. Insert into profiles
    const { error: profileError } = await supabase.from('profiles').insert({
      id: userId,
      email: data.email,
      first_name: data.firstName,
      last_name: data.lastName,
      phone: data.phone || null,
      role: data.role,
      is_active: true,
    });

    if (profileError) {
      await supabase.auth.admin.deleteUser(userId);
      throw new AppError(`Failed to create profile: ${profileError.message}`, 500);
    }

    // 3. Organization membership
    await supabase.from('organization_members').insert({
      organization_id: data.organizationId,
      user_id: userId,
      role: data.role,
      is_primary: true,
    });

    // 4. Staff record
    const { data: staff, error: staffError } = await supabase
      .from('staff')
      .insert({
        user_id: userId,
        organization_id: data.organizationId,
        branch_id: data.branchId,
        department_id: data.departmentId || null,
        employee_id: data.employeeId,
        role: data.role,
        status: StaffStatus.ACTIVE,
        skills: data.skills || [],
      })
      .select()
      .single();

    if (staffError || !staff) {
      throw new AppError(`Failed to create staff record: ${staffError?.message}`, 500);
    }

    await recordAuditLog({
      organizationId: data.organizationId,
      userId: adminUserId,
      action: 'STAFF_CREATED',
      entityType: 'STAFF',
      entityId: staff.id,
      newValues: { email: data.email, employeeId: data.employeeId, role: data.role, branchId: data.branchId },
    });

    return this.getStaffById(staff.id);
  }

  /**
   * Edit staff profile and assignment details
   */
  async updateStaff(
    staffId: string,
    data: {
      firstName?: string;
      lastName?: string;
      phone?: string | null;
      departmentId?: string | null;
      employeeId?: string;
      role?: UserRole;
      status?: StaffStatus;
      skills?: string[];
      isActive?: boolean;
    },
    adminUserId?: string
  ) {
    const supabase = getSupabaseAdmin();
    const current = await this.getStaffById(staffId);

    // Update staff table fields
    const staffPayload: Record<string, unknown> = {};
    if (data.departmentId !== undefined) staffPayload.department_id = data.departmentId;
    if (data.employeeId !== undefined) staffPayload.employee_id = data.employeeId;
    if (data.role !== undefined) staffPayload.role = data.role;
    if (data.status !== undefined) staffPayload.status = data.status;
    if (data.skills !== undefined) staffPayload.skills = data.skills;

    if (Object.keys(staffPayload).length > 0) {
      const { error } = await supabase.from('staff').update(staffPayload).eq('id', staffId);
      if (error) throw new AppError(`Failed to update staff record: ${error.message}`, 400);
    }

    // Update linked profile fields
    const profilePayload: Record<string, unknown> = {};
    if (data.firstName !== undefined) profilePayload.first_name = data.firstName;
    if (data.lastName !== undefined) profilePayload.last_name = data.lastName;
    if (data.phone !== undefined) profilePayload.phone = data.phone;
    if (data.role !== undefined) profilePayload.role = data.role;
    if (data.isActive !== undefined) profilePayload.is_active = data.isActive;

    if (Object.keys(profilePayload).length > 0) {
      await supabase.from('profiles').update(profilePayload).eq('id', current.user_id);
    }

    await recordAuditLog({
      organizationId: current.organization_id,
      userId: adminUserId,
      action: 'STAFF_UPDATED',
      entityType: 'STAFF',
      entityId: staffId,
      newValues: { ...staffPayload, ...profilePayload },
    });

    return this.getStaffById(staffId);
  }

  /**
   * Assign staff member to a counter (creates or updates active shift assignment)
   */
  async assignToCounter(staffId: string, counterId: string, adminUserId?: string) {
    const supabase = getSupabaseAdmin();

    // Verify counter belongs to the same branch as the staff member
    const staff = await this.getStaffById(staffId);
    const { data: counter, error: counterErr } = await supabase
      .from('counters')
      .select('branch_id, name, number')
      .eq('id', counterId)
      .single();

    if (counterErr || !counter) {
      throw new AppError('Counter not found', 404);
    }

    if (counter.branch_id !== staff.branch_id) {
      throw new AppError('Cannot assign staff to a counter at a different branch', 400);
    }

    // Deactivate previous active assignments for this staff
    await supabase
      .from('staff_assignments')
      .update({ is_active: false, shift_end: new Date().toISOString() })
      .eq('staff_id', staffId)
      .eq('is_active', true);

    // Deactivate previous active assignments for this counter
    await supabase
      .from('staff_assignments')
      .update({ is_active: false, shift_end: new Date().toISOString() })
      .eq('counter_id', counterId)
      .eq('is_active', true);

    // Create new active assignment
    const { data: assignment, error } = await supabase
      .from('staff_assignments')
      .insert({
        staff_id: staffId,
        counter_id: counterId,
        shift_start: new Date().toISOString(),
        is_active: true,
      })
      .select()
      .single();

    if (error || !assignment) {
      throw new AppError(`Failed to assign staff to counter: ${error?.message}`, 500);
    }

    // Optionally set counter status to AVAILABLE if it was OFFLINE
    await supabase
      .from('counters')
      .update({ status: 'AVAILABLE' })
      .eq('id', counterId)
      .eq('status', 'OFFLINE');

    await recordAuditLog({
      organizationId: staff.organization_id,
      userId: adminUserId,
      action: 'STAFF_ASSIGNED_TO_COUNTER',
      entityType: 'STAFF_ASSIGNMENT',
      entityId: assignment.id,
      newValues: { staffId, counterId },
    });

    return assignment;
  }
}

export const staffService = new StaffService();
