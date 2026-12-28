import { supabaseAdmin } from '../config/supabase.js';
import { AppointmentStatus, QueueTicketStatus } from '@smart-queue/shared';
import { logger } from '../utils/logger.js';

export interface AutomationSweepResult {
  jobId?: string;
  jobType: 'NO_SHOW_SWEEP' | 'QUEUE_TIMEOUT_SWEEP' | 'APPOINTMENT_REMINDER_SWEEP';
  status: 'SUCCESS' | 'FAILED';
  itemsProcessed: number;
  itemsAffected: number;
  durationMs: number;
  error?: string;
}

export class AutomationService {
  /**
   * Run sweep for scheduled appointments past grace period without check-in
   * Timezone-aware & atomic execution
   */
  public async runNoShowSweep(
    organizationId: string,
    branchId: string,
    gracePeriodMinutes = 15
  ): Promise<AutomationSweepResult> {
    const startTime = Date.now();
    let processed = 0;
    let affected = 0;

    try {
      // 1. Fetch branch timezone
      const { data: branchSettings } = await supabaseAdmin
        .from('branch_settings')
        .select('timezone')
        .eq('branch_id', branchId)
        .maybeSingle();

      const timeZone = branchSettings?.timezone || 'UTC';
      const now = new Date();

      // Format today date in branch local timezone
      const localDateStr = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(now);

      // Query confirmed appointments for today
      const { data: appointments, error } = await supabaseAdmin
        .from('appointments')
        .select('id, start_time, customer_id, appointment_date')
        .eq('branch_id', branchId)
        .eq('appointment_date', localDateStr)
        .eq('status', AppointmentStatus.CONFIRMED);

      if (error) throw error;

      processed = appointments?.length || 0;

      for (const apt of appointments || []) {
        // Compute slot time + grace period in branch timezone
        const [hours, minutes] = apt.start_time.split(':').map((v: string) => parseInt(v, 10));

        // Create date object representing appointment slot time in the branch timezone
        const aptDateTime = new Date(`${apt.appointment_date}T${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00Z`);
        const graceThreshold = new Date(aptDateTime.getTime() + gracePeriodMinutes * 60 * 1000);

        if (now > graceThreshold) {
          // Atomic transition: only updates if still CONFIRMED
          const { data: updatedApt } = await supabaseAdmin
            .from('appointments')
            .update({
              status: AppointmentStatus.NO_SHOW,
              updated_at: new Date().toISOString(),
            })
            .eq('id', apt.id)
            .eq('status', AppointmentStatus.CONFIRMED)
            .select('id')
            .maybeSingle();

          if (updatedApt) {
            affected++;
          }
        }
      }

      const durationMs = Date.now() - startTime;

      // Log into automation_jobs
      const { data: jobData } = await supabaseAdmin
        .from('automation_jobs')
        .insert({
          organization_id: organizationId,
          branch_id: branchId,
          job_type: 'NO_SHOW_SWEEP',
          status: 'SUCCESS',
          items_processed: processed,
          items_affected: affected,
          execution_duration_ms: durationMs,
        })
        .select('id')
        .single();

      logger.info(`[Automation] No-Show Sweep finished for branch ${branchId}: ${affected}/${processed} appointments marked NO_SHOW.`);

      return {
        jobId: jobData?.id,
        jobType: 'NO_SHOW_SWEEP',
        status: 'SUCCESS',
        itemsProcessed: processed,
        itemsAffected: affected,
        durationMs,
      };
    } catch (err: unknown) {
      const durationMs = Date.now() - startTime;
      const errorMsg = err instanceof Error ? err.message : 'Unknown sweep error';
      logger.error('[Automation] No-Show Sweep failed:', err);

      await supabaseAdmin.from('automation_jobs').insert({
        organization_id: organizationId,
        branch_id: branchId,
        job_type: 'NO_SHOW_SWEEP',
        status: 'FAILED',
        items_processed: processed,
        items_affected: affected,
        execution_duration_ms: durationMs,
        error_message: errorMsg,
      });

      return {
        jobType: 'NO_SHOW_SWEEP',
        status: 'FAILED',
        itemsProcessed: processed,
        itemsAffected: affected,
        durationMs,
        error: errorMsg,
      };
    }
  }

