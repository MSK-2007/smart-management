import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  registerSchema,
  createBranchSchema,
  createCounterSchema,
  createStaffSchema,
  loginSchema,
  createTicketSchema,
  createAppointmentSchema,
  ticketActionSchema,
  changePrioritySchema,
  transferTicketSchema,
  updateRecommendationSchema,
  updateIntegrationSettingSchema,
  whatsappSimulatorSendSchema,
  ivrSimulatorCallSchema,
  executeAutomationSweepSchema,
} from './schemas.js';
import { UserRole, CounterStatus, PriorityLevel } from './enums.js';

describe('Shared Schemas Validation', () => {
  it('should validate valid registration payload', () => {
    const valid = {
      email: 'admin@smartqueue.com',
      password: 'StrongPassword123!',
      firstName: 'Admin',
      lastName: 'User',
      role: UserRole.ADMIN,
    };
    const result = registerSchema.safeParse(valid);
    assert.strictEqual(result.success, true);
  });

  it('should reject invalid password in registration', () => {
    const invalid = {
      email: 'admin@smartqueue.com',
      password: 'weak',
      firstName: 'Admin',
      lastName: 'User',
    };
    const result = registerSchema.safeParse(invalid);
    assert.strictEqual(result.success, false);
  });

  it('should validate valid branch creation payload', () => {
    const valid = {
      organizationId: '123e4567-e89b-12d3-a456-426614174000',
      name: 'Downtown Main Branch',
      code: 'DWTN-01',
      addressLine1: '123 Enterprise Avenue',
      city: 'Bangalore',
      state: 'Karnataka',
      postalCode: '560001',
      country: 'India',
    };
    const result = createBranchSchema.safeParse(valid);
    assert.strictEqual(result.success, true);
  });

  it('should validate counter creation payload with status', () => {
    const valid = {
      organizationId: '123e4567-e89b-12d3-a456-426614174000',
      branchId: '123e4567-e89b-12d3-a456-426614174001',
      name: 'Counter 1',
      number: 'C1',
      status: CounterStatus.AVAILABLE,
    };
    const result = createCounterSchema.safeParse(valid);
    assert.strictEqual(result.success, true);
  });

  it('should validate Phase 2 walk-in ticket creation schema', () => {
    const valid = {
      branchId: '123e4567-e89b-12d3-a456-426614174001',
      serviceId: '123e4567-e89b-12d3-a456-426614174002',
      fullName: 'Alice Walker',
      phone: '9876543210',
      priorityLevel: PriorityLevel.REGULAR,
    };
    const result = createTicketSchema.safeParse(valid);
    assert.strictEqual(result.success, true);

    const invalid = {
      branchId: 'not-a-uuid',
      serviceId: '123e4567-e89b-12d3-a456-426614174002',
      fullName: '',
      phone: '123',
    };
    const invalidResult = createTicketSchema.safeParse(invalid);
    assert.strictEqual(invalidResult.success, false);
  });

  it('should validate Phase 2 appointment creation schema', () => {
    const valid = {
      branchId: '123e4567-e89b-12d3-a456-426614174001',
      serviceId: '123e4567-e89b-12d3-a456-426614174002',
      appointmentDate: '2026-12-05',
      startTime: '10:30',
      fullName: 'Bob Smith',
      phone: '9123456780',
    };
    const result = createAppointmentSchema.safeParse(valid);
    assert.strictEqual(result.success, true);

    const invalidTime = {
      ...valid,
      startTime: '25:99', // Invalid time format
    };
    const invalidResult = createAppointmentSchema.safeParse(invalidTime);
    assert.strictEqual(invalidResult.success, false);
  });

  it('should validate Phase 2 priority change and transfer schemas', () => {
    const validPriority = {
      priorityLevel: PriorityLevel.EMERGENCY,
      reason: 'Medical critical emergency patient',
    };
    assert.strictEqual(changePrioritySchema.safeParse(validPriority).success, true);

    const invalidPriority = {
      priorityLevel: PriorityLevel.EMERGENCY,
      reason: '', // Mandatory reason required
    };
    assert.strictEqual(changePrioritySchema.safeParse(invalidPriority).success, false);

    const validTransfer = {
      targetDepartmentId: '123e4567-e89b-12d3-a456-426614174003',
      targetServiceId: '123e4567-e89b-12d3-a456-426614174004',
      reason: 'Redirecting to documentation verification',
    };
    assert.strictEqual(transferTicketSchema.safeParse(validTransfer).success, true);
  });

  it('should validate Phase 3 recommendation and integration setting schemas', () => {
    assert.strictEqual(updateRecommendationSchema.safeParse({ status: 'APPROVED' }).success, true);
    assert.strictEqual(updateRecommendationSchema.safeParse({ status: 'DISMISSED' }).success, true);
    assert.strictEqual(updateRecommendationSchema.safeParse({ status: 'INVALID' }).success, false);

    const validIntegration = {
      isEnabled: true,
      isSandbox: true,
      config: { phoneNumberId: '12345678' },
    };
    assert.strictEqual(updateIntegrationSettingSchema.safeParse(validIntegration).success, true);
  });

  it('should validate Phase 3 WhatsApp & IVR simulator schemas', () => {
    const validWA = {
      to: '+919876543210',
      templateName: 'token_generated',
      parameters: {
        customerName: 'Rahul',
        ticketNumber: 'A-101',
      },
    };
    assert.strictEqual(whatsappSimulatorSendSchema.safeParse(validWA).success, true);

    const validIVR = {
      from: '+919876543210',
      language: 'kn',
      tokenNumber: '101',
      action: 'QUERY_TOKEN',
    };
    assert.strictEqual(ivrSimulatorCallSchema.safeParse(validIVR).success, true);
  });

  it('should validate Phase 3 automation sweep schema', () => {
    const validSweep = {
      branchId: '123e4567-e89b-12d3-a456-426614174001',
      jobType: 'NO_SHOW_SWEEP',
      gracePeriodMinutes: 15,
    };
    assert.strictEqual(executeAutomationSweepSchema.safeParse(validSweep).success, true);
  });
});
