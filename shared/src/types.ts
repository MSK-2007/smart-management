import {
  UserRole,
  CounterStatus,
  StaffStatus,
  QueueTicketStatus,
  PriorityLevel,
  NotificationChannel,
  NotificationStatus,
  DayOfWeek,
} from './enums.js';

export interface BaseEntity {
  id: string;
  created_at: string;
  updated_at: string;
}

export interface Profile extends BaseEntity {
  email: string;
  first_name: string;
  last_name: string;
  phone?: string | null;
  avatar_url?: string | null;
  role: UserRole;
  is_active: boolean;
  metadata?: Record<string, unknown> | null;
}

export interface Organization extends BaseEntity {
  name: string;
  slug: string;
  code: string;
  logo_url?: string | null;
  website?: string | null;
  is_active: boolean;
  settings?: Record<string, unknown> | null;
}

export interface OrganizationMember extends BaseEntity {
  organization_id: string;
  user_id: string;
  role: UserRole;
  is_primary: boolean;
}

export interface OperatingHoursDay {
  day: DayOfWeek;
  is_open: boolean;
  open_time: string; // "09:00"
  close_time: string; // "17:00"
  lunch_start?: string | null;
  lunch_end?: string | null;
}

export interface BranchHoliday {
  date: string; // "YYYY-MM-DD"
  name: string;
  is_recurring: boolean;
}

export interface BranchSettings extends BaseEntity {
  branch_id: string;
  operating_hours: OperatingHoursDay[];
  holidays: BranchHoliday[];
  timezone: string;
  max_capacity: number;
  allow_walkins: boolean;
  allow_appointments: boolean;
  estimated_wait_calculation_method: 'HISTORICAL' | 'FIXED' | 'DYNAMIC';
  no_show_timeout_minutes: number;
  notification_preferences: {
    sms_enabled: boolean;
    whatsapp_enabled: boolean;
    ivr_enabled: boolean;
  };
}

export interface Branch extends BaseEntity {
  organization_id: string;
  name: string;
  code: string;
  address_line1: string;
  address_line2?: string | null;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  phone?: string | null;
  email?: string | null;
  is_active: boolean;
  settings?: BranchSettings | null;
}

export interface Department extends BaseEntity {
  organization_id: string;
  branch_id: string;
  name: string;
  code: string;
  description?: string | null;
  is_active: boolean;
}

