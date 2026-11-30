import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from './auditService.js';
import { queueEngine } from './queueEngine.js';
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
  /**
   * Computes available appointment slots for a service on a given date
   */
  async getAvailableSlots(branchId: string, serviceId: string, dateStr: string) {
    const supabase = getSupabaseAdmin();

    // 1. Fetch branch settings (for operating hours)
    const { data: branchSettings } = await supabase
      .from('branch_settings')
      .select('*')
      .eq('branch_id', branchId)
      .maybeSingle();

    // 2. Fetch service duration
    const { data: service, error: serviceError } = await supabase
      .from('services')
      .select('id, name, estimated_duration_minutes, department_id, organization_id')
      .eq('id', serviceId)
      .single();

    if (serviceError || !service) {
      throw new AppError('Service not found', 404);
    }

    const duration = service.estimated_duration_minutes || 30;

    // Determine operating hours for the given date's day of week
    const targetDate = new Date(dateStr);
    const dayNames = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
    const dayOfWeek = dayNames[targetDate.getDay()];

    let openTime = '09:00';
    let closeTime = '17:00';

    if (branchSettings?.operating_hours && Array.isArray(branchSettings.operating_hours)) {
      const dayConfig = branchSettings.operating_hours.find((d: { day: string }) => d.day === dayOfWeek);
      if (dayConfig && !dayConfig.is_open) {
        return {
          date: dateStr,
          dayOfWeek,
          isOpen: false,
          slots: [],
        };
      }
      if (dayConfig) {
        openTime = dayConfig.open_time || openTime;
        closeTime = dayConfig.close_time || closeTime;
      }
    }

    // 3. Query existing booked appointments for the day
    const { data: bookedAppointments } = await supabase
      .from('appointments')
      .select('start_time, end_time, status')
      .eq('branch_id', branchId)
      .eq('service_id', serviceId)
      .eq('appointment_date', dateStr)
      .in('status', [AppointmentStatus.CONFIRMED, AppointmentStatus.CHECKED_IN]);

    const bookedSet = new Set((bookedAppointments || []).map((a: { start_time: string }) => a.start_time.substring(0, 5)));

    // 4. Generate all potential slots from openTime to closeTime
    const slots: { startTime: string; endTime: string; isAvailable: boolean }[] = [];
    let currentMinutes = this.timeToMinutes(openTime);
    const closeMinutes = this.timeToMinutes(closeTime);

    while (currentMinutes + duration <= closeMinutes) {
      const slotStart = this.minutesToTime(currentMinutes);
      const slotEnd = this.minutesToTime(currentMinutes + duration);

      slots.push({
        startTime: slotStart,
        endTime: slotEnd,
        isAvailable: !bookedSet.has(slotStart),
      });

      currentMinutes += duration;
    }

    return {
      date: dateStr,
      dayOfWeek,
      isOpen: true,
      serviceName: service.name,
      durationMinutes: duration,
      slots,
    };
  }

  /**
   * Books a customer appointment with database-level uniqueness enforcement
   */
  async bookAppointment(dto: CreateAppointmentDTO, actor?: AuthenticatedUser): Promise<Appointment> {
    const supabase = getSupabaseAdmin();

    // 1. Fetch service details
    const { data: service, error: serviceError } = await supabase
      .from('services')
      .select('*, departments(id, organization_id, branch_id)')
      .eq('id', dto.serviceId)
      .single();

    if (serviceError || !service) {
      throw new AppError('Service not found', 404);
    }

    // Guard: Prevent past appointments
    const todayStr = new Date().toISOString().split('T')[0];
    if (dto.appointmentDate < todayStr) {
      throw new AppError('Cannot book an appointment for a past date', 400);
    }

    if (dto.appointmentDate === todayStr) {
      const now = new Date();
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      if (this.timeToMinutes(dto.startTime) <= currentMinutes) {
        throw new AppError('Cannot book a past time slot today', 400);
      }
    }

    const orgId = dto.organizationId || service.organization_id;
    const deptId = dto.departmentId || service.department_id;
    const duration = service.estimated_duration_minutes || 30;

    // Calculate end time
    const startMinutes = this.timeToMinutes(dto.startTime);
    const endTime = this.minutesToTime(startMinutes + duration);

    // Guard: Slot Capacity Check
    const slotCapacity = (service as any).slot_capacity || 1;
    const { data: existingSlots } = await supabase
      .from('appointments')
      .select('slot_number')
      .eq('branch_id', dto.branchId)
      .eq('service_id', dto.serviceId)
      .eq('appointment_date', dto.appointmentDate)
      .eq('start_time', dto.startTime)
      .in('status', [AppointmentStatus.CONFIRMED, AppointmentStatus.CHECKED_IN]);

    const bookedNumbers = new Set((existingSlots || []).map((s: { slot_number: number }) => s.slot_number));

    let allocatedSlotNumber = 1;
    let foundSlot = false;
    for (let i = 1; i <= slotCapacity; i++) {
      if (!bookedNumbers.has(i)) {
        allocatedSlotNumber = i;
        foundSlot = true;
        break;
      }
    }

    if (!foundSlot) {
      throw new AppError('This appointment slot has reached maximum capacity. Please select another slot.', 409);
    }

    // 2. Resolve customer
    let customerId: string;
    const { data: existingCustomer } = await supabase
      .from('customers')
      .select('id')
      .eq('organization_id', orgId)
      .eq('phone', dto.phone)
      .maybeSingle();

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

    // 3. Insert appointment (guarded by unique index)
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

    return appointment as Appointment;
  }

  /**
   * Converts an appointment to an active queue ticket upon customer check-in
   */
  async checkInAppointment(appointmentId: string, actor: AuthenticatedUser) {
    const supabase = getSupabaseAdmin();

    const { data: appointment, error } = await supabase
      .from('appointments')
      .select('*, customers(full_name, phone, email)')
      .eq('id', appointmentId)
      .single();

    if (error || !appointment) throw new AppError('Appointment not found', 404);

    if (appointment.status !== AppointmentStatus.CONFIRMED) {
      throw new AppError(`Cannot check in appointment with status '${appointment.status}'. Must be CONFIRMED.`, 400);
    }

    if (appointment.ticket_id) {
      throw new AppError('This appointment has already been checked in and issued a ticket.', 400);
    }

    // Generate queue ticket with high priority
    const ticket = await queueEngine.generateToken(
      {
        organizationId: appointment.organization_id,
        branchId: appointment.branch_id,
        departmentId: appointment.department_id,
        serviceId: appointment.service_id,
        fullName: appointment.customers?.full_name || 'Appointment Customer',
        phone: appointment.customers?.phone || '',
        email: appointment.customers?.email || null,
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

    const { data: appointment, error } = await supabase
      .from('appointments')
      .select('*')
      .eq('id', appointmentId)
      .single();

    if (error || !appointment) throw new AppError('Appointment not found', 404);

    // Customer ownership validation
    if (actor.role === UserRole.CUSTOMER) {
      const { data: customer } = await supabase
        .from('customers')
        .select('id, user_id')
        .eq('id', appointment.customer_id)
        .single();

      if (!customer || customer.user_id !== actor.id) {
        throw new AppError('Forbidden: You can only cancel your own appointments', 403);
      }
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

    return updated as Appointment;
  }

  /**
   * Retrieves customer's appointments
   */
  async getCustomerAppointments(userId: string) {
    const supabase = getSupabaseAdmin();

    // Find customer records linked to this user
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
        branches(id, name, address, phone),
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
