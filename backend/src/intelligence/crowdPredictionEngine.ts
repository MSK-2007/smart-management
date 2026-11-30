import { getSupabaseAdmin } from '../config/supabase.js';
import { CrowdLevel, CrowdPrediction, QueueTicketStatus } from '@smart-queue/shared';
import { queueForecastEngine } from './queueForecastEngine.js';

export class CrowdPredictionEngine {
  /**
   * Generates queue-demand-based crowd estimation for a branch.
   */
  async estimateBranchCrowd(branchId: string, orgId?: string): Promise<CrowdPrediction> {
    const supabase = getSupabaseAdmin();

    // 1. Fetch branch settings for capacity
    const { data: branchSettings } = await supabase
      .from('branch_settings')
      .select('max_capacity')
      .eq('branch_id', branchId)
      .maybeSingle();

    const maxCapacity = branchSettings?.max_capacity || 200;

    // 2. Query active waiting and serving customers right now
    const { count: waitingCount } = await supabase
      .from('queue_tickets')
      .select('id', { count: 'exact', head: true })
      .eq('branch_id', branchId)
      .eq('status', QueueTicketStatus.WAITING);

    const { count: servingCount } = await supabase
      .from('queue_tickets')
      .select('id', { count: 'exact', head: true })
      .eq('branch_id', branchId)
      .eq('status', QueueTicketStatus.SERVING);

    const activeCount = (waitingCount || 0) + (servingCount || 0);
    const currentUtilization = parseFloat(((activeCount / maxCapacity) * 100).toFixed(1));
    const currentLevel = this.classifyCrowdLevel(currentUtilization);

    // 3. Query arrival forecasts for future crowd estimation
    const forecasts = await queueForecastEngine.forecastBranchDemand(branchId, orgId);
    const forecast30m = forecasts.find((f) => f.window === '30M')?.predictedArrivals || 5;
    const forecast1h = forecasts.find((f) => f.window === '1H')?.predictedArrivals || 12;
    const forecast2h = forecasts.find((f) => f.window === '2H')?.predictedArrivals || 25;

    // Projected active loads (accounting for completions)
    // Assume average completion rate is ~15 tickets/hr per 2 active counters
    const proj30mCount = Math.max(0, activeCount + forecast30m - 6);
    const proj1hCount = Math.max(0, activeCount + forecast1h - 15);
    const proj2hCount = Math.max(0, activeCount + forecast2h - 30);

    const level30m = this.classifyCrowdLevel((proj30mCount / maxCapacity) * 100);
    const level1h = this.classifyCrowdLevel((proj1hCount / maxCapacity) * 100);
    const level2h = this.classifyCrowdLevel((proj2hCount / maxCapacity) * 100);

    // Peak calculation
    const now = new Date();
    const peakTime = new Date(now.getTime() + 90 * 60000).toISOString(); // ~1.5 hours ahead

    const prediction: CrowdPrediction = {
      id: '',
      organization_id: orgId || '',
      branch_id: branchId,
      current_level: currentLevel,
      predicted_level_30m: level30m,
      predicted_level_1h: level1h,
      predicted_level_2h: level2h,
      peak_time: peakTime,
      active_waiting_count: waitingCount || 0,
      estimated_capacity: maxCapacity,
      utilization_rate: currentUtilization,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    // 4. Persist if orgId available
    if (orgId) {
      supabase
        .from('crowd_predictions')
        .insert({
          organization_id: orgId,
          branch_id: branchId,
          current_level: currentLevel,
          predicted_level_30m: level30m,
          predicted_level_1h: level1h,
          predicted_level_2h: level2h,
          peak_time: peakTime,
          active_waiting_count: waitingCount || 0,
          estimated_capacity: maxCapacity,
          utilization_rate: currentUtilization,
        })
        .then(() => {});
    }

    return prediction;
  }

  private classifyCrowdLevel(utilizationPercent: number): CrowdLevel {
    if (utilizationPercent < 25) return 'LOW';
    if (utilizationPercent < 60) return 'MODERATE';
    if (utilizationPercent < 85) return 'HIGH';
    return 'VERY_HIGH';
  }
}

export const crowdPredictionEngine = new CrowdPredictionEngine();
