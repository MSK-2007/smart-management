import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from './auditService.js';
import { CounterStatus } from '@smart-queue/shared';

export class CounterService {
  /**
   * List counters for a branch
   */
  async listCounters(branchId: string, departmentId?: string) {
    const supabase = getSupabaseAdmin();
    let query = supabase
      .from('counters')
      .select('*, departments(id, name, code), counter_services(service_id, services(*))')
      .eq('branch_id', branchId)
      .order('number');

    if (departmentId) {
      query = query.eq('department_id', departmentId);
    }

    const { data, error } = await query;
    if (error) {
      throw new AppError(`Failed to fetch counters: ${error.message}`, 500);
    }
    return data || [];
  }

  /**
   * Get single counter by ID
   */
  async getCounterById(counterId: string) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('counters')
      .select('*, departments(id, name), counter_services(service_id, services(*)), staff_assignments(*, staff(*, profiles(*)))')
      .eq('id', counterId)
      .single();

    if (error || !data) {
      throw new AppError('Counter not found', 404);
    }
    return data;
  }

  /**
   * Create a new counter and map services
   */
  async createCounter(
    data: {
      organizationId: string;
      branchId: string;
      departmentId?: string | null;
      name: string;
      number: string;
      status?: CounterStatus;
      serviceIds?: string[];
    },
    userId?: string
  ) {
    const supabase = getSupabaseAdmin();

    // Validate branch belongs to organization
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

    // Validate department belongs to branch if provided
    if (data.departmentId) {
      const { data: dept, error: deptErr } = await supabase
        .from('departments')
        .select('id, branch_id, organization_id')
        .eq('id', data.departmentId)
        .single();
      if (deptErr || !dept || dept.branch_id !== data.branchId) {
        throw new AppError('Department does not belong to the specified branch', 400);
      }
    }

    const { data: counter, error } = await supabase
      .from('counters')
      .insert({
        organization_id: data.organizationId,
        branch_id: data.branchId,
        department_id: data.departmentId || null,
        name: data.name,
        number: data.number,
        status: data.status || CounterStatus.OFFLINE,
        is_active: true,
      })
      .select()
      .single();

    if (error || !counter) {
      throw new AppError(`Failed to create counter: ${error?.message}`, 400);
    }

    // Map services to counter
    if (data.serviceIds && data.serviceIds.length > 0) {
      const mappings = data.serviceIds.map((serviceId) => ({
        counter_id: counter.id,
        service_id: serviceId,
      }));
      await supabase.from('counter_services').insert(mappings);
    }

    await recordAuditLog({
      organizationId: data.organizationId,
      userId,
      action: 'COUNTER_CREATED',
      entityType: 'COUNTER',
      entityId: counter.id,
      newValues: { name: counter.name, number: counter.number, status: counter.status },
    });

    return this.getCounterById(counter.id);
  }

  /**
   * Update counter details and service mappings
   */
  async updateCounter(
    counterId: string,
    data: {
      name?: string;
      number?: string;
      departmentId?: string | null;
      status?: CounterStatus;
      isActive?: boolean;
      serviceIds?: string[];
    },
    userId?: string
  ) {
    const supabase = getSupabaseAdmin();
    const existing = await this.getCounterById(counterId);

    if (data.departmentId) {
      const { data: dept, error: deptErr } = await supabase
        .from('departments')
        .select('id, branch_id')
        .eq('id', data.departmentId)
        .single();
      if (deptErr || !dept || dept.branch_id !== existing.branch_id) {
        throw new AppError('Department does not belong to this counter branch', 400);
      }
    }

    const updatePayload: Record<string, unknown> = {};
    if (data.name !== undefined) updatePayload.name = data.name;
    if (data.number !== undefined) updatePayload.number = data.number;
    if (data.departmentId !== undefined) updatePayload.department_id = data.departmentId;
    if (data.status !== undefined) updatePayload.status = data.status;
    if (data.isActive !== undefined) updatePayload.is_active = data.isActive;

    if (Object.keys(updatePayload).length > 0) {
      const { error } = await supabase
        .from('counters')
        .update(updatePayload)
        .eq('id', counterId);

      if (error) throw new AppError(`Failed to update counter: ${error.message}`, 400);
    }

    // Replace service mappings if provided
    if (data.serviceIds !== undefined) {
      await supabase.from('counter_services').delete().eq('counter_id', counterId);
      if (data.serviceIds.length > 0) {
        const mappings = data.serviceIds.map((serviceId) => ({
          counter_id: counterId,
          service_id: serviceId,
        }));
        await supabase.from('counter_services').insert(mappings);
      }
    }

    await recordAuditLog({
      userId,
      action: 'COUNTER_UPDATED',
      entityType: 'COUNTER',
      entityId: counterId,
      newValues: updatePayload,
    });

    return this.getCounterById(counterId);
  }

  /**
   * Update counter operational status (AVAILABLE, OCCUPIED, BREAK, OFFLINE)
   */
  async updateCounterStatus(counterId: string, status: CounterStatus, userId?: string) {
    const supabase = getSupabaseAdmin();

    const { data: updated, error } = await supabase
      .from('counters')
      .update({ status })
      .eq('id', counterId)
      .select()
      .single();

    if (error || !updated) {
      throw new AppError(`Failed to update status: ${error?.message}`, 400);
    }

    await recordAuditLog({
      userId,
      action: 'COUNTER_STATUS_CHANGED',
      entityType: 'COUNTER',
      entityId: counterId,
      newValues: { status },
    });

    return updated;
  }

  /**
   * Delete counter only when safe (no current ticket or active tickets)
   */
  async deleteCounter(counterId: string, userId?: string) {
    const supabase = getSupabaseAdmin();
    const existing = await this.getCounterById(counterId);

    if (existing.current_ticket_id) {
      throw new AppError(
        'Cannot delete counter while it is actively serving a ticket. Deactivate it instead.',
        409
      );
    }

    const { count: activeTickets } = await supabase
      .from('queue_tickets')
      .select('id', { count: 'exact', head: true })
      .eq('counter_id', counterId)
      .in('status', ['WAITING', 'CALLED', 'SERVING']);

    if ((activeTickets ?? 0) > 0) {
      throw new AppError(
        'Cannot delete counter while it is referenced by active queue tickets. Deactivate it instead.',
        409
      );
    }

    const { error } = await supabase.from('counters').delete().eq('id', counterId);
    if (error) {
      throw new AppError(
        `Cannot delete counter because it is referenced by existing records. Deactivate it instead. (${error.message})`,
        409
      );
    }

    await recordAuditLog({
      organizationId: existing.organization_id,
      userId,
      action: 'COUNTER_DELETED',
      entityType: 'COUNTER',
      entityId: counterId,
      oldValues: { name: existing.name, number: existing.number },
    });

    return { id: counterId, deleted: true };
  }
}

export const counterService = new CounterService();
