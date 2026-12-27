import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from './auditService.js';
import { queueEngine } from './queueEngine.js';
import { notificationService } from './notificationService.js';
import {
  Appointment,
  AppointmentStatus,
  PriorityLevel,
  UserRole,
  AuthenticatedUser,
} from '@smart-queue/shared';

export interface CreateAppointmentDTO {
  organizationId?: string;
  branchId: string;
  departmentId?: string;
  serviceId: string;
  appointmentDate: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  fullName: string;
  phone: string;
  email?: string | null;
  notes?: string | null;
  userId?: string | null;
}

export class AppointmentService {
  private getBranchLocalNow(timezone: string): { dateStr: string; minutes: number } {
    const tz = timezone || 'Asia/Kolkata';
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
    const dateStr = `${get('year')}-${get('month')}-${get('day')}`;
    const hour = parseInt(get('hour'), 10) % 24;
    const minute = parseInt(get('minute'), 10);
    return { dateStr, minutes: hour * 60 + minute };
  }

  private getDayOfWeekForDate(dateStr: string): string {
    const [y, m, d] = dateStr.split('-').map(Number);
    const utcDate = new Date(Date.UTC(y, m - 1, d));
    const dayNames = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
    return dayNames[utcDate.getUTCDay()];
  }

  private async getBranchScheduleContext(branchId: string) {
    const supabase = getSupabaseAdmin();
    const { data: branch, error: branchErr } = await supabase
      .from('branches')
      .select('id, organization_id, is_active, organizations!inner(id, is_active)')
      .eq('id', branchId)
      .single();

    if (branchErr || !branch || !branch.is_active || !(branch as any).organizations?.is_active) {
      throw new AppError('Branch or organization not found or inactive', 404);
    }

    const [{ data: branchSettings }, { data: configSetting }] = await Promise.all([
      supabase.from('branch_settings').select('*').eq('branch_id', branchId).maybeSingle(),
      supabase
        .from('system_settings')
        .select('value')
        .eq('organization_id', branch.organization_id)
        .eq('key', `appointment_config_${branchId}`)
        .maybeSingle(),
    ]);

    const configValue = (configSetting?.value as any) || {};
    const defaultSlotCapacity =
      typeof configValue.defaultSlotCapacity === 'number' && configValue.defaultSlotCapacity >= 1
        ? configValue.defaultSlotCapacity
        : 1;

    return {
      branch,
      branchSettings,
      timezone: branchSettings?.timezone || 'Asia/Kolkata',
      allowAppointments: branchSettings?.allow_appointments ?? true,
      maxCapacity: branchSettings?.max_capacity ?? 500,
      defaultSlotCapacity,
    };
  }

  async getAppointmentConfig(branchId: string) {
    const ctx = await this.getBranchScheduleContext(branchId);
    return {
      branchId,
      allowAppointments: ctx.allowAppointments,
      timezone: ctx.timezone,
      maxCapacity: ctx.maxCapacity,
      defaultSlotCapacity: ctx.defaultSlotCapacity,
      operatingHours: ctx.branchSettings?.operating_hours || [],
    };
  }

  async updateAppointmentConfig(
    branchId: string,
    dto: {
      allowAppointments?: boolean;
      timezone?: string;
      maxCapacity?: number;
      defaultSlotCapacity?: number;
      operatingHours?: any[];
    },
    actor: AuthenticatedUser
  ) {
    const supabase = getSupabaseAdmin();
    const ctx = await this.getBranchScheduleContext(branchId);

    const bsUpdate: Record<string, unknown> = {};
    if (dto.allowAppointments !== undefined) bsUpdate.allow_appointments = dto.allowAppointments;
    if (dto.timezone !== undefined) bsUpdate.timezone = dto.timezone;
    if (dto.maxCapacity !== undefined) bsUpdate.max_capacity = dto.maxCapacity;
    if (dto.operatingHours !== undefined) bsUpdate.operating_hours = dto.operatingHours;

    if (Object.keys(bsUpdate).length > 0) {
      const { error } = await supabase
        .from('branch_settings')
        .update(bsUpdate)
        .eq('branch_id', branchId);
      if (error) {
        throw new AppError(`Failed to update branch schedule settings: ${error.message}`, 400);
      }
    }

    if (dto.defaultSlotCapacity !== undefined) {
      const { error: cfgErr } = await supabase.from('system_settings').upsert(
        {
          organization_id: ctx.branch.organization_id,
          key: `appointment_config_${branchId}`,
          value: { defaultSlotCapacity: dto.defaultSlotCapacity },
        },
        { onConflict: 'organization_id,key' }
      );
      if (cfgErr) {
        throw new AppError(`Failed to save slot capacity configuration: ${cfgErr.message}`, 400);
      }
    }

    await recordAuditLog({
      organizationId: ctx.branch.organization_id,
      userId: actor.id,
      action: 'APPOINTMENT_CONFIG_UPDATED',
      entityType: 'BRANCH_SETTINGS',
      entityId: branchId,
      newValues: dto,
    });

    return this.getAppointmentConfig(branchId);
  }

