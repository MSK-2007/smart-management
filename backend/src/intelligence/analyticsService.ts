import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  AuthenticatedUser,
  UserRole,
  QueueTicketStatus,
  AppointmentStatus,
} from '@smart-queue/shared';

export interface ServiceDurationStat {
  serviceId: string;
  serviceName: string;
  configuredDurationMinutes: number;
  completedSamples: number;
  actualAvgServiceMinutes: number | null;
  waitSamples: number;
  actualAvgWaitMinutes: number | null;
  estimateAvailability: 'HISTORICAL' | 'LIMITED_DATA' | 'INSUFFICIENT_DATA';
  explanation: string;
}

export interface BranchAnalyticsReport {
  branchId: string;
  branchName: string;
  timezone: string;
  windowDays: number;
  disclaimer: string;
  volume: {
    totalTickets: number;
    waiting: number;
    serving: number;
    completed: number;
    cancelled: number;
    noShow: number;
    daily: Array<{
      date: string;
      total: number;
      completed: number;
      cancelled: number;
      noShow: number;
    }>;
  };
  peakHours: {
    hasSufficientData: boolean;
    explanation: string;
    hourly: Array<{ hour: number; label: string; ticketCount: number }>;
    topPeakHours: Array<{ hour: number; label: string; ticketCount: number }>;
  };
  serviceStats: {
    overallAvgWaitMinutes: number | null;
    overallWaitSamples: number;
    overallAvgServiceMinutes: number | null;
    overallServiceSamples: number;
    explanation: string;
    services: ServiceDurationStat[];
  };
  noShowAnalysis: {
    hasSufficientData: boolean;
    explanation: string;
    ticketNoShowCount: number;
    ticketDecidedCount: number;
    ticketNoShowRatePct: number | null;
    appointmentTotal: number;
    appointmentNoShowCount: number;
    appointmentDecidedCount: number;
    appointmentNoShowRatePct: number | null;
  };
  generatedAt: string;
}

export interface BranchComparisonRow {
  branchId: string;
  branchName: string;
  branchCode: string;
  totalTickets: number;
  completedTickets: number;
  cancelledTickets: number;
  noShowTickets: number;
  noShowRatePct: number | null;
  avgWaitMinutes: number | null;
  avgServiceMinutes: number | null;
  appointmentCount: number;
}