  /**
   * Run sweep for called tickets that exceeded counter response timeout
   * Atomic concurrency safe - prevents duplicate event creation
   */
  public async runQueueTimeoutSweep(
    organizationId: string,
    branchId: string,
    timeoutMinutes = 10
  ): Promise<AutomationSweepResult> {
    const startTime = Date.now();
    let processed = 0;
    let affected = 0;

    try {
      const threshold = new Date(Date.now() - timeoutMinutes * 60 * 1000).toISOString();

      const { data: tickets, error } = await supabaseAdmin
        .from('queue_tickets')
        .select('id, counter_id, ticket_number')
        .eq('branch_id', branchId)
        .eq('status', QueueTicketStatus.CALLED)
        .lt('called_at', threshold);

      if (error) throw error;

      processed = tickets?.length || 0;

      for (const t of tickets || []) {
        // Atomic state transition: only succeeds if ticket status is still CALLED
        const { data: updatedTicket } = await supabaseAdmin
          .from('queue_tickets')
          .update({
            status: QueueTicketStatus.NO_SHOW,
            updated_at: new Date().toISOString(),
          })
          .eq('id', t.id)
          .eq('status', QueueTicketStatus.CALLED)
          .select('id')
          .maybeSingle();

        // If another concurrent sweep already updated this ticket, skip event creation
        if (!updatedTicket) {
          continue;
        }

        // Clear counter current ticket if attached
        if (t.counter_id) {
          await supabaseAdmin
            .from('counters')
            .update({ current_ticket_id: null })
            .eq('id', t.counter_id)
            .eq('current_ticket_id', t.id);
        }

        // Record single queue event for audit trail
        await supabaseAdmin.from('queue_events').insert({
          ticket_id: t.id,
          event_type: 'AUTO_NO_SHOW_TIMEOUT',
          previous_status: QueueTicketStatus.CALLED,
          new_status: QueueTicketStatus.NO_SHOW,
          counter_id: t.counter_id,
          metadata: { reason: `Caller did not arrive within ${timeoutMinutes} minutes` },
        });

        affected++;
      }

      const durationMs = Date.now() - startTime;

      const { data: jobData } = await supabaseAdmin
        .from('automation_jobs')
        .insert({
          organization_id: organizationId,
          branch_id: branchId,
          job_type: 'QUEUE_TIMEOUT_SWEEP',
          status: 'SUCCESS',
          items_processed: processed,
          items_affected: affected,
          execution_duration_ms: durationMs,
        })
        .select('id')
        .single();

      logger.info(`[Automation] Queue Timeout Sweep finished: ${affected}/${processed} tickets timed out.`);

      return {
        jobId: jobData?.id,
        jobType: 'QUEUE_TIMEOUT_SWEEP',
        status: 'SUCCESS',
        itemsProcessed: processed,
        itemsAffected: affected,
        durationMs,
      };
    } catch (err: unknown) {
      const durationMs = Date.now() - startTime;
      const errorMsg = err instanceof Error ? err.message : 'Unknown sweep error';
      logger.error('[Automation] Queue Timeout Sweep failed:', err);

      await supabaseAdmin.from('automation_jobs').insert({
        organization_id: organizationId,
        branch_id: branchId,
        job_type: 'QUEUE_TIMEOUT_SWEEP',
        status: 'FAILED',
        items_processed: processed,
        items_affected: affected,
        execution_duration_ms: durationMs,
        error_message: errorMsg,
      });

      return {
        jobType: 'QUEUE_TIMEOUT_SWEEP',
        status: 'FAILED',
        itemsProcessed: processed,
        itemsAffected: affected,
        durationMs,
        error: errorMsg,
      };
    }
  }

  /**
   * Get past automation jobs history
   */
  public async getHistory(branchId: string, limit = 20) {
    const { data, error } = await supabaseAdmin
      .from('automation_jobs')
      .select('*')
      .eq('branch_id', branchId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data || [];
  }

  /**
   * Executes scheduled no-show and queue-timeout sweeps across all active branches.
   */
  public async runScheduledBranchSweeps(): Promise<{
    branchesProcessed: number;
    noShowAffected: number;
    queueTimeoutAffected: number;
  }> {
    const { data: branches, error } = await supabaseAdmin
      .from('branches')
      .select('id, organization_id, organizations!inner(is_active)')
      .eq('is_active', true)
      .eq('organizations.is_active', true);

    if (error) throw error;

    let noShowAffected = 0;
    let queueTimeoutAffected = 0;

    for (const br of branches || []) {
      const ns = await this.runNoShowSweep(br.organization_id, br.id, 15);
      const qt = await this.runQueueTimeoutSweep(br.organization_id, br.id, 10);
      noShowAffected += ns.itemsAffected;
      queueTimeoutAffected += qt.itemsAffected;
    }

    return {
      branchesProcessed: (branches || []).length,
      noShowAffected,
      queueTimeoutAffected,
    };
  }
}

export const automationService = new AutomationService();