  /**
   * Computes available appointment slots for a service on a given date
   */
  async getAvailableSlots(branchId: string, serviceId: string, dateStr: string) {
    const supabase = getSupabaseAdmin();
    const ctx = await this.getBranchScheduleContext(branchId);

    const { data: service, error: serviceError } = await supabase
      .from('services')
      .select('id, name, estimated_duration_minutes, department_id, organization_id, is_active, departments(branch_id)')
      .eq('id', serviceId)
      .single();

    if (serviceError || !service || !service.is_active) {
      throw new AppError('Service not found or inactive', 404);
    }

    if ((service as any).departments?.branch_id !== branchId) {
      throw new AppError('Service does not belong to the selected branch', 400);
    }

    const dayOfWeek = this.getDayOfWeekForDate(dateStr);

    if (!ctx.allowAppointments) {
      return {
        date: dateStr,
        dayOfWeek,
        isOpen: false,
        allowAppointments: false,
        timezone: ctx.timezone,
        slotCapacity: ctx.defaultSlotCapacity,
        serviceName: service.name,
        durationMinutes: service.estimated_duration_minutes || 30,
        slots: [],
      };
    }

    const { dateStr: localToday, minutes: localNowMinutes } = this.getBranchLocalNow(ctx.timezone);
    if (dateStr < localToday) {
      return {
        date: dateStr,
        dayOfWeek,
        isOpen: false,
        allowAppointments: true,
        timezone: ctx.timezone,
        slotCapacity: ctx.defaultSlotCapacity,
        serviceName: service.name,
        durationMinutes: service.estimated_duration_minutes || 30,
        slots: [],
      };
    }

    // Check branch holidays
    const holidays = Array.isArray(ctx.branchSettings?.holidays) ? ctx.branchSettings.holidays : [];
    const isHoliday = holidays.some((h: any) => h?.date === dateStr);
    if (isHoliday) {
      return {
        date: dateStr,
        dayOfWeek,
        isOpen: false,
        allowAppointments: true,
        timezone: ctx.timezone,
        slotCapacity: ctx.defaultSlotCapacity,
        serviceName: service.name,
        durationMinutes: service.estimated_duration_minutes || 30,
        slots: [],
      };
    }

    const duration = service.estimated_duration_minutes || 30;
    let openTime = '09:00';
    let closeTime = '17:00';

    if (ctx.branchSettings?.operating_hours && Array.isArray(ctx.branchSettings.operating_hours)) {
      const dayConfig = ctx.branchSettings.operating_hours.find((d: { day: string }) => d.day === dayOfWeek);
      if (dayConfig && !dayConfig.is_open) {
        return {
          date: dateStr,
          dayOfWeek,
          isOpen: false,
          allowAppointments: true,
          timezone: ctx.timezone,
          slotCapacity: ctx.defaultSlotCapacity,
          serviceName: service.name,
          durationMinutes: duration,
          slots: [],
        };
      }
      if (dayConfig) {
        openTime = dayConfig.open_time || openTime;
        closeTime = dayConfig.close_time || closeTime;
      }
    }

    // Query existing booked appointments for the day
    const { data: bookedAppointments } = await supabase
      .from('appointments')
      .select('start_time, status')
      .eq('branch_id', branchId)
      .eq('service_id', serviceId)
      .eq('appointment_date', dateStr)
      .in('status', [AppointmentStatus.CONFIRMED, AppointmentStatus.CHECKED_IN]);

    const countByTime = new Map<string, number>();
    for (const a of bookedAppointments || []) {
      const key = String(a.start_time).substring(0, 5);
      countByTime.set(key, (countByTime.get(key) || 0) + 1);
    }

    const slots: {
      startTime: string;
      endTime: string;
      isAvailable: boolean;
      remainingCapacity: number;
    }[] = [];

    let currentMinutes = this.timeToMinutes(openTime);
    const closeMinutes = this.timeToMinutes(closeTime);
    const isToday = dateStr === localToday;

    while (currentMinutes + duration <= closeMinutes) {
      const slotStart = this.minutesToTime(currentMinutes);
      const slotEnd = this.minutesToTime(currentMinutes + duration);
      const bookedCount = countByTime.get(slotStart) || 0;
      const remaining = Math.max(0, ctx.defaultSlotCapacity - bookedCount);
      const notInPast = !isToday || currentMinutes > localNowMinutes;

      slots.push({
        startTime: slotStart,
        endTime: slotEnd,
        isAvailable: notInPast && remaining > 0,
        remainingCapacity: notInPast ? remaining : 0,
      });

      currentMinutes += duration;
    }

    return {
      date: dateStr,
      dayOfWeek,
      isOpen: true,
      allowAppointments: true,
      timezone: ctx.timezone,
      slotCapacity: ctx.defaultSlotCapacity,
      serviceName: service.name,
      durationMinutes: duration,
      slots,
    };
  }

