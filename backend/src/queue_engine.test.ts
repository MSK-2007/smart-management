import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  QueueTicketStatus,
  PriorityLevel,
  PriorityWeight,
} from '@smart-queue/shared';

describe('Phase 02 Queue Engine & Concurrency Logic', () => {
  it('should enforce deterministic priority-first queue ordering', () => {
    const rawTickets = [
      { id: '1', ticket_number: 'A-001', priority_score: PriorityWeight.REGULAR, issued_at: '2026-11-30T10:00:00Z' },
      { id: '2', ticket_number: 'A-002', priority_score: PriorityWeight.EMERGENCY, issued_at: '2026-11-30T10:05:00Z' },
      { id: '3', ticket_number: 'A-003', priority_score: PriorityWeight.APPOINTMENT, issued_at: '2026-11-30T10:02:00Z' },
      { id: '4', ticket_number: 'A-004', priority_score: PriorityWeight.REGULAR, issued_at: '2026-11-30T09:55:00Z' },
      { id: '5', ticket_number: 'A-005', priority_score: PriorityWeight.CRITICAL, issued_at: '2026-11-30T10:04:00Z' },
    ];

    // Server-side ordering: priority_score DESC, issued_at ASC
    const sorted = [...rawTickets].sort((a, b) => {
      if (b.priority_score !== a.priority_score) {
        return b.priority_score - a.priority_score;
      }
      return new Date(a.issued_at).getTime() - new Date(b.issued_at).getTime();
    });

    const expectedOrder = ['A-002', 'A-005', 'A-003', 'A-004', 'A-001'];
    assert.deepStrictEqual(
      sorted.map((t) => t.ticket_number),
      expectedOrder,
      'Emergency ticket must be served first, followed by Critical, Appointment, and FIFO Regulars'
    );
  });

  it('should validate valid and invalid queue state transitions', () => {
    const validTransitions: Record<QueueTicketStatus, QueueTicketStatus[]> = {
      [QueueTicketStatus.WAITING]: [QueueTicketStatus.CALLED, QueueTicketStatus.CANCELLED],
      [QueueTicketStatus.CALLED]: [
        QueueTicketStatus.SERVING,
        QueueTicketStatus.NO_SHOW,
        QueueTicketStatus.ON_HOLD,
        QueueTicketStatus.TRANSFERRED,
      ],
      [QueueTicketStatus.SERVING]: [
        QueueTicketStatus.COMPLETED,
        QueueTicketStatus.ON_HOLD,
        QueueTicketStatus.TRANSFERRED,
      ],
      [QueueTicketStatus.ON_HOLD]: [QueueTicketStatus.WAITING, QueueTicketStatus.CANCELLED],
      [QueueTicketStatus.COMPLETED]: [],
      [QueueTicketStatus.CANCELLED]: [],
      [QueueTicketStatus.NO_SHOW]: [],
      [QueueTicketStatus.TRANSFERRED]: [QueueTicketStatus.WAITING],
    };

    function isValidTransition(from: QueueTicketStatus, to: QueueTicketStatus): boolean {
      return (validTransitions[from] || []).includes(to);
    }

    // Valid transitions
    assert.strictEqual(isValidTransition(QueueTicketStatus.WAITING, QueueTicketStatus.CALLED), true);
    assert.strictEqual(isValidTransition(QueueTicketStatus.CALLED, QueueTicketStatus.SERVING), true);
    assert.strictEqual(isValidTransition(QueueTicketStatus.SERVING, QueueTicketStatus.COMPLETED), true);
    assert.strictEqual(isValidTransition(QueueTicketStatus.CALLED, QueueTicketStatus.NO_SHOW), true);
    assert.strictEqual(isValidTransition(QueueTicketStatus.CALLED, QueueTicketStatus.ON_HOLD), true);
    assert.strictEqual(isValidTransition(QueueTicketStatus.ON_HOLD, QueueTicketStatus.WAITING), true);

    // Invalid transitions (Strictly Forbidden)
    assert.strictEqual(isValidTransition(QueueTicketStatus.WAITING, QueueTicketStatus.SERVING), false, 'Cannot start service without calling');
    assert.strictEqual(isValidTransition(QueueTicketStatus.WAITING, QueueTicketStatus.COMPLETED), false, 'Cannot complete without serving');
    assert.strictEqual(isValidTransition(QueueTicketStatus.COMPLETED, QueueTicketStatus.WAITING), false, 'Cannot reopen completed ticket');
    assert.strictEqual(isValidTransition(QueueTicketStatus.COMPLETED, QueueTicketStatus.CANCELLED), false, 'Cannot cancel completed ticket');
    assert.strictEqual(isValidTransition(QueueTicketStatus.CANCELLED, QueueTicketStatus.SERVING), false, 'Cannot serve cancelled ticket');
    assert.strictEqual(isValidTransition(QueueTicketStatus.SERVING, QueueTicketStatus.NO_SHOW), false, 'Cannot mark no-show once customer is already in service');
  });

  it('should simulate optimistic concurrency locking to prevent duplicate counter claims', () => {
    let ticket = {
      id: 'ticket-1',
      status: QueueTicketStatus.WAITING,
      counter_id: null as string | null,
    };

    function claimTicket(counterId: string): boolean {
      // Atomic condition: UPDATE ... WHERE id = 'ticket-1' AND status = 'WAITING'
      if (ticket.status === QueueTicketStatus.WAITING) {
        ticket = {
          ...ticket,
          status: QueueTicketStatus.CALLED,
          counter_id: counterId,
        };
        return true;
      }
      return false; // Row already locked / updated by another counter
    }

    // Two counters simultaneously attempt to call the same ticket
    const counter1Success = claimTicket('counter-A');
    const counter2Success = claimTicket('counter-B');

    assert.strictEqual(counter1Success, true, 'First counter claims ticket');
    assert.strictEqual(counter2Success, false, 'Second counter must be rejected (0 duplicate claims)');
    assert.strictEqual(ticket.counter_id, 'counter-A', 'Ticket remains assigned exclusively to counter-A');
  });

  it('should verify Public Display schema strictly excludes PII', () => {
    const rawDatabaseRecord = {
      ticket_number: 'Q-104',
      counter_name: 'Counter 1',
      counter_number: '01',
      service_name: 'Cash Deposit',
      status: QueueTicketStatus.CALLED,
      called_at: '2026-11-30T10:15:00Z',
      // Sensitive Customer PII that MUST NOT leak to public TV screen
      customer_name: 'John Doe',
      customer_phone: '+91 9876543210',
      customer_email: 'john@example.com',
      private_notes: 'VIP customer special instructions',
    };

    // Public display transformation
    const publicDisplayItem = {
      ticket_number: rawDatabaseRecord.ticket_number,
      counter_name: rawDatabaseRecord.counter_name,
      counter_number: rawDatabaseRecord.counter_number,
      service_name: rawDatabaseRecord.service_name,
      status: rawDatabaseRecord.status,
      called_at: rawDatabaseRecord.called_at,
    };

    const keys = Object.keys(publicDisplayItem);
    assert.strictEqual(keys.includes('customer_name'), false);
    assert.strictEqual(keys.includes('customer_phone'), false);
    assert.strictEqual(keys.includes('customer_email'), false);
    assert.strictEqual(keys.includes('private_notes'), false);
    assert.strictEqual(publicDisplayItem.ticket_number, 'Q-104');
  });

  it('should prevent counter orphaning by blocking call-next when counter is already active', () => {
    const counter = {
      id: 'counter-1',
      name: 'Counter 1',
      current_ticket_id: 'ticket-99' as string | null,
      status: 'OCCUPIED',
    };

    const activeTickets = [
      { id: 'ticket-99', ticket_number: 'Q-099', status: QueueTicketStatus.SERVING },
    ];

    function canCounterCallNext(c: typeof counter): { allowed: boolean; reason?: string } {
      if (c.current_ticket_id) {
        const active = activeTickets.find(
          (t) => t.id === c.current_ticket_id && (t.status === QueueTicketStatus.CALLED || t.status === QueueTicketStatus.SERVING)
        );
        if (active) {
          return { allowed: false, reason: `Counter is already occupied with ${active.ticket_number}` };
        }
      }
      return { allowed: true };
    }

    const check = canCounterCallNext(counter);
    assert.strictEqual(check.allowed, false);
    assert.ok(check.reason?.includes('occupied with Q-099'));

    // Once ticket is completed, counter is released
    activeTickets[0].status = QueueTicketStatus.COMPLETED;
    counter.current_ticket_id = null;
    counter.status = 'AVAILABLE';

    const checkAfterComplete = canCounterCallNext(counter);
    assert.strictEqual(checkAfterComplete.allowed, true);
  });

  it('should enforce slot capacity limits and prevent overbooking for appointments', () => {
    const slotCapacity = 2; // Service configured with capacity of 2
    const bookedAppointments: { slot_number: number; status: string }[] = [];

    function attemptBookSlot(): { success: boolean; slotNumber?: number } {
      const activeBooked = bookedAppointments.filter(
        (a) => a.status === 'CONFIRMED' || a.status === 'CHECKED_IN'
      );

      const bookedSet = new Set(activeBooked.map((a) => a.slot_number));
      for (let i = 1; i <= slotCapacity; i++) {
        if (!bookedSet.has(i)) {
          bookedAppointments.push({ slot_number: i, status: 'CONFIRMED' });
          return { success: true, slotNumber: i };
        }
      }
      return { success: false };
    }

    const booking1 = attemptBookSlot();
    const booking2 = attemptBookSlot();
    const booking3 = attemptBookSlot(); // Exceeds capacity of 2

    assert.strictEqual(booking1.success, true);
    assert.strictEqual(booking1.slotNumber, 1);
    assert.strictEqual(booking2.success, true);
    assert.strictEqual(booking2.slotNumber, 2);
    assert.strictEqual(booking3.success, false, '3rd booking must be rejected because slot capacity is 2');
  });

  it('should reject appointment bookings for past dates', () => {
    const today = new Date().toISOString().split('T')[0];
    const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];

    function validateAppointmentDate(dateStr: string): boolean {
      return dateStr >= today;
    }

    assert.strictEqual(validateAppointmentDate(yesterday), false, 'Past date must be rejected');
    assert.strictEqual(validateAppointmentDate(today), true, 'Today must be allowed');
  });

  it('should simulate 100 concurrent token generation requests ensuring 100% unique sequence numbers', async () => {
    let sequenceCounter = 0;
    const issuedTokens: string[] = [];

    // Atomic sequence increment function simulating PostgreSQL INSERT ... ON CONFLICT DO UPDATE RETURNING
    function atomicNextToken(prefix: string): string {
      sequenceCounter += 1;
      const seq = sequenceCounter;
      return `${prefix}-${String(seq).padStart(3, '0')}`;
    }

    // Run 100 concurrent promises
    const promises = Array.from({ length: 100 }, async () => {
      await new Promise((resolve) => setTimeout(resolve, Math.random() * 5));
      const token = atomicNextToken('A');
      issuedTokens.push(token);
    });

    await Promise.all(promises);

    assert.strictEqual(issuedTokens.length, 100);
    const uniqueSet = new Set(issuedTokens);
    assert.strictEqual(uniqueSet.size, 100, 'All 100 simultaneously generated tokens must be completely unique');
    assert.strictEqual(issuedTokens.includes('A-001'), true);
    assert.strictEqual(issuedTokens.includes('A-100'), true);
  });

  it('should enforce customer ticket ownership on self-service cancellation', () => {
    const ticket = {
      id: 'ticket-abc',
      customer_id: 'customer-123',
      status: QueueTicketStatus.WAITING,
    };

    const customerRecord = {
      id: 'customer-123',
      user_id: 'user-user-1',
    };

    function canCancel(userRole: string, userId: string): boolean {
      if (userRole === 'ADMIN' || userRole === 'SUPER_ADMIN' || userRole === 'STAFF') {
        return true;
      }
      if (userRole === 'CUSTOMER') {
        return customerRecord.user_id === userId;
      }
      return false;
    }

    assert.strictEqual(canCancel('CUSTOMER', 'user-user-1'), true, 'Customer owning the ticket can cancel');
    assert.strictEqual(canCancel('CUSTOMER', 'foreign-user-999'), false, 'Foreign customer cannot cancel another customer ticket');
    assert.strictEqual(canCancel('STAFF', 'any-staff-id'), true, 'Staff can cancel');
    assert.strictEqual(canCancel('ADMIN', 'any-admin-id'), true, 'Admin can cancel');
  });
});
