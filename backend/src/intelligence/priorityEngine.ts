import { PriorityLevel, PriorityWeight, QueueTicket } from '@smart-queue/shared';

export interface PriorityEvaluation {
  priorityLevel: PriorityLevel;
  baseScore: number;
  starvationBoost: number;
  finalScore: number;
  explanation: string;
}

export class PriorityEngine {
  /**
   * Evaluates and explains the priority score of a queue ticket.
   * Prevents starvation by dynamically applying a waiting duration boost
   * for customers who have experienced prolonged waiting times.
   */
  evaluateTicketPriority(ticket: Partial<QueueTicket>): PriorityEvaluation {
    const level = ticket.priority_level || PriorityLevel.REGULAR;
    const baseScore = PriorityWeight[level] || 10;
    let starvationBoost = 0;
    let explanation = `Base priority for ${level} customer (Score: ${baseScore}).`;

    // Anti-starvation check: if customer has waited > 45 minutes, grant escalation
    if (ticket.issued_at) {
      const waitMinutes = (Date.now() - new Date(ticket.issued_at).getTime()) / 60000;
      if (waitMinutes >= 45 && level === PriorityLevel.REGULAR) {
        starvationBoost = 20; // Escalates regular customer above long lines
        explanation += ` Prolonged wait time (${Math.round(waitMinutes)}m > 45m threshold) triggered +20 anti-starvation boost.`;
      } else if (waitMinutes >= 30 && (level === PriorityLevel.SENIOR_CITIZEN || level === PriorityLevel.DISABILITY)) {
        starvationBoost = 15;
        explanation += ` Vulnerable customer wait time (${Math.round(waitMinutes)}m) triggered +15 priority escalation.`;
      }
    }

    if (level === PriorityLevel.APPOINTMENT) {
      explanation += ' Guaranteed appointment schedule priority applied.';
    } else if (level === PriorityLevel.EMERGENCY) {
      explanation += ' Urgent expedite authorization applied.';
    }

    const finalScore = baseScore + starvationBoost;

    return {
      priorityLevel: level,
      baseScore,
      starvationBoost,
      finalScore,
      explanation,
    };
  }
}

export const priorityEngine = new PriorityEngine();