  private async validateSlotAvailability(
    branchId: string,
    serviceId: string,
    appointmentDate: string,
    startTime: string,
    excludeAppointmentId?: string
  ) {
    const supabase = getSupabaseAdmin();
    const ctx = await this.getBranchScheduleContext(branchId);

    if (!ctx.allowAppointments) {
      throw new AppError('Appointments are currently disabled for this branch', 400);
    }

    const { dateStr: localToday, minutes: localNowMinutes } = this.getBranchLocalNow(ctx.timezone);
    if (appointmentDate < localToday) {
      throw new AppError('Cannot book an appointment for a past date', 400);
    }
    const startMinutes = this.timeToMinutes(startTime);
    if (appointmentDate === localToday && startMinutes <= localNowMinutes) {
      throw new AppError('Cannot book a past time slot today', 400);
    }

    const dayOfWeek = this.getDayOfWeekForDate(appointmentDate);
    const holidays = Array.isArray(ctx.branchSettings?.holidays) ? ctx.branchSettings.holidays : [];
    if (holidays.some((h: any) => h?.date === appointmentDate)) {
      throw new AppError('Branch is closed on the selected holiday date', 400);
    }

    if (ctx.branchSettings?.operating_hours && Array.isArray(ctx.branchSettings.operating_hours)) {
      const dayConfig = ctx.branchSettings.operating_hours.find((d: { day: string }) => d.day === dayOfWeek);
      if (dayConfig && !dayConfig.is_open) {
        throw new AppError(`Branch is closed on ${dayOfWeek}`, 400);
      }
      if (dayConfig) {
        const openMin = this.timeToMinutes(dayConfig.open_time || '09:00');
        const closeMin = this.timeToMinutes(dayConfig.close_time || '17:00');
        if (startMinutes < openMin || startMinutes >= closeMin) {
          throw new AppError('Selected time is outside branch operating hours', 400);
        }
      }
    }

    let slotQuery = supabase
      .from('appointments')
      .select('id, slot_number')
      .eq('branch_id', branchId)
      .eq('service_id', serviceId)
      .eq('appointment_date', appointmentDate)
      .eq('start_time', startTime)
      .in('status', [AppointmentStatus.CONFIRMED, AppointmentStatus.CHECKED_IN]);

    if (excludeAppointmentId) {
      slotQuery = slotQuery.neq('id', excludeAppointmentId);
    }

    const { data: existingSlots } = await slotQuery;
    const bookedNumbers = new Set((existingSlots || []).map((s: { slot_number: number }) => s.slot_number));

    for (let i = 1; i <= ctx.defaultSlotCapacity; i++) {
      if (!bookedNumbers.has(i)) {
        return { allocatedSlotNumber: i, ctx };
      }
    }

    throw new AppError('This appointment slot has reached maximum capacity. Please select another slot.', 409);
  }

