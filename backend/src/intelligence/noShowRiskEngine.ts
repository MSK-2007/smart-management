import { getSupabaseAdmin } from '../config/supabase.js';
import { NoShowRiskPrediction, RiskLevel } from '@smart-queue/shared';

export interface NoShowRiskResult {
  riskScore: number;
  riskLevel: RiskLevel;
  confidence: 'LOW' | 'MEDIUM' | 'HIGH';
  contributingFactors: {
    pastNoShowCount: number;
    pastCompletedCount: number;
    leadDays: number;
    appointmentHour: number;
    baselineRate: number;
  };
  explanation: string;
}

export class NoShowRiskEngine {
  private readonly modelVersion = 'v1.0-risk-heuristic';

  /**
   * Assesses the no-show risk for a scheduled customer appointment.
   * STRICT GUARANTEE: Advisory intelligence only. Never cancels appointments.
   */
  async evaluateAppointmentRisk(appointmentId: string, orgId?: string): Promise<NoShowRiskResult> {
    const supabase = getSupabaseAdmin();

    // 1. Fetch appointment details
    const { data: appointment } = await supabase
      .from('appointments')
      .select('*, customers(*)')
      .eq('id', appointmentId)
      .single();

    if (!appointment) {
      return {
        riskScore: 0.15,
        riskLevel: 'LOW',
        confidence: 'LOW',
        contributingFactors: {
          pastNoShowCount: 0,
          pastCompletedCount: 0,
          leadDays: 1,
          appointmentHour: 10,
          baselineRate: 0.15,
        },
        explanation: 'Baseline risk estimation (insufficient appointment history).',
      };
    }

    const customerId = appointment.customer_id;
    const branchId = appointment.branch_id;

    // 2. Query customer historical behavior (appointments & queue tickets)
    let pastNoShows = 0;
    let pastCompleted = 0;

    if (customerId) {
      const { data: pastAppts } = await supabase
        .from('appointments')
        .select('status')
        .eq('customer_id', customerId);

      if (pastAppts) {
        pastNoShows = pastAppts.filter((a) => a.status === 'NO_SHOW').length;
        pastCompleted = pastAppts.filter((a) => a.status === 'COMPLETED' || a.status === 'CHECKED_IN').length;
      }
    }

    // 3. Compute appointment lead days
    const createdDate = new Date(appointment.created_at || Date.now());
    const apptDate = new Date(appointment.appointment_date);
    const leadDays = Math.max(0, Math.round((apptDate.getTime() - createdDate.getTime()) / 86400000));

    // 4. Time of day
    const [h] = (appointment.start_time || '10:00').split(':').map(Number);

    // 5. Calculate Risk Score
    let score = 0.15; // 15% baseline population rate
    const factors = [];

    // History signal
    if (pastNoShows > 0) {
      const penalty = Math.min(0.5, pastNoShows * 0.25);
      score += penalty;
      factors.push(`Customer has ${pastNoShows} previous recorded no-show(s).`);
    }

    if (pastCompleted > 0) {
      const loyaltyDiscount = Math.min(0.2, pastCompleted * 0.05);
      score -= loyaltyDiscount;
      factors.push(`Customer has completed ${pastCompleted} successful visit(s).`);
    }

    // Lead time signal
    if (leadDays >= 7) {
      score += 0.15;
      factors.push(`Long advance booking lead time (${leadDays} days).`);
    } else if (leadDays === 0) {
      score -= 0.05;
      factors.push('Same-day booking (high show-up probability).');
    }

    // Hour of day signal (early morning < 9am or late evening > 5pm has slightly higher variance)
    if (h < 9 || h >= 17) {
      score += 0.05;
      factors.push('Off-peak operational schedule hour.');
    }

    const normalizedScore = Math.max(0.05, Math.min(0.95, parseFloat(score.toFixed(2))));

    let riskLevel: RiskLevel = 'LOW';
    if (normalizedScore >= 0.6) {
      riskLevel = 'HIGH';
    } else if (normalizedScore >= 0.3) {
      riskLevel = 'MEDIUM';
    }

    let confidence: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
    if (pastNoShows + pastCompleted >= 5) {
      confidence = 'HIGH';
    } else if (pastNoShows + pastCompleted >= 2) {
      confidence = 'MEDIUM';
    }

    const explanation =
      factors.length > 0
        ? factors.join(' ')
        : 'Standard baseline risk assessment. No negative behavioral history detected.';

    const result: NoShowRiskResult = {
      riskScore: normalizedScore,
      riskLevel,
      confidence,
      contributingFactors: {
        pastNoShowCount: pastNoShows,
        pastCompletedCount: pastCompleted,
        leadDays,
        appointmentHour: h,
        baselineRate: 0.15,
      },
      explanation,
    };

    // 6. Persist prediction if orgId is available
    if (orgId && appointment.id) {
      supabase
        .from('no_show_risk_predictions')
        .insert({
          organization_id: orgId,
          branch_id: branchId,
          customer_id: customerId,
          appointment_id: appointment.id,
          risk_score: normalizedScore,
          risk_level: riskLevel,
          contributing_factors: result.contributingFactors,
          confidence,
          model_version: this.modelVersion,
        })
        .then(() => {});
    }

    return result;
  }
}

export const noShowRiskEngine = new NoShowRiskEngine();