export interface ServiceCategory extends BaseEntity {
  organization_id: string;
  name: string;
  description?: string | null;
  icon?: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface Service extends BaseEntity {
  organization_id: string;
  department_id: string;
  category_id?: string | null;
  name: string;
  code: string;
  description?: string | null;
  prefix: string; // e.g. "A", "B", "CS"
  estimated_duration_minutes: number;
  max_daily_tickets: number;
  is_active: boolean;
}

export interface Counter extends BaseEntity {
  organization_id: string;
  branch_id: string;
  department_id?: string | null;
  name: string;
  number: string;
  status: CounterStatus;
  current_ticket_id?: string | null;
  is_active: boolean;
  services?: string[]; // Service IDs assigned to counter
}

export interface Staff extends BaseEntity {
  user_id: string;
  organization_id: string;
  branch_id: string;
  department_id?: string | null;
  employee_id: string;
  role: UserRole;
  status: StaffStatus;
  skills?: string[] | null;
  profile?: Profile | null;
}

export interface StaffAssignment extends BaseEntity {
  staff_id: string;
  counter_id: string;
  shift_start: string;
  shift_end?: string | null;
  is_active: boolean;
}

export interface Customer extends BaseEntity {
  organization_id: string;
  user_id?: string | null; // Nullable for anonymous walk-ins
  full_name: string;
  phone: string;
  email?: string | null;
  national_id?: string | null;
  is_verified: boolean;
}

export interface CustomerPreference extends BaseEntity {
  customer_id: string;
  preferred_language: string;
  sms_notifications: boolean;
  whatsapp_notifications: boolean;
  ivr_notifications: boolean;
  special_assistance_needed: boolean;
}

export interface QueueTicket extends BaseEntity {
  organization_id: string;
  branch_id: string;
  department_id: string;
  service_id: string;
  customer_id: string;
  counter_id?: string | null;
  staff_id?: string | null;
  ticket_number: string; // e.g. "A-101"
  daily_sequence: number;
  priority_level: PriorityLevel;
  priority_score: number;
  status: QueueTicketStatus;
  issued_at: string;
  called_at?: string | null;
  service_started_at?: string | null;
  service_completed_at?: string | null;
  estimated_wait_minutes?: number | null;
  notes?: string | null;
  is_appointment: boolean;
  appointment_time?: string | null;
}

export interface QueueEvent extends BaseEntity {
  ticket_id: string;
  actor_id?: string | null;
  actor_role?: UserRole | null;
  event_type: string; // e.g., 'TICKET_CREATED', 'CALLED', 'SERVING_STARTED', 'COMPLETED'
  previous_status?: QueueTicketStatus | null;
  new_status: QueueTicketStatus;
  counter_id?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface Notification extends BaseEntity {
  organization_id: string;
  customer_id: string;
  ticket_id?: string | null;
  channel: NotificationChannel;
  recipient: string;
  subject?: string | null;
  content: string;
  status: NotificationStatus;
  retry_count: number;
}

export interface NotificationLog extends BaseEntity {
  notification_id: string;
  channel: NotificationChannel;
  status: NotificationStatus;
  response_payload?: Record<string, unknown> | null;
  error_message?: string | null;
}

export interface SystemSetting extends BaseEntity {
  organization_id?: string | null; // Null for global super admin settings
  key: string;
  value: unknown;
  description?: string | null;
  is_public: boolean;
}

export interface AuditLog extends BaseEntity {
  organization_id?: string | null;
  user_id?: string | null;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  old_values?: Record<string, unknown> | null;
  new_values?: Record<string, unknown> | null;
  ip_address?: string | null;
  user_agent?: string | null;
}

export interface Appointment extends BaseEntity {
  organization_id: string;
  branch_id: string;
  department_id: string;
  service_id: string;
  customer_id: string;
  appointment_date: string; // YYYY-MM-DD
  start_time: string; // HH:MM
  end_time: string; // HH:MM
  slot_number?: number;
  status: import('./enums.js').AppointmentStatus;
  ticket_id?: string | null;
  notes?: string | null;
  customer?: Customer | null;
  service?: Service | null;
  branch?: Branch | null;
}

export interface PublicDisplayItem {
  ticket_number: string;
  counter_name: string;
  counter_number: string;
  service_name: string;
  status: import('./enums.js').QueueTicketStatus;
  called_at?: string | null;
}

export interface PublicDisplayFeed {
  branch_name: string;
  branch_code: string;
  organization_name: string;
  currently_serving: PublicDisplayItem[];
  recently_called: PublicDisplayItem[];
  waiting_count: number;
  updated_at: string;
}

export interface QueueStats {
  total_waiting: number;
  currently_serving: number;
  completed_today: number;
  no_show_today: number;
  cancelled_today: number;
  active_counters: number;
  avg_wait_minutes: number;
  avg_service_minutes: number;
}

// API standard structures
export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
  details?: unknown;
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRole;
  organization_id?: string | null;
  branch_id?: string | null;
  profile: Profile;
}

// ==============================================================================
// PHASE 03 INTELLIGENCE & ENTERPRISE AUTOMATION MODELS
// ==============================================================================

export type CrowdLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'VERY_HIGH';
export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';
export type RecommendationAction = 'OPEN_COUNTER' | 'CLOSE_COUNTER' | 'REASSIGN_STAFF' | 'RECONFIGURE_SERVICES';

export interface WaitingTimePrediction extends BaseEntity {
  organization_id: string;
  branch_id: string;
  service_id?: string | null;
  ticket_id?: string | null;
  predicted_wait_minutes: number;
  confidence_score: number;
  model_version: string;
  factors: {
    queue_length: number;
    active_counters: number;
    avg_service_time_minutes: number;
    priority_boost: number;
    historical_samples_count: number;
  };
}

export interface QueueForecast extends BaseEntity {
  organization_id: string;
  branch_id: string;
  service_id?: string | null;
  forecast_window: '30M' | '1H' | '2H' | 'DAY';
  target_time: string;
  predicted_arrivals: number;
  lower_bound: number;
  upper_bound: number;
  actual_arrivals?: number | null;
  model_version: string;
}

export interface CounterAllocationRecommendation extends BaseEntity {
  organization_id: string;
  branch_id: string;
  counter_id?: string | null;
  department_id?: string | null;
  recommended_action: RecommendationAction;
  reason: string;
  expected_impact: {
    wait_reduction_minutes?: number;
    throughput_gain_percent?: number;
  };
  status: 'PENDING' | 'APPROVED' | 'DISMISSED';
  approved_by?: string | null;
  approved_at?: string | null;
}

export interface CrowdPrediction extends BaseEntity {
  organization_id: string;
  branch_id: string;
  current_level: CrowdLevel;
  predicted_level_30m: CrowdLevel;
  predicted_level_1h: CrowdLevel;
  predicted_level_2h: CrowdLevel;
  peak_time?: string | null;
  active_waiting_count: number;
  estimated_capacity: number;
  utilization_rate: number;
}

export interface NoShowRiskPrediction extends BaseEntity {
  organization_id: string;
  branch_id: string;
  customer_id?: string | null;
  appointment_id?: string | null;
  risk_score: number; // 0.00 to 1.00
  risk_level: RiskLevel;
  contributing_factors: {
    past_no_show_count?: number;
    past_completed_count?: number;
    lead_days?: number;
    appointment_hour?: number;
    historical_rate?: number;
  };
  confidence: 'LOW' | 'MEDIUM' | 'HIGH';
  model_version: string;
}

export interface AutomationJob extends BaseEntity {
  organization_id: string;
  branch_id: string;
  job_type: 'NO_SHOW_SWEEP' | 'QUEUE_TIMEOUT_SWEEP' | 'APPOINTMENT_REMINDER_SWEEP';
  status: 'SUCCESS' | 'FAILED' | 'RUNNING';
  items_processed: number;
  items_affected: number;
  execution_duration_ms: number;
  error_message?: string | null;
}

export interface IntegrationSetting extends BaseEntity {
  organization_id: string;
  channel: 'WHATSAPP' | 'TWILIO_IVR';
  is_enabled: boolean;
  is_sandbox: boolean;
  config: Record<string, unknown>;
}

export interface WhatsAppMessagePayload {
  to: string;
  templateName: string;
  languageCode: string;
  parameters: {
    customerName: string;
    ticketNumber?: string;
    branchName?: string;
    counterName?: string;
    position?: number;
    estimatedWaitMinutes?: number;
    appointmentTime?: string;
  };
}

export interface IVRCallSession {
  callSid: string;
  from: string;
  to: string;
  language: 'en' | 'kn';
  step: 'LANGUAGE_SELECTION' | 'MAIN_MENU' | 'TOKEN_LOOKUP' | 'STATUS_ANNOUNCEMENT';
  tokenNumber?: string;
  status: 'RINGING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
}
