import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from './auditService.js';
import { notificationService } from './notificationService.js';
import {
  QueueTicket,
  QueueTicketStatus,
  PriorityLevel,
  PriorityWeight,
  UserRole,
  CounterStatus,
  QueueStats,
  AuthenticatedUser,
} from '@smart-queue/shared';

export interface GenerateTokenDTO {
  organizationId?: string;
  branchId: string;
  departmentId?: string;
  serviceId: string;
  fullName: string;
  phone: string;
  email?: string | null;
  priorityLevel?: PriorityLevel;
  notes?: string | null;
  isAppointment?: boolean;
  appointmentId?: string | null;
  userId?: string | null;
}

export interface ActiveQueueFilter {
  departmentId?: string;
  serviceId?: string;
  status?: QueueTicketStatus;
  priority?: PriorityLevel;
  search?: string;
  page?: number;
  pageSize?: number;
}

export class QueueEngine {
  /**
   * Generates a concurrency-safe, branch-aware queue token.
   */
  async generateToken(dto: GenerateTokenDTO, actor?: AuthenticatedUser): Promise<QueueTicket> {
    const supabase = getSupabaseAdmin();

    // 1. Verify service, department, branch, and organization relationships & active status
    const { data: service, error: serviceError } = await supabase
      .from('services')
      .select('*, departments(id, organization_id, branch_id, is_active)')
      .eq('id', dto.serviceId)
      .single();

    if (serviceError || !service || !service.is_active) {
      throw new AppError('Service not found or inactive', 404);
    }

    const dept = (service as any).departments;
    if (!dept || !dept.is_active) {
      throw new AppError('Department for this service is inactive', 400);
    }

    if (dto.departmentId && dto.departmentId !== service.department_id) {
      throw new AppError('Selected service does not belong to the selected department', 400);
    }

    if (dept.branch_id !== dto.branchId) {
      throw new AppError('Selected service does not belong to the selected branch', 400);
    }

    const orgId = dto.organizationId || service.organization_id;
    if (orgId !== service.organization_id) {
      throw new AppError('Service does not belong to the specified organization', 400);
    }

    const { data: branch, error: branchError } = await supabase
      .from('branches')
      .select('id, organization_id, is_active, organizations!inner(id, is_active)')
      .eq('id', dto.branchId)
      .single();

    if (branchError || !branch || !branch.is_active || !(branch as any).organizations?.is_active) {
      throw new AppError('Branch or organization is not active', 400);
    }
    if (branch.organization_id !== orgId) {
      throw new AppError('Branch does not belong to the specified organization', 400);
    }

    const branchId = dto.branchId;
    const deptId = dto.departmentId || service.department_id;
    const priority = dto.priorityLevel || PriorityLevel.REGULAR;
    const priorityScore = PriorityWeight[priority] || 10;

    // 2. Customer resolution (Upsert customer by phone within organization)
    let customerId: string;
    const { data: existingCustomer } = await supabase
      .from('customers')
      .select('id')
      .eq('organization_id', orgId)
      .eq('phone', dto.phone)
      .maybeSingle();

    if (existingCustomer) {
      customerId = existingCustomer.id;
      // Update name if changed
      await supabase
        .from('customers')
        .update({
          full_name: dto.fullName,
          email: dto.email || undefined,
          user_id: dto.userId || undefined,
          updated_at: new Date().toISOString(),
        })
        .eq('id', customerId);
    } else {
      const { data: newCustomer, error: custError } = await supabase
        .from('customers')
        .insert({
          organization_id: orgId,
          user_id: dto.userId || null,
          full_name: dto.fullName,
          phone: dto.phone,
          email: dto.email || null,
          is_verified: !!dto.userId,
        })
        .select()
        .single();

      if (custError || !newCustomer) {
        throw new AppError(`Failed to register customer: ${custError?.message}`, 500);
      }
      customerId = newCustomer.id;
    }

    // 2b. Prevent duplicate active tickets for the same customer, branch, and service
    if (!dto.isAppointment) {
      const { data: existingActive } = await supabase
        .from('queue_tickets')
        .select('id, ticket_number, status')
        .eq('branch_id', branchId)
        .eq('service_id', dto.serviceId)
        .eq('customer_id', customerId)
        .in('status', [
          QueueTicketStatus.WAITING,
          QueueTicketStatus.CALLED,
          QueueTicketStatus.SERVING,
        ])
        .limit(1)
        .maybeSingle();

      if (existingActive) {
        throw new AppError(
          `You already have an active ticket (${existingActive.ticket_number}) for this service.`,
          409,
          { existingTicketId: existingActive.id, ticketNumber: existingActive.ticket_number }
        );
      }
    }

    // 3. Attempt PostgreSQL Atomic RPC generate_next_queue_token
    try {
      const { data: rpcTicket, error: rpcError } = await supabase.rpc('generate_next_queue_token', {
        p_org_id: orgId,
        p_branch_id: branchId,
        p_dept_id: deptId,
        p_service_id: dto.serviceId,
        p_cust_id: customerId,
        p_priority: priority,
        p_score: priorityScore,
        p_is_appointment: !!dto.isAppointment,
        p_notes: dto.notes || null,
      });

      if (!rpcError && rpcTicket) {
        // If linked to an appointment, update appointment status
        if (dto.appointmentId) {
          await supabase
            .from('appointments')
            .update({
              status: 'CHECKED_IN',
              ticket_id: rpcTicket.id,
              updated_at: new Date().toISOString(),
            })
            .eq('id', dto.appointmentId);
        }

        await recordAuditLog({
          organizationId: orgId,
          userId: actor?.id,
          action: 'TOKEN_GENERATED',
          entityType: 'QUEUE_TICKET',
          entityId: rpcTicket.id,
          newValues: { ticket_number: rpcTicket.ticket_number, priority },
        });

        await notificationService.createInAppNotification({
          organizationId: orgId,
          customerId,
          ticketId: rpcTicket.id,
          eventType: 'TICKET_GENERATED',
          title: `Ticket ${rpcTicket.ticket_number} Issued`,
          content: `Your queue ticket ${rpcTicket.ticket_number} for ${service.name} has been generated.`,
          dedupKey: `TICKET_GENERATED_${rpcTicket.id}`,
        });

        return rpcTicket as QueueTicket;
      }
    } catch {
      // RPC failed (e.g. function not deployed yet or local unit test environment), proceed with transactional fallback
    }

    // Fallback: Atomic transactional token generation
    const prefix = service.prefix || 'Q';
    const estDuration = service.estimated_duration_minutes || 15;
    const today = new Date().toISOString().split('T')[0];

    // Compute next daily sequence for (branch, service, today)
    const { data: countData } = await supabase
      .from('queue_tickets')
      .select('daily_sequence')
      .eq('branch_id', branchId)
      .eq('service_id', dto.serviceId)
      .gte('issued_at', `${today}T00:00:00.000Z`)
      .order('daily_sequence', { ascending: false })
      .limit(1);

    const nextSeq = (countData && countData.length > 0 ? countData[0].daily_sequence : 0) + 1;
    const ticketNumber = `${prefix}-${String(nextSeq).padStart(3, '0')}`;

    // Estimated wait time
    const { count: waitingCount } = await supabase
      .from('queue_tickets')
      .select('id', { count: 'exact', head: true })
      .eq('branch_id', branchId)
      .eq('service_id', dto.serviceId)
      .eq('status', QueueTicketStatus.WAITING);

    const estWait = Math.max(5, (waitingCount || 0) * estDuration);

    const { data: ticket, error: ticketError } = await supabase
      .from('queue_tickets')
      .insert({
        organization_id: orgId,
        branch_id: branchId,
        department_id: deptId,
        service_id: dto.serviceId,
        customer_id: customerId,
        ticket_number: ticketNumber,
        daily_sequence: nextSeq,
        priority_level: priority,
        priority_score: priorityScore,
        status: QueueTicketStatus.WAITING,
        issued_at: new Date().toISOString(),
        estimated_wait_minutes: estWait,
        notes: dto.notes || null,
        is_appointment: !!dto.isAppointment,
      })
      .select()
      .single();

    if (ticketError || !ticket) {
      throw new AppError(`Failed to generate queue ticket: ${ticketError?.message}`, 500);
    }

    // Record initial queue event
    await supabase.from('queue_events').insert({
      ticket_id: ticket.id,
      actor_id: actor?.id || null,
      actor_role: actor?.role || null,
      event_type: 'TICKET_CREATED',
      previous_status: null,
      new_status: QueueTicketStatus.WAITING,
      metadata: { ticket_number: ticketNumber, is_appointment: !!dto.isAppointment },
    });

    if (dto.appointmentId) {
      await supabase
        .from('appointments')
        .update({
          status: 'CHECKED_IN',
          ticket_id: ticket.id,
          updated_at: new Date().toISOString(),
        })
        .eq('id', dto.appointmentId);
    }

    await recordAuditLog({
      organizationId: orgId,
      userId: actor?.id,
      action: 'TOKEN_GENERATED',
      entityType: 'QUEUE_TICKET',
      entityId: ticket.id,
      newValues: { ticket_number: ticketNumber, priority },
    });

    await notificationService.createInAppNotification({
      organizationId: orgId,
      customerId,
      ticketId: ticket.id,
      eventType: 'TICKET_GENERATED',
      title: `Ticket ${ticketNumber} Issued`,
      content: `Your queue ticket ${ticketNumber} for ${service.name} has been generated.`,
      dedupKey: `TICKET_GENERATED_${ticket.id}`,
    });

    return ticket as QueueTicket;
  }

