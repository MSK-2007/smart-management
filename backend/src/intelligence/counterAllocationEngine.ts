import { getSupabaseAdmin } from '../config/supabase.js';
import {
  CounterAllocationRecommendation,
  CounterStatus,
  QueueTicketStatus,
  AuthenticatedUser,
} from '@smart-queue/shared';
import { recordAuditLog } from '../services/auditService.js';
import { AppError } from '../middleware/errorHandler.js';

export class CounterAllocationEngine {
  /**
   * Generates intelligent counter recommendations based on real queue load,
   * active counters, available offline counters, and department workloads.
   */
  async generateRecommendations(branchId: string, orgId?: string): Promise<CounterAllocationRecommendation[]> {
    const supabase = getSupabaseAdmin();

    // 1. Fetch counters at the branch
    const { data: counters } = await supabase
      .from('counters')
      .select('*, departments(id, name)')
      .eq('branch_id', branchId);

    if (!counters || counters.length === 0) return [];

    const activeCounters = counters.filter(
      (c) => c.status === CounterStatus.AVAILABLE || c.status === CounterStatus.OCCUPIED
    );
    const offlineCounters = counters.filter(
      (c) => c.status === CounterStatus.OFFLINE || c.status === CounterStatus.BREAK
    );

    // 2. Query waiting tickets grouped by department
    const { data: waitingTickets } = await supabase
      .from('queue_tickets')
      .select('id, department_id, service_id, estimated_wait_minutes')
      .eq('branch_id', branchId)
      .eq('status', QueueTicketStatus.WAITING);

    const totalWaiting = (waitingTickets || []).length;
    const recommendations: CounterAllocationRecommendation[] = [];

    // Condition A: High Queue Pressure (Waiting per active counter > 5 or total waiting > 10)
    const ratio = activeCounters.length > 0 ? totalWaiting / activeCounters.length : totalWaiting;

    if (ratio >= 4 && offlineCounters.length > 0) {
      const candidateCounter = offlineCounters[0];
      const waitReduction = Math.round((totalWaiting * 12) / (activeCounters.length + 1) * 0.35);

      const rec: CounterAllocationRecommendation = {
        id: '',
        organization_id: orgId || candidateCounter.organization_id,
        branch_id: branchId,
        counter_id: candidateCounter.id,
        department_id: candidateCounter.department_id,
        recommended_action: 'OPEN_COUNTER',
        reason: `High customer volume (${totalWaiting} waiting). Opening ${candidateCounter.name} will balance workload.`,
        expected_impact: {
          wait_reduction_minutes: Math.max(5, waitReduction),
          throughput_gain_percent: Math.round((1 / (activeCounters.length || 1)) * 100),
        },
        status: 'PENDING',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      recommendations.push(rec);
    }

    // Condition B: Department Specific Bottle-Neck Detection
    const deptWaitingCounts: Record<string, number> = {};
    for (const t of waitingTickets || []) {
      if (t.department_id) {
        deptWaitingCounts[t.department_id] = (deptWaitingCounts[t.department_id] || 0) + 1;
      }
    }

    for (const [deptId, count] of Object.entries(deptWaitingCounts)) {
      if (count >= 6) {
        const countersForDept = activeCounters.filter((c) => c.department_id === deptId);
        if (countersForDept.length <= 1) {
          const availableOffline = offlineCounters.find((c) => c.department_id === deptId || !c.department_id);
          if (availableOffline && !recommendations.some((r) => r.counter_id === availableOffline.id)) {
            recommendations.push({
              id: '',
              organization_id: orgId || availableOffline.organization_id,
              branch_id: branchId,
              counter_id: availableOffline.id,
              department_id: deptId,
              recommended_action: 'REASSIGN_STAFF',
              reason: `Department workload bottleneck (${count} waiting customers vs ${countersForDept.length} active desk).`,
              expected_impact: {
                wait_reduction_minutes: 8,
                throughput_gain_percent: 45,
              },
              status: 'PENDING',
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            });
          }
        }
      }
    }

    // Persist recommendations if orgId provided
    if (orgId && recommendations.length > 0) {
      for (const rec of recommendations) {
        // Avoid duplicate pending recommendations for the same counter
        const { data: existing } = await supabase
          .from('counter_allocation_recommendations')
          .select('id')
          .eq('branch_id', branchId)
          .eq('counter_id', rec.counter_id)
          .eq('status', 'PENDING')
          .maybeSingle();

        if (!existing) {
          await supabase.from('counter_allocation_recommendations').insert({
            organization_id: orgId,
            branch_id: branchId,
            counter_id: rec.counter_id,
            department_id: rec.department_id,
            recommended_action: rec.recommended_action,
            reason: rec.reason,
            expected_impact: rec.expected_impact,
            status: 'PENDING',
          });
        }
      }
    }

    return recommendations;
  }

  /**
   * Approves and executes a recommendation with administrator authorization.
   */
  async approveRecommendation(
    recommendationId: string,
    actor: AuthenticatedUser
  ): Promise<CounterAllocationRecommendation> {
    const supabase = getSupabaseAdmin();

    const { data: rec, error } = await supabase
      .from('counter_allocation_recommendations')
      .select('*, counters(*)')
      .eq('id', recommendationId)
      .single();

    if (error || !rec) throw new AppError('Recommendation not found', 404);

    if (rec.status !== 'PENDING') {
      throw new AppError(`Cannot approve recommendation in status '${rec.status}'`, 400);
    }

    // Stale check 1: Expiration threshold (recommendations older than 2 hours are stale)
    const recAgeMinutes = (Date.now() - new Date(rec.created_at).getTime()) / 60000;
    if (recAgeMinutes > 120) {
      await supabase
        .from('counter_allocation_recommendations')
        .update({ status: 'DISMISSED' })
        .eq('id', recommendationId);
      throw new AppError('Recommendation is stale (created over 2 hours ago). Operational conditions have changed.', 409);
    }

    // Stale check 2: Verify target counter current state
    if (rec.counter_id) {
      const { data: currentCounter } = await supabase
        .from('counters')
        .select('id, status, name')
        .eq('id', rec.counter_id)
        .single();

      if (!currentCounter) {
        throw new AppError('Target counter no longer exists', 404);
      }

      if (rec.recommended_action === 'OPEN_COUNTER' && currentCounter.status === CounterStatus.AVAILABLE) {
        await supabase
          .from('counter_allocation_recommendations')
          .update({ status: 'DISMISSED' })
          .eq('id', recommendationId);
        throw new AppError(`Counter '${currentCounter.name}' is already open and available.`, 409);
      }

      if (rec.recommended_action === 'CLOSE_COUNTER' && currentCounter.status === CounterStatus.OFFLINE) {
        await supabase
          .from('counter_allocation_recommendations')
          .update({ status: 'DISMISSED' })
          .eq('id', recommendationId);
        throw new AppError(`Counter '${currentCounter.name}' is already offline.`, 409);
      }
    }

    // Stale check 3: Revalidate current queue pressure
    const { count: currentWaiting } = await supabase
      .from('queue_tickets')
      .select('id', { count: 'exact', head: true })
      .eq('branch_id', rec.branch_id)
      .eq('status', QueueTicketStatus.WAITING);

    if (rec.recommended_action === 'OPEN_COUNTER' && (currentWaiting || 0) === 0) {
      await supabase
        .from('counter_allocation_recommendations')
        .update({ status: 'DISMISSED' })
        .eq('id', recommendationId);
      throw new AppError('Queue backlog has already cleared (0 waiting). Opening additional counter is no longer required.', 409);
    }

    // Execute recommended operation safely
    if (rec.recommended_action === 'OPEN_COUNTER' && rec.counter_id) {
      await supabase
        .from('counters')
        .update({
          status: CounterStatus.AVAILABLE,
          updated_at: new Date().toISOString(),
        })
        .eq('id', rec.counter_id);
    } else if (rec.recommended_action === 'CLOSE_COUNTER' && rec.counter_id) {
      await supabase
        .from('counters')
        .update({
          status: CounterStatus.OFFLINE,
          current_ticket_id: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', rec.counter_id);
    }

    // Update recommendation status
    const { data: updated, error: updateError } = await supabase
      .from('counter_allocation_recommendations')
      .update({
        status: 'APPROVED',
        approved_by: actor.id,
        approved_at: new Date().toISOString(),
      })
      .eq('id', recommendationId)
      .select()
      .single();

    if (updateError || !updated) throw new AppError('Failed to update recommendation', 500);

    await recordAuditLog({
      organizationId: rec.organization_id,
      userId: actor.id,
      action: 'COUNTER_RECOMMENDATION_APPROVED',
      entityType: 'COUNTER_RECOMMENDATION',
      entityId: recommendationId,
      newValues: { action: rec.recommended_action, counter_id: rec.counter_id },
    });

    return updated as CounterAllocationRecommendation;
  }

  /**
   * Dismisses a recommendation
   */
  async dismissRecommendation(
    recommendationId: string,
    actor: AuthenticatedUser
  ): Promise<CounterAllocationRecommendation> {
    const supabase = getSupabaseAdmin();

    const { data: updated, error } = await supabase
      .from('counter_allocation_recommendations')
      .update({
        status: 'DISMISSED',
      })
      .eq('id', recommendationId)
      .select()
      .single();

    if (error || !updated) throw new AppError('Recommendation not found', 404);

    await recordAuditLog({
      organizationId: updated.organization_id,
      userId: actor.id,
      action: 'COUNTER_RECOMMENDATION_DISMISSED',
      entityType: 'COUNTER_RECOMMENDATION',
      entityId: recommendationId,
    });

    return updated as CounterAllocationRecommendation;
  }
}

export const counterAllocationEngine = new CounterAllocationEngine();
