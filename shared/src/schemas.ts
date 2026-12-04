import { z } from 'zod';
import {
  UserRole,
  CounterStatus,
  StaffStatus,
  PriorityLevel,
  DayOfWeek,
} from './enums.js';

// Auth schemas
export const registerSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number')
    .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character'),
  firstName: z.string().min(1, 'First name is required').max(100),
  lastName: z.string().min(1, 'Last name is required').max(100),
  phone: z.string().optional().nullable(),
  organizationName: z.string().min(2, 'Organization name must be at least 2 characters').max(200).optional(),
  organizationType: z.enum(['HOSPITAL', 'CLINIC', 'BANK', 'GOVERNMENT', 'RETAIL', 'OTHER']).optional(),
  website: z.string().url('Please enter a valid website URL').optional().nullable().or(z.literal('')),
  branchName: z.string().min(2).max(150).optional(),
  branchAddress: z.string().min(1).max(200).optional(),
  branchCity: z.string().min(1).max(100).optional(),
  branchState: z.string().min(1).max(100).optional(),
  branchPostalCode: z.string().min(1).max(20).optional(),
  role: z.nativeEnum(UserRole).default(UserRole.CUSTOMER),
});

export const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
});

export const resetPasswordSchema = z.object({
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  token: z.string().min(1, 'Reset token is required'),
});

export const updateProfileSchema = z.object({
  firstName: z.string().min(1).max(100).optional(),
  lastName: z.string().min(1).max(100).optional(),
  phone: z.string().optional().nullable(),
  avatarUrl: z.string().url().optional().nullable(),
});

// Organization schemas
export const createOrganizationSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(200),
  slug: z
    .string()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9-]+$/, 'Slug must be alphanumeric and hyphenated only'),
  code: z
    .string()
    .min(2)
    .max(20)
    .regex(/^[A-Z0-9]+$/, 'Code must be uppercase alphanumeric'),
  organizationType: z.enum(['HOSPITAL', 'CLINIC', 'BANK', 'GOVERNMENT', 'RETAIL', 'OTHER']).optional(),
  contactPhone: z.string().max(40).optional().nullable(),
  website: z.string().url().optional().nullable(),
  logoUrl: z.string().url().optional().nullable(),
});

export const updateOrganizationSchema = createOrganizationSchema.partial();

// Operating hours & holidays
export const operatingHourDaySchema = z.object({
  day: z.nativeEnum(DayOfWeek),
  is_open: z.boolean(),
  open_time: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Format must be HH:MM'),
  close_time: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Format must be HH:MM'),
  lunch_start: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Format must be HH:MM').optional().nullable(),
  lunch_end: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Format must be HH:MM').optional().nullable(),
});

export const branchHolidaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format must be YYYY-MM-DD'),
  name: z.string().min(1).max(150),
  is_recurring: z.boolean().default(false),
});

export const branchSettingsSchema = z.object({
  operating_hours: z.array(operatingHourDaySchema).optional(),
  holidays: z.array(branchHolidaySchema).optional(),
  timezone: z.string().default('Asia/Kolkata'),
  max_capacity: z.number().int().min(1).default(500),
  allow_walkins: z.boolean().default(true),
  allow_appointments: z.boolean().default(true),
  estimated_wait_calculation_method: z.enum(['HISTORICAL', 'FIXED', 'DYNAMIC']).default('HISTORICAL'),
  no_show_timeout_minutes: z.number().int().min(1).max(120).default(15),
  notification_preferences: z
    .object({
      sms_enabled: z.boolean().default(true),
      whatsapp_enabled: z.boolean().default(true),
      ivr_enabled: z.boolean().default(false),
    })
    .default({
      sms_enabled: true,
      whatsapp_enabled: true,
      ivr_enabled: false,
    }),
});

// Branch schemas
export const createBranchSchema = z.object({
  organizationId: z.string().uuid(),
  name: z.string().min(2).max(150),
  code: z
    .string()
    .min(2)
    .max(20)
    .regex(/^[A-Z0-9_-]+$/, 'Code must be uppercase alphanumeric or hyphens'),
  addressLine1: z.string().min(5).max(255),
  addressLine2: z.string().max(255).optional().nullable(),
  city: z.string().min(2).max(100),
  state: z.string().min(2).max(100),
  postalCode: z.string().min(3).max(20),
  country: z.string().min(2).max(100).default('India'),
  phone: z.string().optional().nullable(),
  email: z.string().email().optional().nullable(),
  settings: branchSettingsSchema.optional(),
});