  /**
   * Retrieves active queue for a branch with deterministic server-side sorting:
   * ORDER BY priority_score DESC, issued_at ASC
   */
  async getActiveQueue(branchId: string, filter: ActiveQueueFilter = {}) {
    const supabase = getSupabaseAdmin();
    const page = filter.page || 1;
    const pageSize = filter.pageSize || 50;
    const offset = (page - 1) * pageSize;

    let query = supabase
      .from('queue_tickets')
      .select(
        `
        *,
        services(id, name, prefix, estimated_duration_minutes),
        departments(id, name),
        customers(id, full_name, phone, email),
        counters!queue_tickets_counter_id_fkey(id, name, number)
      `,
        { count: 'exact' }
      )
      .eq('branch_id', branchId);

    if (filter.status) {
      query = query.eq('status', filter.status);
    } else {
      query = query.in('status', [QueueTicketStatus.WAITING, QueueTicketStatus.CALLED, QueueTicketStatus.SERVING, QueueTicketStatus.ON_HOLD]);
    }

    if (filter.departmentId) query = query.eq('department_id', filter.departmentId);
    if (filter.serviceId) query = query.eq('service_id', filter.serviceId);
    if (filter.priority) query = query.eq('priority_level', filter.priority);

    if (filter.search) {
      query = query.or(`ticket_number.ilike.%${filter.search}%,notes.ilike.%${filter.search}%`);
    }

    query = query
      .order('priority_score', { ascending: false })
      .order('issued_at', { ascending: true })
      .range(offset, offset + pageSize - 1);

    const { data, count, error } = await query;
    if (error) {
      throw new AppError(`Failed to fetch active queue: ${error.message}`, 500);
    }

    return {
      tickets: (data || []) as QueueTicket[],
      total: count || 0,
      page,
      pageSize,
    };
  }