  /**
   * Books a customer appointment with database-level uniqueness enforcement
   */
  async bookAppointment(dto: CreateAppointmentDTO, actor?: AuthenticatedUser): Promise<Appointment> {
    const supabase = getSupabaseAdmin();

    const { data: service, error: serviceError } = await supabase
      .from('services')
      .select('*, departments(id, organization_id, branch_id, is_active)')
      .eq('id', dto.serviceId)
      .single();

    if (serviceError || !service || !service.is_active) {
      throw new AppError('Service not found or inactive', 404);
    }

    const dept = (service as any).departments;
    if (!dept || !dept.is_active || dept.branch_id !== dto.branchId) {
      throw new AppError('Selected service does not belong to the selected branch', 400);
    }

    const orgId = dto.organizationId || service.organization_id;
    const deptId = dto.departmentId || service.department_id;
    const duration = service.estimated_duration_minutes || 30;

    const { allocatedSlotNumber } = await this.validateSlotAvailability(
      dto.branchId,
      dto.serviceId,
      dto.appointmentDate,
      dto.startTime
    );

    const startMinutes = this.timeToMinutes(dto.startTime);
    const endTime = this.minutesToTime(startMinutes + duration);

    // Resolve customer (by phone, or by authenticated user_id if phone differs)
    let customerId: string;
    const { data: existingByPhone } = await supabase
      .from('customers')
      .select('id')
      .eq('organization_id', orgId)
      .eq('phone', dto.phone)
      .maybeSingle();

    let existingCustomer = existingByPhone;
    if (!existingCustomer && dto.userId) {
      const { data: existingByUser } = await supabase
        .from('customers')
        .select('id')
        .eq('organization_id', orgId)
        .eq('user_id', dto.userId)
        .maybeSingle();
      existingCustomer = existingByUser;
    }

    if (existingCustomer) {
      customerId = existingCustomer.id;
      if (dto.userId) {
        await supabase
          .from('customers')
          .update({ user_id: dto.userId, full_name: dto.fullName, email: dto.email || undefined })
          .eq('id', customerId);
      }
    } else {
      const { data: newCust, error: custError } = await supabase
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

      if (custError || !newCust) {
        throw new AppError(`Customer registration failed: ${custError?.message}`, 500);
      }
      customerId = newCust.id;
    }

    // Prevent same customer double-booking same slot
    const { data: dupCustBooking } = await supabase
      .from('appointments')
      .select('id')
      .eq('branch_id', dto.branchId)
      .eq('service_id', dto.serviceId)
      .eq('appointment_date', dto.appointmentDate)
      .eq('start_time', dto.startTime)
      .eq('customer_id', customerId)
      .in('status', [AppointmentStatus.CONFIRMED, AppointmentStatus.CHECKED_IN])
      .maybeSingle();

    if (dupCustBooking) {
      throw new AppError('You already have a confirmed appointment for this time slot.', 409);
    }

    const { data: appointment, error: apptError } = await supabase
      .from('appointments')
      .insert({
        organization_id: orgId,
        branch_id: dto.branchId,
        department_id: deptId,
        service_id: dto.serviceId,
        customer_id: customerId,
        appointment_date: dto.appointmentDate,
        start_time: dto.startTime,
        end_time: endTime,
        slot_number: allocatedSlotNumber,
        status: AppointmentStatus.CONFIRMED,
        notes: dto.notes || null,
      })
      .select('*, services(name, prefix), branches(name)')
      .single();

    if (apptError || !appointment) {
      if (apptError?.code === '23505') {
        throw new AppError('This appointment slot has already been booked. Please select another slot.', 409);
      }
      throw new AppError(`Appointment booking failed: ${apptError?.message}`, 500);
    }

    await recordAuditLog({
      organizationId: orgId,
      userId: actor?.id,
      action: 'APPOINTMENT_BOOKED',
      entityType: 'APPOINTMENT',
      entityId: appointment.id,
      newValues: {
        date: dto.appointmentDate,
        startTime: dto.startTime,
        customer: dto.fullName,
      },
    });

    await notificationService.createInAppNotification({
      organizationId: orgId,
      customerId,
      eventType: 'APPOINTMENT_CONFIRMED',
      title: 'Appointment Confirmed',
      content: `Your appointment for ${service.name} is confirmed on ${dto.appointmentDate} at ${dto.startTime}.`,
      dedupKey: `APPT_CONFIRMED_${appointment.id}`,
    });

    return appointment as Appointment;
  }

