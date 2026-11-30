import { getSupabaseAdmin } from '../config/supabase.js';
import { PriorityLevel, PriorityWeight, QueueTicketStatus } from '@smart-queue/shared';

export interface PredictionResult {
  predictedWaitMinutes: number;
  confidenceScore: number;
  modelVersion: string;
  isBaseline: boolean;
  factors: {
    queueLength: number;
    activeCounters: number;
    avgServiceTimeMinutes: number;
    priorityBoost: number;
    historicalSamplesCount: number;
  };
}

export class WaitingTimePredictor {
  private readonly modelVersion = 'v1.0-statistical';

  /**
   * Calculates intelligent estimated waiting time based on actual queue state,
   * active counter capacity, customer priority, and historical completion duration.
   */
  async predictTicketWaitTime(
    branchId: string,
    serviceId: string,
    priorityLevel: PriorityLevel = PriorityLevel.REGULAR,
    ticketId?: string
  ): Promise<PredictionResult> {
    const supabase = getSupabaseAdmin();

    // 1. Fetch service details for baseline duration
    const { data: service } = await supabase
      .from('services')
      .select('id, name, estimated_duration_minutes, organization_id')
      .eq('id', serviceId)
      .single();

    const baselineDuration = service?.estimated_duration_minutes || 15;
    const orgId = service?.organization_id;

    // 2. Query active counters serving this service at the branch
    const { data: counterServices } = await supabase
      .from('counter_services')
      .select('counter_id, counters(id, branch_id, status)')
      .eq('service_id', serviceId);

    const activeCounters = (counterServices || []).filter(
      (cs: any) =>
        cs.counters &&
        cs.counters.branch_id === branchId &&
        (cs.counters.status === 'AVAILABLE' || cs.counters.status === 'OCCUPIED')
    );

    const activeCounterCount = activeCounters.length;
    // Effective divisor for throughput calculations (clamped to 1 to prevent division by zero)
    const effectiveCounterDivisor = Math.max(1, activeCounterCount);

    // 3. Query waiting queue position:
    // If ticketId is provided, count preceding waiting tickets ahead of this ticket
    let queuePosition = 0;

    if (ticketId) {
      const { data: currentTicket } = await supabase
        .from('queue_tickets')
        .select('issued_at, priority_score')
        .eq('id', ticketId)
        .single();

      if (currentTicket) {
        const { count: aheadCount } = await supabase
          .from('queue_tickets')
          .select('id', { count: 'exact', head: true })
          .eq('branch_id', branchId)
          .eq('service_id', serviceId)
          .eq('status', QueueTicketStatus.WAITING)
          .lt('issued_at', currentTicket.issued_at);

        queuePosition = aheadCount || 0;
      }
    } else {
      // General inquiry: count all currently waiting tickets
      const { count: totalWaiting } = await supabase
        .from('queue_tickets')
        .select('id', { count: 'exact', head: true })
        .eq('branch_id', branchId)
        .eq('service_id', serviceId)
        .eq('status', QueueTicketStatus.WAITING);

      queuePosition = totalWaiting || 0;
    }

    // 4. Calculate actual historical average service duration (last 30 days)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString();
    const { data: historicalTickets } = await supabase
      .from('queue_tickets')
      .select('service_started_at, service_completed_at')
      .eq('branch_id', branchId)
      .eq('service_id', serviceId)
      .eq('status', QueueTicketStatus.COMPLETED)
      .gte('service_completed_at', thirtyDaysAgo)
      .not('service_started_at', 'is', null)
      .not('service_completed_at', 'is', null)
      .limit(50);

    let avgServiceDuration = baselineDuration;
    let historicalSamples = 0;
    let confidenceScore = 0.5; // Baseline confidence
    let isBaseline = true;

    if (historicalTickets && historicalTickets.length >= 5) {
      let totalDurationMinutes = 0;
      let validSamples = 0;

      for (const t of historicalTickets) {
        const start = new Date(t.service_started_at!).getTime();
        const end = new Date(t.service_completed_at!).getTime();
        const durationMinutes = (end - start) / 60000;
        // Trim outliers (ignore 0 or > 180 min anomalies)
        if (durationMinutes >= 1 && durationMinutes <= 180) {
          totalDurationMinutes += durationMinutes;
          validSamples += 1;
        }
      }

      if (validSamples >= 5) {
        avgServiceDuration = Math.round(totalDurationMinutes / validSamples);
        historicalSamples = validSamples;
        isBaseline = false;
        // Confidence scales dynamically with verified sample volume
        confidenceScore = Math.min(0.92, 0.6 + (validSamples / 50) * 0.32);
      }
    }

    // 5. Priority reduction calculation
    const priorityWeight = PriorityWeight[priorityLevel] || 10;
    let priorityBoost = 0;
    if (priorityWeight >= 80) {
      // Critical / Emergency
      priorityBoost = Math.floor(avgServiceDuration * 0.7);
    } else if (priorityWeight >= 40) {
      // Senior / Disability / Appointment
      priorityBoost = Math.floor(avgServiceDuration * 0.3);
    }

    // 6. Predict waiting time
    // If no counters are active, wait is extended (counters closed scenario)
    let predictedWait = 1;
    if (activeCounterCount === 0) {
      // All counters closed: estimate reflects initial wait until counter opens + backlog
      predictedWait = Math.max(15, Math.round(queuePosition * avgServiceDuration));
    } else if (queuePosition === 0) {
      // Empty queue: customer is served immediately (1 minute turn-in)
      predictedWait = 1;
    } else {
      const rawWait = (queuePosition * avgServiceDuration) / effectiveCounterDivisor - priorityBoost;
      predictedWait = Math.max(1, Math.round(rawWait));
    }

    const result: PredictionResult = {
      predictedWaitMinutes: predictedWait,
      confidenceScore: parseFloat(confidenceScore.toFixed(2)),
      modelVersion: this.modelVersion,
      isBaseline,
      factors: {
        queueLength: queuePosition,
        activeCounters: activeCounterCount,
        avgServiceTimeMinutes: avgServiceDuration,
        priorityBoost,
        historicalSamplesCount: historicalSamples,
      },
    };

    // 7. Persist prediction asynchronously if ticketId and orgId are provided
    if (orgId && ticketId) {
      supabase
        .from('waiting_time_predictions')
        .insert({
          organization_id: orgId,
          branch_id: branchId,
          service_id: serviceId,
          ticket_id: ticketId,
          predicted_wait_minutes: predictedWait,
          confidence_score: result.confidenceScore,
          model_version: this.modelVersion,
          factors: result.factors,
        })
        .then(() => {});
    }

    return result;
  }
}

export const waitingTimePredictor = new WaitingTimePredictor();