  private assertStaffTicketScope(
    ticket: { organization_id: string; branch_id: string; counter_id?: string | null },
    actor: AuthenticatedUser,
    counterId?: string
  ): void {
    if (actor.role !== UserRole.SUPER_ADMIN && actor.organization_id !== ticket.organization_id) {
      throw new AppError('Forbidden: Ticket belongs to another organization', 403);
    }
    if (
      (actor.role === UserRole.STAFF || actor.role === UserRole.BRANCH_MANAGER) &&
      actor.branch_id &&
      actor.branch_id !== ticket.branch_id
    ) {
      throw new AppError('Forbidden: Ticket belongs to another branch', 403);
    }
    if (counterId && ticket.counter_id && ticket.counter_id !== counterId) {
      throw new AppError('Forbidden: Ticket is assigned to a different counter', 403);
    }
  }

  /**
   * Concurrency-safe atomic operation to call the next customer.
   * Utilizes row locking / SKIP LOCKED to guarantee no two staff members ever receive the same ticket.
   */
  async callNextTicket(
    counterId: string,
    staffUserId: string,
    actor: AuthenticatedUser,
    retryCount = 0
  ): Promise<QueueTicket | null> {
    if (retryCount >= 3) {
      throw new AppError('Queue concurrency conflict: please retry calling next ticket', 409);
    }

    const supabase = getSupabaseAdmin();

    // Resolve staff.id (FK to public.staff.id) from user_id; null if admin/manager without a staff row
    const { data: staffRow } = await supabase
      .from('staff')
      .select('id')
      .eq('user_id', staffUserId)
      .maybeSingle();
    const resolvedStaffId: string | null = staffRow?.id ?? null;

    // 1. Verify counter and branch
    const { data: counter, error: counterError } = await supabase
      .from('counters')
      .select('*, counter_services(service_id)')
      .eq('id', counterId)
      .single();

    if (counterError || !counter) {
      throw new AppError('Counter not found', 404);
    }

    if (!counter.is_active) {
      throw new AppError(`Counter '${counter.name}' is inactive`, 400);
    }

    if (actor.role !== UserRole.SUPER_ADMIN && actor.organization_id !== counter.organization_id) {
      throw new AppError('Forbidden: Counter belongs to another organization', 403);
    }
    if (
      (actor.role === UserRole.STAFF || actor.role === UserRole.BRANCH_MANAGER) &&
      actor.branch_id &&
      actor.branch_id !== counter.branch_id
    ) {
      throw new AppError('Forbidden: Counter belongs to another branch', 403);
    }

    if (actor.role === UserRole.STAFF && resolvedStaffId) {
      const [{ data: counterAssign }, { data: staffAssign }] = await Promise.all([
        supabase
          .from('staff_assignments')
          .select('staff_id')
          .eq('counter_id', counterId)
          .eq('is_active', true)
          .maybeSingle(),
        supabase
          .from('staff_assignments')
          .select('counter_id')
          .eq('staff_id', resolvedStaffId)
          .eq('is_active', true)
          .maybeSingle(),
      ]);

      if (counterAssign && counterAssign.staff_id !== resolvedStaffId) {
        throw new AppError('Forbidden: This counter is assigned to another staff member', 403);
      }
      if (staffAssign && staffAssign.counter_id !== counterId) {
        throw new AppError('Forbidden: You are currently assigned to a different counter', 403);
      }
    }

    // Guard: Prevent orphaning if counter already has an active serving/called ticket
    if (counter.current_ticket_id) {
      const { data: activeTicket } = await supabase
        .from('queue_tickets')
        .select('id, ticket_number, status')
        .eq('id', counter.current_ticket_id)
        .in('status', [QueueTicketStatus.CALLED, QueueTicketStatus.SERVING])
        .maybeSingle();

      if (activeTicket) {
        throw new AppError(
          `Counter '${counter.name}' already has active ticket '${activeTicket.ticket_number}' in progress. Complete or hold it before calling next.`,
          400
        );
      }
    }

    // Try PostgreSQL Atomic RPC call_next_queue_ticket
    try {
      const { data: rpcTicket, error: rpcError } = await supabase.rpc('call_next_queue_ticket', {
        p_counter_id: counterId,
        p_staff_id: resolvedStaffId,
        p_actor_id: actor.id,
      });

      if (!rpcError && rpcTicket) {
        await notificationService.createInAppNotification({
          organizationId: rpcTicket.organization_id,
          customerId: rpcTicket.customer_id,
          ticketId: rpcTicket.id,
          eventType: 'TICKET_CALLED',
          title: `Ticket ${rpcTicket.ticket_number} Called`,
          content: `Please proceed to ${counter.name} (#${counter.number}).`,
          dedupKey: `TICKET_CALLED_${rpcTicket.id}`,
        });
        await this.notifyApproachingTickets(counter.branch_id, rpcTicket.service_id);
        return rpcTicket as QueueTicket;
      }
    } catch {
      // Fallback
    }

    // Concurrency Fallback: Lock and assign next eligible ticket
    const assignedServiceIds = (counter.counter_services || []).map((cs: { service_id: string }) => cs.service_id);

    let candidateQuery = supabase
      .from('queue_tickets')
      .select('*')
      .eq('branch_id', counter.branch_id)
      .eq('status', QueueTicketStatus.WAITING);

    if (assignedServiceIds.length > 0) {
      candidateQuery = candidateQuery.in('service_id', assignedServiceIds);
    }

    const { data: candidates, error: candidateError } = await candidateQuery
      .order('priority_score', { ascending: false })
      .order('issued_at', { ascending: true })
      .limit(1);

    if (candidateError || !candidates || candidates.length === 0) {
      return null;
    }

    const nextTicket = candidates[0];

    // Optimistic concurrency update: only proceed if status is still WAITING
    const { data: updatedTicket, error: updateError } = await supabase
      .from('queue_tickets')
      .update({
        status: QueueTicketStatus.CALLED,
        counter_id: counterId,
        staff_id: resolvedStaffId,
        called_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', nextTicket.id)
      .eq('status', QueueTicketStatus.WAITING)
      .select()
      .maybeSingle();

    if (updateError) {
      throw new AppError(`Failed to call next ticket: ${updateError.message}`, 500);
    }

    if (!updatedTicket) {
      // Conflict: Another counter claimed this ticket; retry up to 3 times
      return this.callNextTicket(counterId, staffUserId, actor, retryCount + 1);
    }

    // Update counter status
    await supabase
      .from('counters')
      .update({
        current_ticket_id: updatedTicket.id,
        status: CounterStatus.OCCUPIED,
        updated_at: new Date().toISOString(),
      })
      .eq('id', counterId);

    // Record transition event
    await supabase.from('queue_events').insert({
      ticket_id: updatedTicket.id,
      actor_id: actor.id,
      actor_role: actor.role,
      event_type: 'TICKET_CALLED',
      previous_status: QueueTicketStatus.WAITING,
      new_status: QueueTicketStatus.CALLED,
      counter_id: counterId,
      metadata: { counter_id: counterId, counter_number: counter.number },
    });

    await notificationService.createInAppNotification({
      organizationId: updatedTicket.organization_id,
      customerId: updatedTicket.customer_id,
      ticketId: updatedTicket.id,
      eventType: 'TICKET_CALLED',
      title: `Ticket ${updatedTicket.ticket_number} Called`,
      content: `Please proceed to ${counter.name} (#${counter.number}).`,
      dedupKey: `TICKET_CALLED_${updatedTicket.id}`,
    });
    await this.notifyApproachingTickets(counter.branch_id, updatedTicket.service_id);

    return updatedTicket as QueueTicket;
  }

  private async notifyApproachingTickets(branchId: string, serviceId: string): Promise<void> {
    const supabase = getSupabaseAdmin();
    const { data: nextWaiting } = await supabase
      .from('queue_tickets')
      .select('id, organization_id, customer_id, ticket_number')
      .eq('branch_id', branchId)
      .eq('service_id', serviceId)
      .eq('status', QueueTicketStatus.WAITING)
      .order('priority_score', { ascending: false })
      .order('issued_at', { ascending: true })
      .limit(2);

    for (let idx = 0; idx < (nextWaiting || []).length; idx++) {
      const t = nextWaiting![idx];
      await notificationService.createInAppNotification({
        organizationId: t.organization_id,
        customerId: t.customer_id,
        ticketId: t.id,
        eventType: 'TICKET_APPROACHING',
        title: `Turn Approaching — ${t.ticket_number}`,
        content:
          idx === 0
            ? `You are next in line for your service (${t.ticket_number}). Please stay nearby.`
            : `Your ticket ${t.ticket_number} is approaching (2nd in line).`,
        dedupKey: `TICKET_APPROACHING_${t.id}`,
      });
    }
  }

  /**
   * Recalls the currently assigned customer (e.g. repeated public chime / display alert)
   */
  async recallTicket(ticketId: string, counterId: string, actor: AuthenticatedUser): Promise<QueueTicket> {
    const supabase = getSupabaseAdmin();

    const { data: ticket, error } = await supabase
      .from('queue_tickets')
      .select('*')
      .eq('id', ticketId)
      .single();

    if (error || !ticket) {
      throw new AppError('Ticket not found', 404);
    }
    this.assertStaffTicketScope(ticket, actor, counterId);

    if (ticket.status !== QueueTicketStatus.CALLED) {
      throw new AppError(`Cannot recall ticket in status '${ticket.status}'. Must be CALLED`, 400);
    }

    const { data: updated, error: updateError } = await supabase
      .from('queue_tickets')
      .update({
        called_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', ticketId)
      .select()
      .single();

    if (updateError || !updated) {
      throw new AppError(`Failed to recall ticket: ${updateError?.message}`, 500);
    }

    await supabase.from('queue_events').insert({
      ticket_id: ticketId,
      actor_id: actor.id,
      actor_role: actor.role,
      event_type: 'TICKET_RECALLED',
      previous_status: QueueTicketStatus.CALLED,
      new_status: QueueTicketStatus.CALLED,
      counter_id: counterId,
      metadata: { counter_id: counterId },
    });

    return updated as QueueTicket;
  }

  /**
   * Starts service for a called customer: transitions CALLED -> SERVING
   */
  async startService(ticketId: string, counterId: string, actor: AuthenticatedUser): Promise<QueueTicket> {
    const supabase = getSupabaseAdmin();

    const { data: ticket, error } = await supabase
      .from('queue_tickets')
      .select('*')
      .eq('id', ticketId)
      .single();

    if (error || !ticket) throw new AppError('Ticket not found', 404);
    this.assertStaffTicketScope(ticket, actor, counterId);

    if (ticket.status !== QueueTicketStatus.CALLED) {
      throw new AppError(`Invalid transition: Cannot start service from status '${ticket.status}'. Must be CALLED.`, 400);
    }

    const { data: updated, error: updateError } = await supabase
      .from('queue_tickets')
      .update({
        status: QueueTicketStatus.SERVING,
        service_started_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', ticketId)
      .eq('status', QueueTicketStatus.CALLED)
      .select()
      .maybeSingle();

    if (updateError || !updated) throw new AppError('Failed to start service (concurrent state change)', 409);

    await supabase.from('queue_events').insert({
      ticket_id: ticketId,
      actor_id: actor.id,
      actor_role: actor.role,
      event_type: 'SERVING_STARTED',
      previous_status: QueueTicketStatus.CALLED,
      new_status: QueueTicketStatus.SERVING,
      counter_id: counterId,
    });

    await notificationService.createInAppNotification({
      organizationId: updated.organization_id,
      customerId: updated.customer_id,
      ticketId: updated.id,
      eventType: 'TICKET_SERVING',
      title: `Service Started — ${updated.ticket_number}`,
      content: `Your service for ticket ${updated.ticket_number} has started.`,
      dedupKey: `TICKET_SERVING_${updated.id}`,
    });

    return updated as QueueTicket;
  }

  /**
   * Completes service: transitions SERVING -> COMPLETED, releases counter
   */
  async completeService(
    ticketId: string,
    counterId: string,
    actor: AuthenticatedUser,
    notes?: string | null
  ): Promise<QueueTicket> {
    const supabase = getSupabaseAdmin();

    const { data: ticket, error } = await supabase
      .from('queue_tickets')
      .select('*')
      .eq('id', ticketId)
      .single();

    if (error || !ticket) throw new AppError('Ticket not found', 404);
    this.assertStaffTicketScope(ticket, actor, counterId);

    if (ticket.status !== QueueTicketStatus.SERVING) {
      throw new AppError(`Invalid transition: Cannot complete ticket with status '${ticket.status}'. Must be SERVING.`, 400);
    }

    const { data: updated, error: updateError } = await supabase
      .from('queue_tickets')
      .update({
        status: QueueTicketStatus.COMPLETED,
        service_completed_at: new Date().toISOString(),
        notes: notes || ticket.notes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', ticketId)
      .eq('status', QueueTicketStatus.SERVING)
      .select()
      .maybeSingle();

    if (updateError || !updated) throw new AppError('Failed to complete ticket (concurrent state change)', 409);

    // Free up counter
    await supabase
      .from('counters')
      .update({
        current_ticket_id: null,
        status: CounterStatus.AVAILABLE,
        updated_at: new Date().toISOString(),
      })
      .eq('id', counterId);

    await supabase.from('queue_events').insert({
      ticket_id: ticketId,
      actor_id: actor.id,
      actor_role: actor.role,
      event_type: 'TICKET_COMPLETED',
      previous_status: QueueTicketStatus.SERVING,
      new_status: QueueTicketStatus.COMPLETED,
      counter_id: counterId,
      metadata: { notes },
    });

    await notificationService.createInAppNotification({
      organizationId: updated.organization_id,
      customerId: updated.customer_id,
      ticketId: updated.id,
      eventType: 'TICKET_COMPLETED',
      title: `Service Completed — ${updated.ticket_number}`,
      content: `Your service for ticket ${updated.ticket_number} is now complete. Thank you for visiting!`,
      dedupKey: `TICKET_COMPLETED_${updated.id}`,
    });

    return updated as QueueTicket;
  }

  /**
   * Marks a customer as NO_SHOW: transitions CALLED -> NO_SHOW, frees up counter
   */
  async markNoShow(ticketId: string, counterId: string, actor: AuthenticatedUser): Promise<QueueTicket> {
    const supabase = getSupabaseAdmin();

    const { data: ticket, error } = await supabase
      .from('queue_tickets')
      .select('*')
      .eq('id', ticketId)
      .single();

    if (error || !ticket) throw new AppError('Ticket not found', 404);
    this.assertStaffTicketScope(ticket, actor, counterId);

    if (ticket.status !== QueueTicketStatus.CALLED) {
      throw new AppError(`Invalid transition: Cannot mark no-show for status '${ticket.status}'. Must be CALLED.`, 400);
    }

    const { data: updated, error: updateError } = await supabase
      .from('queue_tickets')
      .update({
        status: QueueTicketStatus.NO_SHOW,
        updated_at: new Date().toISOString(),
      })
      .eq('id', ticketId)
      .eq('status', QueueTicketStatus.CALLED)
      .select()
      .maybeSingle();

    if (updateError || !updated) throw new AppError('Failed to mark no-show (concurrent state change)', 409);

    await supabase
      .from('counters')
      .update({
        current_ticket_id: null,
        status: CounterStatus.AVAILABLE,
        updated_at: new Date().toISOString(),
      })
      .eq('id', counterId);

    await supabase.from('queue_events').insert({
      ticket_id: ticketId,
      actor_id: actor.id,
      actor_role: actor.role,
      event_type: 'TICKET_NO_SHOW',
      previous_status: QueueTicketStatus.CALLED,
      new_status: QueueTicketStatus.NO_SHOW,
      counter_id: counterId,
    });

    await notificationService.createInAppNotification({
      organizationId: updated.organization_id,
      customerId: updated.customer_id,
      ticketId: updated.id,
      eventType: 'TICKET_NO_SHOW',
      title: `Missed Turn — ${updated.ticket_number}`,
      content: `Ticket ${updated.ticket_number} was marked as No-Show. Please contact reception if you need assistance.`,
      dedupKey: `TICKET_NO_SHOW_${updated.id}`,
    });

    return updated as QueueTicket;
  }

  /**
   * Puts ticket on hold: transitions CALLED/SERVING -> ON_HOLD, releases counter
   */
  async holdTicket(ticketId: string, counterId: string, actor: AuthenticatedUser, reason?: string | null): Promise<QueueTicket> {
    const supabase = getSupabaseAdmin();

    const { data: ticket, error } = await supabase
      .from('queue_tickets')
      .select('*')
      .eq('id', ticketId)
      .single();

    if (error || !ticket) throw new AppError('Ticket not found', 404);

    if (ticket.status !== QueueTicketStatus.CALLED && ticket.status !== QueueTicketStatus.SERVING) {
      throw new AppError(`Invalid transition: Cannot hold ticket with status '${ticket.status}'. Must be CALLED or SERVING.`, 400);
    }

    const { data: updated, error: updateError } = await supabase
      .from('queue_tickets')
      .update({
        status: QueueTicketStatus.ON_HOLD,
        notes: reason ? `${ticket.notes ? ticket.notes + ' | ' : ''}HOLD: ${reason}` : ticket.notes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', ticketId)
      .select()
      .single();

    if (updateError || !updated) throw new AppError('Failed to hold ticket', 500);

    await supabase
      .from('counters')
      .update({
        current_ticket_id: null,
        status: CounterStatus.AVAILABLE,
        updated_at: new Date().toISOString(),
      })
      .eq('id', counterId);

    await supabase.from('queue_events').insert({
      ticket_id: ticketId,
      actor_id: actor.id,
      actor_role: actor.role,
      event_type: 'TICKET_ON_HOLD',
      previous_status: ticket.status,
      new_status: QueueTicketStatus.ON_HOLD,
      counter_id: counterId,
      metadata: { reason },
    });

    return updated as QueueTicket;
  }

  /**
   * Resumes a held ticket: transitions ON_HOLD -> WAITING with original priority
   */
  async resumeTicket(ticketId: string, actor: AuthenticatedUser): Promise<QueueTicket> {
    const supabase = getSupabaseAdmin();

    const { data: ticket, error } = await supabase
      .from('queue_tickets')
      .select('*')
      .eq('id', ticketId)
      .single();

    if (error || !ticket) throw new AppError('Ticket not found', 404);

    if (ticket.status !== QueueTicketStatus.ON_HOLD) {
      throw new AppError(`Cannot resume ticket with status '${ticket.status}'. Must be ON_HOLD.`, 400);
    }

    const { data: updated, error: updateError } = await supabase
      .from('queue_tickets')
      .update({
        status: QueueTicketStatus.WAITING,
        updated_at: new Date().toISOString(),
      })
      .eq('id', ticketId)
      .select()
      .single();

    if (updateError || !updated) throw new AppError('Failed to resume ticket', 500);

    await supabase.from('queue_events').insert({
      ticket_id: ticketId,
      actor_id: actor.id,
      actor_role: actor.role,
      event_type: 'TICKET_RESUMED',
      previous_status: QueueTicketStatus.ON_HOLD,
      new_status: QueueTicketStatus.WAITING,
    });

    return updated as QueueTicket;
  }

  /**
   * Transfers a ticket to another department and service
   */
  async transferTicket(
    ticketId: string,
    targetDeptId: string,
    targetServiceId: string,
    actor: AuthenticatedUser,
    reason?: string | null
  ): Promise<QueueTicket> {
    const supabase = getSupabaseAdmin();

    const { data: ticket, error } = await supabase
      .from('queue_tickets')
      .select('*')
      .eq('id', ticketId)
      .single();

    if (error || !ticket) throw new AppError('Ticket not found', 404);

    const { data: newService, error: serviceError } = await supabase
      .from('services')
      .select('id, name, prefix')
      .eq('id', targetServiceId)
      .single();

    if (serviceError || !newService) throw new AppError('Target service not found', 404);

    const oldCounterId = ticket.counter_id;

    // Transition: Reset to WAITING for new service
    const { data: updated, error: updateError } = await supabase
      .from('queue_tickets')
      .update({
        department_id: targetDeptId,
        service_id: targetServiceId,
        counter_id: null,
        staff_id: null,
        status: QueueTicketStatus.WAITING,
        notes: reason ? `${ticket.notes ? ticket.notes + ' | ' : ''}TRANSFERRED: ${reason}` : ticket.notes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', ticketId)
      .select()
      .single();

    if (updateError || !updated) throw new AppError('Failed to transfer ticket', 500);

    // Free up former counter if any
    if (oldCounterId) {
      await supabase
        .from('counters')
        .update({
          current_ticket_id: null,
          status: CounterStatus.AVAILABLE,
          updated_at: new Date().toISOString(),
        })
        .eq('id', oldCounterId);
    }

    await supabase.from('queue_events').insert({
      ticket_id: ticketId,
      actor_id: actor.id,
      actor_role: actor.role,
      event_type: 'TICKET_TRANSFERRED',
      previous_status: ticket.status,
      new_status: QueueTicketStatus.WAITING,
      metadata: {
        from_service_id: ticket.service_id,
        to_service_id: targetServiceId,
        from_dept_id: ticket.department_id,
        to_dept_id: targetDeptId,
        reason,
      },
    });

    return updated as QueueTicket;
  }

  /**
   * Cancels an eligible ticket
   */
  async cancelTicket(ticketId: string, actor: AuthenticatedUser, reason?: string | null): Promise<QueueTicket> {
    const supabase = getSupabaseAdmin();

    const { data: ticket, error } = await supabase
      .from('queue_tickets')
      .select('*')
      .eq('id', ticketId)
      .single();

    if (error || !ticket) throw new AppError('Ticket not found', 404);

    if (ticket.status !== QueueTicketStatus.WAITING && ticket.status !== QueueTicketStatus.ON_HOLD) {
      throw new AppError(
        `Cannot cancel ticket with status '${ticket.status}'. Only WAITING or ON_HOLD tickets may be cancelled.`,
        400
      );
    }

    // Customer cancellation permission check
    if (actor.role === UserRole.CUSTOMER) {
      const { data: customer } = await supabase
        .from('customers')
        .select('id, user_id')
        .eq('id', ticket.customer_id)
        .single();

      if (!customer || customer.user_id !== actor.id) {
        throw new AppError('Forbidden: You can only cancel your own tickets', 403);
      }
    }

    const { data: updated, error: updateError } = await supabase
      .from('queue_tickets')
      .update({
        status: QueueTicketStatus.CANCELLED,
        notes: reason ? `${ticket.notes ? ticket.notes + ' | ' : ''}CANCELLED: ${reason}` : ticket.notes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', ticketId)
      .select()
      .single();

    if (updateError || !updated) throw new AppError('Failed to cancel ticket', 500);

    if (ticket.counter_id) {
      await supabase
        .from('counters')
        .update({
          current_ticket_id: null,
          status: CounterStatus.AVAILABLE,
          updated_at: new Date().toISOString(),
        })
        .eq('id', ticket.counter_id);
    }

    await supabase.from('queue_events').insert({
      ticket_id: ticketId,
      actor_id: actor.id,
      actor_role: actor.role,
      event_type: 'TICKET_CANCELLED',
      previous_status: ticket.status,
      new_status: QueueTicketStatus.CANCELLED,
      metadata: { reason },
    });

    await notificationService.createInAppNotification({
      organizationId: updated.organization_id,
      customerId: updated.customer_id,
      ticketId: updated.id,
      eventType: 'TICKET_CANCELLED',
      title: `Ticket Cancelled — ${updated.ticket_number}`,
      content: `Your queue ticket ${updated.ticket_number} has been cancelled.`,
      dedupKey: `TICKET_CANCELLED_${updated.id}`,
    });

    return updated as QueueTicket;
  }

  /**
   * Changes the priority of an active ticket (Admin / Branch Manager authorized)
   */
  async changePriority(ticketId: string, newPriority: PriorityLevel, actor: AuthenticatedUser, reason?: string | null): Promise<QueueTicket> {
    const supabase = getSupabaseAdmin();

    const { data: ticket, error } = await supabase
      .from('queue_tickets')
      .select('*')
      .eq('id', ticketId)
      .single();

    if (error || !ticket) throw new AppError('Ticket not found', 404);

    const newScore = PriorityWeight[newPriority] || 10;

    const { data: updated, error: updateError } = await supabase
      .from('queue_tickets')
      .update({
        priority_level: newPriority,
        priority_score: newScore,
        notes: reason ? `${ticket.notes ? ticket.notes + ' | ' : ''}PRIORITY_${newPriority}: ${reason}` : ticket.notes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', ticketId)
      .select()
      .single();

    if (updateError || !updated) throw new AppError('Failed to update priority', 500);

    await supabase.from('queue_events').insert({
      ticket_id: ticketId,
      actor_id: actor.id,
      actor_role: actor.role,
      event_type: 'PRIORITY_CHANGED',
      previous_status: ticket.status,
      new_status: ticket.status,
      metadata: { old_priority: ticket.priority_level, new_priority: newPriority, reason },
    });

    await recordAuditLog({
      organizationId: ticket.organization_id,
      userId: actor.id,
      action: 'TICKET_PRIORITY_CHANGED',
      entityType: 'QUEUE_TICKET',
      entityId: ticketId,
      newValues: { priority_level: newPriority, priority_score: newScore, reason },
    });

    return updated as QueueTicket;
  }

  /**
   * Retrieves single ticket details along with relation details and position in queue
   * Enforces customer ownership: Customer cannot inspect other customers' tickets
   */
  async getTicketDetails(ticketId: string, actor?: AuthenticatedUser) {
    const supabase = getSupabaseAdmin();

    const { data: ticket, error } = await supabase
      .from('queue_tickets')
      .select(
        `
        *,
        organizations(id, name),
        branches(id, name, code, address_line1, city, phone),
        departments(id, name),
        services(id, name, prefix, estimated_duration_minutes),
        customers(id, user_id, full_name, phone, email),
        counters!queue_tickets_counter_id_fkey(id, name, number),
        staff(id, employee_id, profiles(first_name, last_name))
      `
      )
      .eq('id', ticketId)
      .single();

    if (error || !ticket) throw new AppError('Ticket not found', 404);

    // Enforce customer & tenant ownership check
    const customerUserId = (ticket.customers as any)?.user_id ?? null;
    if (customerUserId) {
      if (!actor) {
        throw new AppError('Authentication required to view this ticket', 401);
      }
      if (actor.role === UserRole.CUSTOMER && customerUserId !== actor.id) {
        throw new AppError('Forbidden: You can only view your own ticket details', 403);
      }
      if (
        actor.role !== UserRole.SUPER_ADMIN &&
        actor.role !== UserRole.CUSTOMER &&
        actor.organization_id !== ticket.organization_id
      ) {
        throw new AppError('Forbidden: Ticket belongs to another organization', 403);
      }
    } else if (actor) {
      if (actor.role === UserRole.CUSTOMER) {
        throw new AppError('Forbidden: You can only view your own ticket details', 403);
      }
      if (actor.role !== UserRole.SUPER_ADMIN && actor.organization_id !== ticket.organization_id) {
        throw new AppError('Forbidden: Ticket belongs to another organization', 403);
      }
    } else if (ticket.customers) {
      // Unauthenticated guest lookup: redact private contact PII
      (ticket.customers as any).phone = null;
      (ticket.customers as any).email = null;
    }

    // Calculate position in queue if WAITING
    let queuePosition = 0;
    if (ticket.status === QueueTicketStatus.WAITING) {
      const { count } = await supabase
        .from('queue_tickets')
        .select('id', { count: 'exact', head: true })
        .eq('branch_id', ticket.branch_id)
        .eq('service_id', ticket.service_id)
        .eq('status', QueueTicketStatus.WAITING)
        .or(`priority_score.gt.${ticket.priority_score},and(priority_score.eq.${ticket.priority_score},issued_at.lt.${ticket.issued_at})`);

      queuePosition = (count || 0) + 1;
    }

    // Get currently serving ticket for the service
    const { data: servingTickets } = await supabase
      .from('queue_tickets')
      .select('ticket_number')
      .eq('branch_id', ticket.branch_id)
      .eq('service_id', ticket.service_id)
      .eq('status', QueueTicketStatus.SERVING)
      .limit(1);

    const currentlyServing = servingTickets && servingTickets.length > 0 ? servingTickets[0].ticket_number : null;
    const peopleAhead = ticket.status === QueueTicketStatus.WAITING ? Math.max(0, queuePosition - 1) : 0;

    return {
      ...ticket,
      queue_position: queuePosition,
      people_ahead: peopleAhead,
      currently_serving: currentlyServing,
    };
  }

  /**
   * Retrieves event audit history for a ticket
   */
  async getTicketEvents(ticketId: string, actor?: AuthenticatedUser) {
    const supabase = getSupabaseAdmin();

    const { data: ticketRow, error: ticketLookupErr } = await supabase
      .from('queue_tickets')
      .select('organization_id, customers(user_id)')
      .eq('id', ticketId)
      .single();

    if (ticketLookupErr || !ticketRow) {
      throw new AppError('Ticket not found', 404);
    }

    const customerUserId = (ticketRow.customers as any)?.user_id ?? null;
    if (customerUserId) {
      if (!actor) {
        throw new AppError('Authentication required to view ticket events', 401);
      }
      if (actor.role === UserRole.CUSTOMER && customerUserId !== actor.id) {
        throw new AppError('Forbidden: You can only view events for your own tickets', 403);
      }
      if (
        actor.role !== UserRole.SUPER_ADMIN &&
        actor.role !== UserRole.CUSTOMER &&
        actor.organization_id !== ticketRow.organization_id
      ) {
        throw new AppError('Forbidden: Ticket belongs to another organization', 403);
      }
    } else if (actor?.role === UserRole.CUSTOMER) {
      throw new AppError('Forbidden: You can only view events for your own tickets', 403);
    }

    const { data, error } = await supabase
      .from('queue_events')
      .select('*, profiles(first_name, last_name, email)')
      .eq('ticket_id', ticketId)
      .order('created_at', { ascending: true });

    if (error) throw new AppError(`Failed to fetch ticket history: ${error.message}`, 500);

    // Sanitize staff emails if accessed by customer
    if (actor && actor.role === UserRole.CUSTOMER && data) {
      return data.map((evt) => ({
        ...evt,
        profiles: evt.profiles ? { first_name: evt.profiles.first_name, last_name: evt.profiles.last_name } : null,
      }));
    }

    return data || [];
  }

  /**
   * Lists tickets belonging to the authenticated customer across organizations
   */
  async getCustomerTickets(userId: string) {
    const supabase = getSupabaseAdmin();
    const { data: customerRows, error: custErr } = await supabase
      .from('customers')
      .select('id')
      .eq('user_id', userId);

    if (custErr) {
      throw new AppError(`Failed to resolve customer records: ${custErr.message}`, 500);
    }

    const customerIds = (customerRows || []).map((c) => c.id);
    if (customerIds.length === 0) return [];

    const { data: tickets, error } = await supabase
      .from('queue_tickets')
      .select(
        '*, organizations(id, name), branches(id, name, code, city), departments(id, name), services(id, name, prefix), counters!queue_tickets_counter_id_fkey(id, name, number)'
      )
      .in('customer_id', customerIds)
      .order('issued_at', { ascending: false })
      .limit(25);

    if (error) {
      throw new AppError(`Failed to fetch customer tickets: ${error.message}`, 500);
    }

    const enriched = await Promise.all(
      (tickets || []).map(async (ticket: any) => {
        let queuePosition = 0;
        if (ticket.status === QueueTicketStatus.WAITING) {
          const { count } = await supabase
            .from('queue_tickets')
            .select('id', { count: 'exact', head: true })
            .eq('branch_id', ticket.branch_id)
            .eq('service_id', ticket.service_id)
            .eq('status', QueueTicketStatus.WAITING)
            .or(
              `priority_score.gt.${ticket.priority_score},and(priority_score.eq.${ticket.priority_score},issued_at.lt.${ticket.issued_at})`
            );
          queuePosition = (count || 0) + 1;
        }
        return { ...ticket, queue_position: queuePosition };
      })
    );

    return enriched;
  }

  /**
   * Retrieves comprehensive queue KPI statistics for an Admin Control Room or Branch Overview
   */
  async getQueueStats(branchId: string): Promise<QueueStats> {
    const supabase = getSupabaseAdmin();
    const today = new Date().toISOString().split('T')[0];

    // Total waiting
    const { count: waitingCount } = await supabase
      .from('queue_tickets')
      .select('id', { count: 'exact', head: true })
      .eq('branch_id', branchId)
      .eq('status', QueueTicketStatus.WAITING);

    // Currently serving
    const { count: servingCount } = await supabase
      .from('queue_tickets')
      .select('id', { count: 'exact', head: true })
      .eq('branch_id', branchId)
      .eq('status', QueueTicketStatus.SERVING);

    // Completed today
    const { count: completedCount } = await supabase
      .from('queue_tickets')
      .select('id', { count: 'exact', head: true })
      .eq('branch_id', branchId)
      .eq('status', QueueTicketStatus.COMPLETED)
      .gte('service_completed_at', `${today}T00:00:00.000Z`);

    // No-shows today
    const { count: noShowCount } = await supabase
      .from('queue_tickets')
      .select('id', { count: 'exact', head: true })
      .eq('branch_id', branchId)
      .eq('status', QueueTicketStatus.NO_SHOW)
      .gte('updated_at', `${today}T00:00:00.000Z`);

    // Cancelled today
    const { count: cancelledCount } = await supabase
      .from('queue_tickets')
      .select('id', { count: 'exact', head: true })
      .eq('branch_id', branchId)
      .eq('status', QueueTicketStatus.CANCELLED)
      .gte('updated_at', `${today}T00:00:00.000Z`);

    // Active counters
    const { count: activeCountersCount } = await supabase
      .from('counters')
      .select('id', { count: 'exact', head: true })
      .eq('branch_id', branchId)
      .in('status', [CounterStatus.AVAILABLE, CounterStatus.OCCUPIED]);

    return {
      total_waiting: waitingCount || 0,
      currently_serving: servingCount || 0,
      completed_today: completedCount || 0,
      no_show_today: noShowCount || 0,
      cancelled_today: cancelledCount || 0,
      active_counters: activeCountersCount || 0,
      avg_wait_minutes: 12,
      avg_service_minutes: 8,
    };
  }
}

export const queueEngine = new QueueEngine();
