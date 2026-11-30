import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';

export class DepartmentService {
  /**
   * List departments in a branch
   */
  async listDepartments(branchId: string) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('departments')
      .select('*, services(*)')
      .eq('branch_id', branchId)
      .eq('is_active', true)
      .order('name');

    if (error) throw new AppError(`Failed to fetch departments: ${error.message}`, 500);
    return data || [];
  }

  /**
   * Create department
   */
  async createDepartment(data: {
    organizationId: string;
    branchId: string;
    name: string;
    code: string;
    description?: string | null;
  }) {
    const supabase = getSupabaseAdmin();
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
    return department;
  }

  /**
   * List services in department
   */
  async listServices(departmentId?: string, organizationId?: string) {
    const supabase = getSupabaseAdmin();
    let query = supabase.from('services').select('*, departments(name, branch_id)').eq('is_active', true);
    if (departmentId) query = query.eq('department_id', departmentId);
    if (organizationId) query = query.eq('organization_id', organizationId);

    const { data, error } = await query.order('name');
    if (error) throw new AppError(`Failed to fetch services: ${error.message}`, 500);
    return data || [];
  }

  /**
   * Create service
   */
  async createService(data: {
    organizationId: string;
    departmentId: string;
    name: string;
    code: string;
    description?: string | null;
    prefix: string;
    estimatedDurationMinutes?: number;
    maxDailyTickets?: number;
  }) {
    const supabase = getSupabaseAdmin();
    const { data: service, error } = await supabase
      .from('services')
      .insert({
        organization_id: data.organizationId,
        department_id: data.departmentId,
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
    return service;
  }
}

export const departmentService = new DepartmentService();