  private async assertAppointmentAccess(appointmentId: string, actor: AuthenticatedUser) {
    const supabase = getSupabaseAdmin();
    const { data: appointment, error } = await supabase
      .from('appointments')
      .select(
        '*, organizations(id, name), branches(id, name, address_line1, city, state, phone), departments(id, name), services(id, name, prefix, estimated_duration_minutes), customers(id, user_id, full_name, phone, email)'
      )
      .eq('id', appointmentId)
      .single();

    if (error || !appointment) throw new AppError('Appointment not found', 404);

    if (actor.role === UserRole.CUSTOMER) {
      const ownerId = (appointment.customers as any)?.user_id;
      if (!ownerId || ownerId !== actor.id) {
        throw new AppError('Forbidden: You can only access your own appointments', 403);
      }
    } else if (actor.role !== UserRole.SUPER_ADMIN) {
      if (actor.organization_id !== appointment.organization_id) {
        throw new AppError('Forbidden: Appointment belongs to another organization', 403);
      }
      if (
        (actor.role === UserRole.BRANCH_MANAGER || actor.role === UserRole.STAFF) &&
        actor.branch_id &&
        actor.branch_id !== appointment.branch_id
      ) {
        throw new AppError('Forbidden: Appointment belongs to another branch', 403);
      }
    }

    return appointment;
  }

  async getAppointmentById(appointmentId: string, actor: AuthenticatedUser) {
    return this.assertAppointmentAccess(appointmentId, actor);
  }