export const updateBranchSchema = createBranchSchema
  .partial()
  .omit({ organizationId: true })
  .extend({
    isActive: z.boolean().optional(),
  });

// Department schemas
export const createDepartmentSchema = z.object({
  organizationId: z.string().uuid(),
  branchId: z.string().uuid(),
  name: z.string().min(2).max(100),
  code: z.string().min(2).max(20),
  description: z.string().max(500).optional().nullable(),
});

export const updateDepartmentSchema = createDepartmentSchema
  .partial()
  .omit({
    organizationId: true,
    branchId: true,
  })
  .extend({
    isActive: z.boolean().optional(),
  });

// Counter schemas
export const createCounterSchema = z.object({
  organizationId: z.string().uuid(),
  branchId: z.string().uuid(),
  departmentId: z.string().uuid().optional().nullable(),
  name: z.string().min(2).max(100),
  number: z.string().min(1).max(20),
  status: z.nativeEnum(CounterStatus).default(CounterStatus.OFFLINE),
  serviceIds: z.array(z.string().uuid()).optional(),
});

export const updateCounterSchema = createCounterSchema
  .partial()
  .omit({
    organizationId: true,
    branchId: true,
  })
  .extend({
    isActive: z.boolean().optional(),
  });

export const updateCounterStatusSchema = z.object({
  status: z.nativeEnum(CounterStatus),
});

// Staff schemas
export const createStaffSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  phone: z.string().optional().nullable(),
  organizationId: z.string().uuid(),
  branchId: z.string().uuid(),
  departmentId: z.string().uuid().optional().nullable(),
  employeeId: z.string().min(1).max(50),
  role: z.enum([UserRole.ADMIN, UserRole.BRANCH_MANAGER, UserRole.STAFF]),
  skills: z.array(z.string()).optional(),
});

export const updateStaffSchema = z.object({
  firstName: z.string().min(1).max(100).optional(),
  lastName: z.string().min(1).max(100).optional(),
  phone: z.string().optional().nullable(),
  branchId: z.string().uuid().optional(),
  departmentId: z.string().uuid().optional().nullable(),
  employeeId: z.string().min(1).max(50).optional(),
  role: z.enum([UserRole.ADMIN, UserRole.BRANCH_MANAGER, UserRole.STAFF]).optional(),
  status: z.nativeEnum(StaffStatus).optional(),
  isActive: z.boolean().optional(),
  skills: z.array(z.string()).optional(),
});

export const assignStaffToCounterSchema = z.object({
  staffId: z.string().uuid(),
  counterId: z.string().uuid(),
});

// Service schemas
export const createServiceSchema = z.object({
  organizationId: z.string().uuid(),
  departmentId: z.string().uuid(),
  categoryId: z.string().uuid().optional().nullable(),
  name: z.string().min(2).max(150),
  code: z.string().min(2).max(20),
  description: z.string().max(500).optional().nullable(),
  prefix: z.string().min(1).max(5),
  estimatedDurationMinutes: z.number().int().min(1).max(480).default(15),
  maxDailyTickets: z.number().int().min(0).default(0), // 0 = unlimited
});

export const updateServiceSchema = createServiceSchema
  .partial()
  .omit({
    organizationId: true,
  })
  .extend({
    isActive: z.boolean().optional(),
  });

// System Settings schema
export const updateSystemSettingSchema = z.object({
  key: z.string().min(1).max(100),
  value: z.unknown(),
  description: z.string().optional().nullable(),
  isPublic: z.boolean().default(false),
});

// ==============================================================================
// PHASE 02 QUEUE & APPOINTMENT SCHEMAS
// ==============================================================================

export const createTicketSchema = z.object({
  organizationId: z.string().uuid().optional(),
  branchId: z.string().uuid('Valid Branch ID is required'),
  departmentId: z.string().uuid().optional(),
  serviceId: z.string().uuid('Valid Service ID is required'),
  fullName: z.string().min(1, 'Full name is required').max(150),
  phone: z.string().min(7, 'Phone number must be at least 7 digits').max(20),
  email: z.string().email().optional().nullable(),
  priorityLevel: z.nativeEnum(PriorityLevel).default(PriorityLevel.REGULAR),
  notes: z.string().max(500).optional().nullable(),
  isAppointment: z.boolean().default(false),
  appointmentId: z.string().uuid().optional().nullable(),
});