export class AnalyticsService {
  private getLocalDateAndHour(isoTimestamp: string, timezone: string): { date: string; hour: number } {
    const dt = new Date(isoTimestamp);
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hour12: false,
    }).formatToParts(dt);

    const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
    return {
      date: `${get('year')}-${get('month')}-${get('day')}`,
      hour: parseInt(get('hour'), 10) % 24,
    };
  }

  private assertBranchAnalyticsScope(
    branch: { id: string; organization_id: string },
    actor: AuthenticatedUser
  ) {
    if (actor.role === UserRole.SUPER_ADMIN) return;
    if (actor.organization_id !== branch.organization_id) {
      throw new AppError('Forbidden: Analytics belong to another organization', 403);
    }
    if (
      (actor.role === UserRole.BRANCH_MANAGER || actor.role === UserRole.STAFF) &&
      actor.branch_id !== branch.id
    ) {
      throw new AppError('Forbidden: Analytics restricted to your assigned branch', 403);
    }
  }

  async getBranchAnalytics(
    branchId: string,
    actor: AuthenticatedUser,
    windowDays = 30
  ): Promise<BranchAnalyticsReport> {
    const supabase = getSupabaseAdmin();
    const safeDays = Math.min(90, Math.max(1, windowDays));

    const { data: branch, error: branchErr } = await supabase
      .from('branches')
      .select('id, name, code, organization_id, branch_settings(timezone)')
      .eq('id', branchId)
      .single();

    if (branchErr || !branch) {
      throw new AppError('Branch not found', 404);
    }
    this.assertBranchAnalyticsScope(branch, actor);

    const timezone =
      Array.isArray((branch as any).branch_settings) && (branch as any).branch_settings[0]?.timezone
        ? (branch as any).branch_settings[0].timezone
        : 'Asia/Kolkata';

    const since = new Date();
    since.setUTCDate(since.getUTCDate() - (safeDays - 1));
    since.setUTCHours(0, 0, 0, 0);
    const sinceIso = since.toISOString();
    const sinceDate = sinceIso.split('T')[0];

    const [{ data: services }, { data: tickets }, { data: appointments }] = await Promise.all([
      supabase
        .from('services')
        .select('id, name, estimated_duration_minutes, departments!inner(branch_id)')
        .eq('departments.branch_id', branchId)
        .order('name'),
      supabase
        .from('queue_tickets')
        .select('id, service_id, status, issued_at, service_started_at, service_completed_at')
        .eq('branch_id', branchId)
        .gte('issued_at', sinceIso)
        .order('issued_at', { ascending: true }),
      supabase
        .from('appointments')
        .select('id, status, appointment_date')
        .eq('branch_id', branchId)
        .gte('appointment_date', sinceDate),
    ]);

    const ticketRows = (tickets || []) as any[];
    const apptRows = (appointments || []) as any[];
    const serviceRows = (services || []) as any[];

    // 1. Volume & Daily Breakdown
    let waiting = 0;
    let serving = 0;
    let completed = 0;
    let cancelled = 0;
    let noShow = 0;

    const dailyMap = new Map<string, { total: number; completed: number; cancelled: number; noShow: number }>();
    const hourlyCounts = Array.from({ length: 24 }, (_, h) => ({
      hour: h,
      label: `${String(h).padStart(2, '0')}:00`,
      ticketCount: 0,
    }));

    const waitByService = new Map<string, number[]>();
    const durByService = new Map<string, number[]>();
    const allWaitMinutes: number[] = [];
    const allServiceMinutes: number[] = [];

    for (const t of ticketRows) {
      if (t.status === QueueTicketStatus.WAITING) waiting++;
      else if (t.status === QueueTicketStatus.CALLED || t.status === QueueTicketStatus.SERVING) serving++;
      else if (t.status === QueueTicketStatus.COMPLETED) completed++;
      else if (t.status === QueueTicketStatus.CANCELLED) cancelled++;
      else if (t.status === QueueTicketStatus.NO_SHOW) noShow++;

      if (t.issued_at) {
        const { date, hour } = this.getLocalDateAndHour(t.issued_at, timezone);
        const dayBucket = dailyMap.get(date) || { total: 0, completed: 0, cancelled: 0, noShow: 0 };
        dayBucket.total += 1;
        if (t.status === QueueTicketStatus.COMPLETED) dayBucket.completed += 1;
        if (t.status === QueueTicketStatus.CANCELLED) dayBucket.cancelled += 1;
        if (t.status === QueueTicketStatus.NO_SHOW) dayBucket.noShow += 1;
        dailyMap.set(date, dayBucket);

        hourlyCounts[hour].ticketCount += 1;
      }

      if (t.issued_at && t.service_started_at) {
        const waitMin = (new Date(t.service_started_at).getTime() - new Date(t.issued_at).getTime()) / 60000;
        if (waitMin >= 0 && waitMin <= 720) {
          allWaitMinutes.push(waitMin);
          const list = waitByService.get(t.service_id) || [];
          list.push(waitMin);
          waitByService.set(t.service_id, list);
        }
      }

      if (t.service_started_at && t.service_completed_at) {
        const durMin = (new Date(t.service_completed_at).getTime() - new Date(t.service_started_at).getTime()) / 60000;
        if (durMin >= 0 && durMin <= 480) {
          allServiceMinutes.push(durMin);
          const list = durByService.get(t.service_id) || [];
          list.push(durMin);
          durByService.set(t.service_id, list);
        }
      }
    }

    const daily = Array.from(dailyMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, counts]) => ({ date, ...counts }));

    // 2. Peak-Hour Analytics
    const nonZeroHours = hourlyCounts.filter((h) => h.ticketCount > 0);
    const topPeakHours = [...nonZeroHours]
      .sort((a, b) => b.ticketCount - a.ticketCount || a.hour - b.hour)
      .slice(0, 3);

    // 3. Service Duration & Waiting-Time Statistics
    const round1 = (vals: number[]) =>
      vals.length > 0 ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null;

    const serviceStatsList: ServiceDurationStat[] = serviceRows.map((svc) => {
      const waits = waitByService.get(svc.id) || [];
      const durs = durByService.get(svc.id) || [];
      const completedSamples = durs.length;
      const waitSamples = waits.length;

      let estimateAvailability: ServiceDurationStat['estimateAvailability'] = 'INSUFFICIENT_DATA';
      let explanation = 'No completed service durations recorded yet; only configured baseline duration is available.';
      if (completedSamples >= 5) {
        estimateAvailability = 'HISTORICAL';
        explanation = `Calculated from ${completedSamples} historical completed ticket(s) (statistical average, not guaranteed).`;
      } else if (completedSamples >= 1) {
        estimateAvailability = 'LIMITED_DATA';
        explanation = `Only ${completedSamples} completed sample(s) recorded (minimum 5 recommended for reliable averages).`;
      }

      return {
        serviceId: svc.id,
        serviceName: svc.name,
        configuredDurationMinutes: svc.estimated_duration_minutes || 15,
        completedSamples,
        actualAvgServiceMinutes: completedSamples >= 1 ? round1(durs) : null,
        waitSamples,
        actualAvgWaitMinutes: waitSamples >= 1 ? round1(waits) : null,
        estimateAvailability,
        explanation,
      };
    });

    // 4. No-Show Analysis
    const ticketDecidedCount = completed + noShow;
    const ticketNoShowRatePct =
      ticketDecidedCount > 0 ? Math.round((noShow / ticketDecidedCount) * 1000) / 10 : null;

    const appointmentTotal = apptRows.length;
    const appointmentNoShowCount = apptRows.filter((a) => a.status === AppointmentStatus.NO_SHOW).length;
    const appointmentDecidedCount = apptRows.filter((a) =>
      [AppointmentStatus.COMPLETED, AppointmentStatus.CHECKED_IN, AppointmentStatus.NO_SHOW].includes(a.status)
    ).length;
    const appointmentNoShowRatePct =
      appointmentDecidedCount > 0
        ? Math.round((appointmentNoShowCount / appointmentDecidedCount) * 1000) / 10
        : null;

    const noShowHasData = ticketDecidedCount > 0 || appointmentDecidedCount > 0;

    return {
      branchId: branch.id,
      branchName: branch.name,
      timezone,
      windowDays: safeDays,
      disclaimer:
        'All waiting-time and duration metrics are statistical estimates derived from recorded timestamps and are not guaranteed wait times.',
      volume: {
        totalTickets: ticketRows.length,
        waiting,
        serving,
        completed,
        cancelled,
        noShow,
        daily,
      },
      peakHours: {
        hasSufficientData: nonZeroHours.length > 0,
        explanation:
          nonZeroHours.length > 0
            ? `Calculated in branch timezone (${timezone}) across ${ticketRows.length} ticket(s).`
            : 'Insufficient data: no queue tickets recorded in this window.',
        hourly: hourlyCounts,
        topPeakHours,
      },
      serviceStats: {
        overallAvgWaitMinutes: round1(allWaitMinutes),
        overallWaitSamples: allWaitMinutes.length,
        overallAvgServiceMinutes: round1(allServiceMinutes),
        overallServiceSamples: allServiceMinutes.length,
        explanation:
          allWaitMinutes.length >= 5
            ? `Computed from ${allWaitMinutes.length} recorded wait sample(s).`
            : allWaitMinutes.length > 0
            ? `Limited historical data (${allWaitMinutes.length} wait sample(s); 5+ recommended).`
            : 'Wait-time averages unavailable: no tickets have started service in this window.',
        services: serviceStatsList,
      },
      noShowAnalysis: {
        hasSufficientData: noShowHasData,
        explanation: noShowHasData
          ? 'No-show rates computed from finalized tickets and appointments.'
          : 'Insufficient data: no completed, checked-in, or no-show outcomes recorded yet.',
        ticketNoShowCount: noShow,
        ticketDecidedCount,
        ticketNoShowRatePct,
        appointmentTotal,
        appointmentNoShowCount,
        appointmentDecidedCount,
        appointmentNoShowRatePct,
      },
      generatedAt: new Date().toISOString(),
    };
  }

  async getBranchComparison(
    actor: AuthenticatedUser,
    organizationId?: string,
    windowDays = 30
  ): Promise<BranchComparisonRow[]> {
    const supabase = getSupabaseAdmin();
    const safeDays = Math.min(90, Math.max(1, windowDays));

    let branchQuery = supabase
      .from('branches')
      .select('id, name, code, organization_id')
      .eq('is_active', true)
      .order('name');

    if (actor.role === UserRole.SUPER_ADMIN) {
      if (organizationId) branchQuery = branchQuery.eq('organization_id', organizationId);
    } else if (actor.role === UserRole.ADMIN) {
      if (!actor.organization_id) {
        throw new AppError('Admin is not associated with an organization', 403);
      }
      if (organizationId && organizationId !== actor.organization_id) {
        throw new AppError('Forbidden: Cannot compare branches of another organization', 403);
      }
      branchQuery = branchQuery.eq('organization_id', actor.organization_id);
    } else if (actor.role === UserRole.BRANCH_MANAGER || actor.role === UserRole.STAFF) {
      if (!actor.branch_id) {
        throw new AppError('User is not assigned to a branch', 403);
      }
      branchQuery = branchQuery.eq('id', actor.branch_id);
    } else {
      throw new AppError('Forbidden', 403);
    }

    const { data: branches, error } = await branchQuery;
    if (error) {
      throw new AppError(`Failed to load branches for comparison: ${error.message}`, 500);
    }

    const rows = await Promise.all(
      (branches || []).map(async (b: any): Promise<BranchComparisonRow> => {
        const report = await this.getBranchAnalytics(b.id, actor, safeDays);
        return {
          branchId: b.id,
          branchName: b.name,
          branchCode: b.code,
          totalTickets: report.volume.totalTickets,
          completedTickets: report.volume.completed,
          cancelledTickets: report.volume.cancelled,
          noShowTickets: report.volume.noShow,
          noShowRatePct: report.noShowAnalysis.ticketNoShowRatePct,
          avgWaitMinutes: report.serviceStats.overallAvgWaitMinutes,
          avgServiceMinutes: report.serviceStats.overallAvgServiceMinutes,
          appointmentCount: report.noShowAnalysis.appointmentTotal,
        };
      })
    );

    return rows;
  }
}

export const analyticsService = new AnalyticsService();