  async rescheduleAppointment(
    appointmentId: string,
    dto: { appointmentDate: string; startTime: string; reason?: string | null },
    actor: AuthenticatedUser
  ) {
    const supabase = getSupabaseAdmin();
    const appointment = await this.assertAppointmentAccess(appointmentId, actor);

    if (appointment.status !== AppointmentStatus.CONFIRMED) {
      throw new AppError(
        `Cannot reschedule appointment with status '${appointment.status}'. Must be CONFIRMED.`,
        400
      );
    }

    const { allocatedSlotNumber } = await this.validateSlotAvailability(
      appointment.branch_id,
      appointment.service_id,
      dto.appointmentDate,
      dto.startTime,
      appointmentId
    );

    const duration = (appointment.services as any)?.estimated_duration_minutes || 30;
    const endTime = this.minutesToTime(this.timeToMinutes(dto.startTime) + duration);

    const { data: updated, error: updateErr } = await supabase
      .from('appointments')
      .update({
        appointment_date: dto.appointmentDate,
        start_time: dto.startTime,
        end_time: endTime,
        slot_number: allocatedSlotNumber,
        notes: dto.reason
          ? `${appointment.notes ? appointment.notes + ' | ' : ''}RESCHEDULED: ${dto.reason}`
          : appointment.notes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', appointmentId)
      .eq('status', AppointmentStatus.CONFIRMED)
      .select('*, services(name, prefix), branches(name)')
      .maybeSingle();

    if (updateErr) {
      if (updateErr.code === '23505') {
        throw new AppError('Target appointment slot was just booked. Please pick another slot.', 409);
      }
      throw new AppError(`Failed to reschedule appointment: ${updateErr.message}`, 400);
    }
    if (!updated) {
      throw new AppError('Appointment status changed concurrently; please refresh.', 409);
    }

    await recordAuditLog({
      organizationId: appointment.organization_id,
      userId: actor.id,
      action: 'APPOINTMENT_RESCHEDULED',
      entityType: 'APPOINTMENT',
      entityId: appointmentId,
      newValues: { appointmentDate: dto.appointmentDate, startTime: dto.startTime },
    });

    await notificationService.createInAppNotification({
      organizationId: appointment.organization_id,
      customerId: appointment.customer_id,
      eventType: 'APPOINTMENT_RESCHEDULED',
      title: 'Appointment Rescheduled',
      content: `Your appointment has been rescheduled to ${dto.appointmentDate} at ${dto.startTime}.`,
      dedupKey: `APPT_RESCHEDULED_${appointmentId}_${dto.appointmentDate}_${dto.startTime}`,
    });

    return updated;
  }

  /**
   * Converts an appointment to an active queue ticket upon customer check-in
   */
  async checkInAppointment(appointmentId: string, actor: AuthenticatedUser) {
    const appointment = await this.assertAppointmentAccess(appointmentId, actor);

    if (appointment.status !== AppointmentStatus.CONFIRMED) {
      throw new AppError(`Cannot check in appointment with status '${appointment.status}'. Must be CONFIRMED.`, 400);
    }

    if (appointment.ticket_id) {
      throw new AppError('This appointment has already been checked in and issued a ticket.', 400);
    }

    const ticket = await queueEngine.generateToken(
      {
        organizationId: appointment.organization_id,
        branchId: appointment.branch_id,
        departmentId: appointment.department_id,
        serviceId: appointment.service_id,
        fullName: (appointment.customers as any)?.full_name || 'Appointment Customer',
        phone: (appointment.customers as any)?.phone || '',
        email: (appointment.customers as any)?.email || null,
        priorityLevel: PriorityLevel.APPOINTMENT,
        notes: `Checked in from appointment at ${appointment.start_time}`,
        isAppointment: true,
        appointmentId: appointment.id,
      },
      actor
    );

    return {
      appointment,
      ticket,
    };
  }

  /**
   * Cancels an appointment
   */
  async cancelAppointment(appointmentId: string, actor: AuthenticatedUser, reason?: string | null): Promise<Appointment> {
    const supabase = getSupabaseAdmin();
    const appointment = await this.assertAppointmentAccess(appointmentId, actor);

    if (appointment.status !== AppointmentStatus.CONFIRMED) {
      throw new AppError(`Cannot cancel appointment with status '${appointment.status}'.`, 400);
    }

    const { data: updated, error: updateError } = await supabase
      .from('appointments')
      .update({
        status: AppointmentStatus.CANCELLED,
        notes: reason ? `${appointment.notes ? appointment.notes + ' | ' : ''}CANCELLED: ${reason}` : appointment.notes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', appointmentId)
      .select()
      .single();

    if (updateError || !updated) throw new AppError('Failed to cancel appointment', 500);

    await recordAuditLog({
      organizationId: appointment.organization_id,
      userId: actor.id,
      action: 'APPOINTMENT_CANCELLED',
      entityType: 'APPOINTMENT',
      entityId: appointmentId,
      newValues: { reason },
    });

    await notificationService.createInAppNotification({
      organizationId: appointment.organization_id,
      customerId: appointment.customer_id,
      eventType: 'APPOINTMENT_CANCELLED',
      title: 'Appointment Cancelled',
      content: `Your appointment on ${appointment.appointment_date} at ${String(appointment.start_time).slice(0, 5)} has been cancelled.`,
      dedupKey: `APPT_CANCELLED_${appointmentId}`,
    });

    return updated as Appointment;
  }

  /**
   * Retrieves customer's appointments
   */
  async getCustomerAppointments(userId: string) {
    const supabase = getSupabaseAdmin();

    const { data: customers } = await supabase
      .from('customers')
      .select('id')
      .eq('user_id', userId);

    if (!customers || customers.length === 0) return [];

    const customerIds = customers.map((c: { id: string }) => c.id);

    const { data, error } = await supabase
      .from('appointments')
      .select(
        `
        *,
        organizations(id, name),
        branches(id, name, address_line1, city, state, phone),
        services(id, name, prefix, estimated_duration_minutes),
        departments(id, name)
      `
      )
      .in('customer_id', customerIds)
      .order('appointment_date', { ascending: false })
      .order('start_time', { ascending: true });

    if (error) throw new AppError(`Failed to fetch appointments: ${error.message}`, 500);
    return data || [];
  }

  /**
   * Lists appointments for a branch (Admin / Manager / Staff)
   */
  async getBranchAppointments(
    branchId: string,
    filters?: { date?: string; status?: string; serviceId?: string }
  ) {
    const supabase = getSupabaseAdmin();
    let query = supabase
      .from('appointments')
      .select(
        '*, customers(id, full_name, phone, email), services(id, name, prefix), departments(id, name)'
      )
      .eq('branch_id', branchId)
      .order('appointment_date', { ascending: false })
      .order('start_time', { ascending: true });

    if (filters?.date) query = query.eq('appointment_date', filters.date);
    if (filters?.status) query = query.eq('status', filters.status);
    if (filters?.serviceId) query = query.eq('service_id', filters.serviceId);

    const { data, error } = await query.limit(100);
    if (error) throw new AppError(`Failed to fetch branch appointments: ${error.message}`, 500);
    return data || [];
  }

  private timeToMinutes(timeStr: string): number {
    const [h, m] = timeStr.split(':').map(Number);
    return h * 60 + m;
  }

  private minutesToTime(minutes: number): string {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
}

export const appointmentService = new AppointmentService();
