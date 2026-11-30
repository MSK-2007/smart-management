/**
 * Smart Queue 2.0 - Core Domain Enums
 */

export enum UserRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  ADMIN = 'ADMIN',
  BRANCH_MANAGER = 'BRANCH_MANAGER',
  STAFF = 'STAFF',
  CUSTOMER = 'CUSTOMER',
}

export enum CounterStatus {
  AVAILABLE = 'AVAILABLE',
  OCCUPIED = 'OCCUPIED',
  BREAK = 'BREAK',
  OFFLINE = 'OFFLINE',
}

export enum StaffStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  ON_LEAVE = 'ON_LEAVE',
}

export enum QueueTicketStatus {
  WAITING = 'WAITING',
  CALLED = 'CALLED',
  SERVING = 'SERVING',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
  NO_SHOW = 'NO_SHOW',
  ON_HOLD = 'ON_HOLD',
  TRANSFERRED = 'TRANSFERRED',
}

export enum PriorityLevel {
  EMERGENCY = 'EMERGENCY',
  CRITICAL = 'CRITICAL',
  SENIOR_CITIZEN = 'SENIOR_CITIZEN',
  DISABILITY = 'DISABILITY',
  APPOINTMENT = 'APPOINTMENT',
  REGULAR = 'REGULAR',
}

export enum PriorityWeight {
  EMERGENCY = 100,
  CRITICAL = 80,
  SENIOR_CITIZEN = 60,
  DISABILITY = 60,
  APPOINTMENT = 40,
  REGULAR = 10,
}

export enum NotificationChannel {
  SMS = 'SMS',
  WHATSAPP = 'WHATSAPP',
  EMAIL = 'EMAIL',
  IVR = 'IVR',
}

export enum NotificationStatus {
  PENDING = 'PENDING',
  SENT = 'SENT',
  DELIVERED = 'DELIVERED',
  FAILED = 'FAILED',
}

export enum DayOfWeek {
  MONDAY = 'MONDAY',
  TUESDAY = 'TUESDAY',
  WEDNESDAY = 'WEDNESDAY',
  THURSDAY = 'THURSDAY',
  FRIDAY = 'FRIDAY',
  SATURDAY = 'SATURDAY',
  SUNDAY = 'SUNDAY',
}

export enum AppointmentStatus {
  CONFIRMED = 'CONFIRMED',
  CHECKED_IN = 'CHECKED_IN',
  CANCELLED = 'CANCELLED',
  NO_SHOW = 'NO_SHOW',
  COMPLETED = 'COMPLETED',
}

export enum QueueActionType {
  CALL = 'CALL',
  RECALL = 'RECALL',
  START = 'START',
  COMPLETE = 'COMPLETE',
  NO_SHOW = 'NO_SHOW',
  HOLD = 'HOLD',
  RESUME = 'RESUME',
  TRANSFER = 'TRANSFER',
  CANCEL = 'CANCEL',
  CHANGE_PRIORITY = 'CHANGE_PRIORITY',
}
