import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from './auditService.js';

export class DepartmentService {
  /**
   * List departments in a branch
   */
  async listDepartments(branchId: string, includeInactive = false) {
    const supabase = getSupabaseAdmin();
    let query = supabase
      .from('departments')
      .select('*, services(*)')
      .eq('branch_id', branchId)
      .order('name');

    if (!includeInactive) {
      query = query.eq('is_active', true);
    }

    const { data, error } = await query;
    if (error) throw new AppError(`Failed to fetch departments: ${error.message}`, 500);
    return data || [];
  }

  /**
   * Get single department by ID
   */
  async getDepartmentById(departmentId: string) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('departments')
      .select('*, services(*)')
      .eq('id', departmentId)
      .single();

    if (error || !data) {
      throw new AppError('Department not found', 404);
    }
    return data;
  }

  /**
   * Create department (validating branch belongs to organization)
   */
  async createDepartment(
    data: {
      organizationId: string;
      branchId: string;
      name: string;
      code: string;
      description?: string | null;
    },
    userId?: string
  ) {
    const supabase = getSupabaseAdmin();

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

    const { data: department, error } = await supabase
      .from('departments')
      .insert({
        organization_id: data.organizationId,
        branch_id: data.branchId,
        name: data.name,
        code: data.code,
        description: data.description || null,
        is_active: true,
      })
      .select()
      .single();

    if (error || !department) {
      throw new AppError(`Failed to create department: ${error?.message}`, 400);
    }

    await recordAuditLog({
      organizationId: data.organizationId,
      userId,
      action: 'DEPARTMENT_CREATED',
      entityType: 'DEPARTMENT',
      entityId: department.id,
      newValues: { name: department.name, code: department.code, branchId: data.branchId },
    });

    return department;
  }

  /**
   * Update department
   */
  async updateDepartment(
    departmentId: string,
    data: Partial<{
      name: string;
      code: string;
      description: string | null;
      isActive: boolean;
    }>,
    userId?: string
  ) {
    const supabase = getSupabaseAdmin();
    const existing = await this.getDepartmentById(departmentId);

    const payload: Record<string, unknown> = {};
    if (data.name !== undefined) payload.name = data.name;
    if (data.code !== undefined) payload.code = data.code;
    if (data.description !== undefined) payload.description = data.description;
    if (data.isActive !== undefined) payload.is_active = data.isActive;

    const { data: updated, error } = await supabase
      .from('departments')
      .update(payload)
      .eq('id', departmentId)
      .select()
      .single();

    if (error || !updated) {
      throw new AppError(`Failed to update department: ${error?.message}`, 400);
    }

    await recordAuditLog({
      organizationId: existing.organization_id,
      userId,
      action: 'DEPARTMENT_UPDATED',
      entityType: 'DEPARTMENT',
      entityId: departmentId,
      newValues: payload,
    });

    return updated;
  }

  /**
   * Delete department only when safe (no active tickets or appointments)
   */
  async deleteDepartment(departmentId: string, userId?: string) {
    const supabase = getSupabaseAdmin();
    const existing = await this.getDepartmentById(departmentId);

    const [{ count: activeTickets }, { count: activeAppts }] = await Promise.all([
      supabase
        .from('queue_tickets')
        .select('id', { count: 'exact', head: true })
        .eq('department_id', departmentId)
        .in('status', ['WAITING', 'CALLED', 'SERVING']),
      supabase
        .from('appointments')
        .select('id', { count: 'exact', head: true })
        .eq('department_id', departmentId)
        .in('status', ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS']),
    ]);

    if ((activeTickets ?? 0) > 0 || (activeAppts ?? 0) > 0) {
      throw new AppError(
        'Cannot delete department while it has active queue tickets or appointments. Deactivate it instead.',
        409
      );
    }

    const { error } = await supabase.from('departments').delete().eq('id', departmentId);
    if (error) {
      throw new AppError(
        `Cannot delete department because it is referenced by existing records. Deactivate it instead. (${error.message})`,
        409
      );
    }

    await recordAuditLog({
      organizationId: existing.organization_id,
      userId,
      action: 'DEPARTMENT_DELETED',
      entityType: 'DEPARTMENT',
      entityId: departmentId,
      oldValues: { name: existing.name, code: existing.code },
    });

    return { id: departmentId, deleted: true };
  }

  /**
   * List services in department
   */
  async listServices(departmentId?: string, organizationId?: string, includeInactive = false) {
    const supabase = getSupabaseAdmin();
    let query = supabase
      .from('services')
      .select('*, departments(id, name, branch_id, organization_id)');
    if (!includeInactive) {
      query = query.eq('is_active', true);
    }
    if (departmentId) query = query.eq('department_id', departmentId);
    if (organizationId) query = query.eq('organization_id', organizationId);

    const { data, error } = await query.order('name');
    if (error) throw new AppError(`Failed to fetch services: ${error.message}`, 500);
    return data || [];
  }

  /**
   * Get single service by ID (with parent department branch_id)
   */
  async getServiceById(serviceId: string) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('services')
      .select('*, departments(id, name, branch_id, organization_id)')
      .eq('id', serviceId)
      .single();

    if (error || !data) {
      throw new AppError('Service not found', 404);
    }
    return data;
  }

  /**
   * Create service (validating department belongs to organization)
   */
  async createService(
    data: {
      organizationId: string;
      departmentId: string;
      categoryId?: string | null;
      name: string;
      code: string;
      description?: string | null;
      prefix: string;
      estimatedDurationMinutes?: number;
      maxDailyTickets?: number;
    },
    userId?: string
  ) {
    const supabase = getSupabaseAdmin();

    const { data: dept, error: deptErr } = await supabase
      .from('departments')
      .select('id, organization_id, branch_id')
      .eq('id', data.departmentId)
      .single();

    if (deptErr || !dept) {
      throw new AppError('Target department not found', 404);
    }
    if (dept.organization_id !== data.organizationId) {
      throw new AppError('Department does not belong to the specified organization', 400);
    }

    const { data: service, error } = await supabase
      .from('services')
      .insert({
        organization_id: data.organizationId,
        department_id: data.departmentId,
        category_id: data.categoryId || null,
        name: data.name,
        code: data.code,
        description: data.description || null,
        prefix: data.prefix,
        estimated_duration_minutes: data.estimatedDurationMinutes || 15,
        max_daily_tickets: data.maxDailyTickets || 0,
        is_active: true,
      })
      .select()
      .single();

    if (error || !service) {
      throw new AppError(`Failed to create service: ${error?.message}`, 400);
    }

    await recordAuditLog({
      organizationId: data.organizationId,
      userId,
      action: 'SERVICE_CREATED',
      entityType: 'SERVICE',
      entityId: service.id,
      newValues: { name: service.name, code: service.code, departmentId: data.departmentId },
    });

    return service;
  }

  /**
   * Update service
   */
  async updateService(
    serviceId: string,
    data: Partial<{
      departmentId: string;
      categoryId: string | null;
      name: string;
      code: string;
      description: string | null;
      prefix: string;
      estimatedDurationMinutes: number;
      maxDailyTickets: number;
      isActive: boolean;
    }>,
    userId?: string
  ) {
    const supabase = getSupabaseAdmin();
    const existing = await this.getServiceById(serviceId);

    if (data.departmentId && data.departmentId !== existing.department_id) {
      const { data: targetDept, error: deptErr } = await supabase
        .from('departments')
        .select('id, organization_id')
        .eq('id', data.departmentId)
        .single();
      if (deptErr || !targetDept || targetDept.organization_id !== existing.organization_id) {
        throw new AppError('Target department must belong to the same organization', 400);
      }
    }

    const payload: Record<string, unknown> = {};
    if (data.departmentId !== undefined) payload.department_id = data.departmentId;
    if (data.categoryId !== undefined) payload.category_id = data.categoryId;
    if (data.name !== undefined) payload.name = data.name;
    if (data.code !== undefined) payload.code = data.code;
    if (data.description !== undefined) payload.description = data.description;
    if (data.prefix !== undefined) payload.prefix = data.prefix;
    if (data.estimatedDurationMinutes !== undefined) payload.estimated_duration_minutes = data.estimatedDurationMinutes;
    if (data.maxDailyTickets !== undefined) payload.max_daily_tickets = data.maxDailyTickets;
    if (data.isActive !== undefined) payload.is_active = data.isActive;

    const { data: updated, error } = await supabase
      .from('services')
      .update(payload)
      .eq('id', serviceId)
      .select()
      .single();

    if (error || !updated) {
      throw new AppError(`Failed to update service: ${error?.message}`, 400);
    }

    await recordAuditLog({
      organizationId: existing.organization_id,
      userId,
      action: 'SERVICE_UPDATED',
      entityType: 'SERVICE',
      entityId: serviceId,
      newValues: payload,
    });

    return updated;
  }

  /**
   * Delete service only when safe (no active tickets or appointments)
   */
  async deleteService(serviceId: string, userId?: string) {
    const supabase = getSupabaseAdmin();
    const existing = await this.getServiceById(serviceId);

    const [{ count: activeTickets }, { count: activeAppts }] = await Promise.all([
      supabase
        .from('queue_tickets')
        .select('id', { count: 'exact', head: true })
        .eq('service_id', serviceId)
        .in('status', ['WAITING', 'CALLED', 'SERVING']),
      supabase
        .from('appointments')
        .select('id', { count: 'exact', head: true })
        .eq('service_id', serviceId)
        .in('status', ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS']),
    ]);

    if ((activeTickets ?? 0) > 0 || (activeAppts ?? 0) > 0) {
      throw new AppError(
        'Cannot delete service while it has active queue tickets or appointments. Deactivate it instead.',
        409
      );
    }

    const { error } = await supabase.from('services').delete().eq('id', serviceId);
    if (error) {
      throw new AppError(
        `Cannot delete service because it is referenced by existing records. Deactivate it instead. (${error.message})`,
        409
      );
    }

    await recordAuditLog({
      organizationId: existing.organization_id,
      userId,
      action: 'SERVICE_DELETED',
      entityType: 'SERVICE',
      entityId: serviceId,
      oldValues: { name: existing.name, code: existing.code },
    });

    return { id: serviceId, deleted: true };
  }
}

export const departmentService = new DepartmentService();