export const callNextSchema = z.object({
  counterId: z.string().uuid('Valid Counter ID is required'),
});

export const ticketActionSchema = z.object({
  counterId: z.string().uuid().optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  targetDepartmentId: z.string().uuid().optional().nullable(),
  targetServiceId: z.string().uuid().optional().nullable(),
  reason: z.string().max(250).optional().nullable(),
});

export const changePrioritySchema = z.object({
  priorityLevel: z.nativeEnum(PriorityLevel),
  reason: z.string().min(1, 'Reason for priority change is required').max(250),
});

export const transferTicketSchema = z.object({
  targetDepartmentId: z.string().uuid('Target department ID is required'),
  targetServiceId: z.string().uuid('Target service ID is required'),
  reason: z.string().min(1, 'Transfer reason is required').max(250),
});

export const createAppointmentSchema = z.object({
  organizationId: z.string().uuid().optional(),
  branchId: z.string().uuid('Valid Branch ID is required'),
  departmentId: z.string().uuid().optional(),
  serviceId: z.string().uuid('Valid Service ID is required'),
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be HH:MM'),
  fullName: z.string().min(1, 'Full name is required').max(150),
  phone: z.string().min(7, 'Phone number must be at least 7 digits').max(20),
  email: z.string().email().optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

export const checkInAppointmentSchema = z.object({
  appointmentId: z.string().uuid('Valid Appointment ID is required'),
});

export const cancelAppointmentSchema = z.object({
  reason: z.string().max(250).optional().nullable(),
});

export const rescheduleAppointmentSchema = z.object({
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be HH:MM'),
  reason: z.string().max(250).optional().nullable(),
});

export const appointmentConfigSchema = z.object({
  allowAppointments: z.boolean().optional(),
  timezone: z.string().min(2).max(100).optional(),
  maxCapacity: z.number().int().min(1).max(10000).optional(),
  defaultSlotCapacity: z.number().int().min(1).max(100).optional(),
  operatingHours: z.array(operatingHourDaySchema).optional(),
});

export const queueFilterSchema = z.object({
  branchId: z.string().uuid().optional(),
  departmentId: z.string().uuid().optional(),
  serviceId: z.string().uuid().optional(),
  status: z.string().optional(),
  priority: z.string().optional(),
  search: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

// ==============================================================================
// PHASE 03 SCHEMAS: INTELLIGENCE, AUTOMATION & COMMUNICATION
// ==============================================================================

export const updateRecommendationSchema = z.object({
  status: z.enum(['APPROVED', 'DISMISSED']),
});

export const updateIntegrationSettingSchema = z.object({
  isEnabled: z.boolean().default(false),
  isSandbox: z.boolean().default(true),
  config: z.record(z.unknown()).default({}),
});

export const whatsappSimulatorSendSchema = z.object({
  to: z.string().min(7).max(20),
  templateName: z.enum([
    'booking_confirmation',
    'token_generated',
    'queue_position_update',
    'your_turn_alert',
    'appointment_reminder',
    'service_completed',
  ]),
  languageCode: z.string().default('en'),
  parameters: z.object({
    customerName: z.string().min(1),
    ticketNumber: z.string().optional(),
    branchName: z.string().optional(),
    counterName: z.string().optional(),
    position: z.number().optional(),
    estimatedWaitMinutes: z.number().optional(),
    appointmentTime: z.string().optional(),
  }),
});

export const ivrSimulatorCallSchema = z.object({
  from: z.string().min(7).max(20),
  language: z.enum(['en', 'kn']).default('en'),
  tokenNumber: z.string().optional(),
  action: z.enum(['INCOMING_CALL', 'SELECT_LANGUAGE', 'QUERY_TOKEN']),
});

export const executeAutomationSweepSchema = z.object({
  branchId: z.string().uuid(),
  jobType: z.enum(['NO_SHOW_SWEEP', 'QUEUE_TIMEOUT_SWEEP', 'APPOINTMENT_REMINDER_SWEEP']),
  gracePeriodMinutes: z.number().int().min(1).max(180).default(15),
});
