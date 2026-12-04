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
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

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
   * Add new staff member (creates Supabase auth user, profile, org membership, and staff record with rollback)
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
    const normalizedEmail = data.email.trim().toLowerCase();

    if (data.role === UserRole.SUPER_ADMIN || data.role === UserRole.CUSTOMER) {
      throw new AppError('Invalid role for staff creation', 403);
    }

    // 1. Validate branch belongs to organization
    const { data: branch, error: branchErr } = await supabase
      .from('branches')
      .select('id, organization_id')
      .eq('id', data.branchId)
      .single();

    if (branchErr || !branch) {
      throw new AppError('Target branch not found', 404);
    }
    if (branch.organization_id !== data.organizationId) {
      throw new AppError('Branch does not belong to the specified organization', 400);
    }

    // 2. Validate department belongs to branch if provided
    if (data.departmentId) {
      const { data: dept, error: deptErr } = await supabase
        .from('departments')
        .select('id, branch_id')
        .eq('id', data.departmentId)
        .single();
      if (deptErr || !dept || dept.branch_id !== data.branchId) {
        throw new AppError('Department does not belong to the specified branch', 400);
      }
    }

    // 3. Duplicate email pre-check
    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', normalizedEmail)
      .maybeSingle();

    if (existingProfile) {
      throw new AppError('An account with this email address already exists.', 409);
    }

    // 4. Create Supabase Auth user
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: normalizedEmail,
      password: data.password,
      email_confirm: true,
      user_metadata: {
        first_name: data.firstName,
        last_name: data.lastName,
      },
    });

    if (authError || !authData.user) {
      const msg = authError?.message || 'Unable to create auth account';
      const status = msg.toLowerCase().includes('already') || msg.toLowerCase().includes('exists') ? 409 : 400;
      throw new AppError(`Failed to create staff user account: ${msg}`, status);
    }

    const userId = authData.user.id;
    let profileCreated = false;
    let memberCreated = false;

    try {
      // 5. Insert into profiles
      const { error: profileError } = await supabase.from('profiles').insert({
        id: userId,
        email: normalizedEmail,
        first_name: data.firstName,
        last_name: data.lastName,
        phone: data.phone || null,
        role: data.role,
        is_active: true,
      });

      if (profileError) {
        throw new AppError(`Failed to create staff profile: ${profileError.message}`, 500);
      }
      profileCreated = true;

      // 6. Organization membership
      const { error: memberError } = await supabase.from('organization_members').insert({
        organization_id: data.organizationId,
        user_id: userId,
        role: data.role,
        is_primary: true,
      });

      if (memberError) {
        throw new AppError(`Failed to assign organization membership: ${memberError.message}`, 500);
      }
      memberCreated = true;

      // 7. Staff record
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
        const isDuplicateEmp = staffError?.message?.toLowerCase().includes('unique') || staffError?.code === '23505';
        throw new AppError(
          isDuplicateEmp
            ? 'A staff member with this Employee ID already exists in this organization.'
            : `Failed to create staff record: ${staffError?.message}`,
          isDuplicateEmp ? 409 : 400
        );
      }

      await recordAuditLog({
        organizationId: data.organizationId,
        userId: adminUserId,
        action: 'STAFF_CREATED',
        entityType: 'STAFF',
        entityId: staff.id,
        newValues: { email: normalizedEmail, employeeId: data.employeeId, role: data.role, branchId: data.branchId },
      });

      return this.getStaffById(staff.id);
    } catch (err) {
      // Compensating cleanup to avoid any orphaned records
      if (memberCreated) {
        await supabase
          .from('organization_members')
          .delete()
          .eq('organization_id', data.organizationId)
          .eq('user_id', userId);
      }
      if (profileCreated) {
        await supabase.from('profiles').delete().eq('id', userId);
      }
      await supabase.auth.admin.deleteUser(userId);
      throw err;
    }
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
      branchId?: string;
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

    if (data.role && (data.role === UserRole.SUPER_ADMIN || data.role === UserRole.CUSTOMER)) {
      throw new AppError('Invalid role assignment', 403);
    }

    const effectiveBranchId = data.branchId || current.branch_id;
    if (data.branchId && data.branchId !== current.branch_id) {
      const { data: branch, error: branchErr } = await supabase
        .from('branches')
        .select('id, organization_id')
        .eq('id', data.branchId)
        .single();
      if (branchErr || !branch || branch.organization_id !== current.organization_id) {
        throw new AppError('Target branch must belong to the same organization', 400);
      }
    }

    if (data.departmentId) {
      const { data: dept, error: deptErr } = await supabase
        .from('departments')
        .select('id, branch_id')
        .eq('id', data.departmentId)
        .single();
      if (deptErr || !dept || dept.branch_id !== effectiveBranchId) {
        throw new AppError('Target department must belong to the assigned branch', 400);
      }
    }

    const staffPayload: Record<string, unknown> = {};
    if (data.branchId !== undefined) staffPayload.branch_id = data.branchId;
    if (data.departmentId !== undefined) staffPayload.department_id = data.departmentId;
    if (data.employeeId !== undefined) staffPayload.employee_id = data.employeeId;
    if (data.role !== undefined) staffPayload.role = data.role;
    if (data.skills !== undefined) staffPayload.skills = data.skills;

    if (data.status !== undefined) {
      staffPayload.status = data.status;
    } else if (data.isActive !== undefined) {
      staffPayload.status = data.isActive ? StaffStatus.ACTIVE : StaffStatus.INACTIVE;
    }

    if (Object.keys(staffPayload).length > 0) {
      const { error } = await supabase.from('staff').update(staffPayload).eq('id', staffId);
      if (error) throw new AppError(`Failed to update staff record: ${error.message}`, 400);
    }

    // If branch changed or staff deactivated, clear active counter assignments
    if ((data.branchId && data.branchId !== current.branch_id) || data.isActive === false) {
      await supabase
        .from('staff_assignments')
        .update({ is_active: false, shift_end: new Date().toISOString() })
        .eq('staff_id', staffId)
        .eq('is_active', true);
    }

    const profilePayload: Record<string, unknown> = {};
    if (data.firstName !== undefined) profilePayload.first_name = data.firstName;
    if (data.lastName !== undefined) profilePayload.last_name = data.lastName;
    if (data.phone !== undefined) profilePayload.phone = data.phone;
    if (data.role !== undefined) profilePayload.role = data.role;
    if (data.isActive !== undefined) profilePayload.is_active = data.isActive;

    if (Object.keys(profilePayload).length > 0) {
      const { error: profErr } = await supabase
        .from('profiles')
        .update(profilePayload)
        .eq('id', current.user_id);
      if (profErr) throw new AppError(`Failed to update staff profile: ${profErr.message}`, 400);
    }

    if (data.role !== undefined) {
      await supabase
        .from('organization_members')
        .update({ role: data.role })
        .eq('organization_id', current.organization_id)
        .eq('user_id', current.user_id);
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

    const staff = await this.getStaffById(staffId);
    const { data: counter, error: counterErr } = await supabase
      .from('counters')
      .select('branch_id, organization_id, name, number')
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
