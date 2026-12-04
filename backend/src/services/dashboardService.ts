import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  AuthenticatedUser,
  UserRole,
  QueueTicketStatus,
  StaffStatus,
  CounterStatus,
} from '@smart-queue/shared';

export type DashboardDateRange = 'today' | '7d' | '30d' | 'all';

export interface DashboardMetrics {
  scope: {
    role: UserRole;
    organizationId: string | null;
    branchId: string | null;
    dateRange: DashboardDateRange;
  };
  totalOrganizations: number | null;
  totalBranches: number;
  totalDepartments: number;
  totalServices: number;
  totalCounters: number;
  activeCounters: number;
  activeStaff: number;
  waitingTickets: number;
  servingTickets: number;
  completedTickets: number;
  cancelledTickets: number;
  appointmentsCount: number;
  avgWaitMinutes: number | null;
  waitSampleCount: number;
}

export class DashboardService {
  private getDateBounds(dateRange: DashboardDateRange): { startIso: string | null; startDate: string | null } {
    if (dateRange === 'all') {
      return { startIso: null, startDate: null };
    }
    const now = new Date();
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    if (dateRange === '7d') {
      start.setUTCDate(start.getUTCDate() - 6);
    } else if (dateRange === '30d') {
      start.setUTCDate(start.getUTCDate() - 29);
    }
    return {
      startIso: start.toISOString(),
      startDate: start.toISOString().split('T')[0],
    };
  }

  async getDashboardMetrics(
    actor: AuthenticatedUser,
    filters?: {
      organizationId?: string;
      branchId?: string;
      dateRange?: DashboardDateRange;
    }
  ): Promise<DashboardMetrics> {
    const supabase = getSupabaseAdmin();
    const dateRange: DashboardDateRange = filters?.dateRange || 'today';

    let effectiveOrgId: string | null = null;
    let effectiveBranchId: string | null = null;

    if (actor.role === UserRole.SUPER_ADMIN) {
      effectiveOrgId = filters?.organizationId || null;
      effectiveBranchId = filters?.branchId || null;
    } else if (actor.role === UserRole.ADMIN) {
      if (!actor.organization_id) {
        throw new AppError('Admin is not associated with an organization', 403);
      }
      if (filters?.organizationId && filters.organizationId !== actor.organization_id) {
        throw new AppError('Forbidden: Cannot view metrics for another organization', 403);
      }
      effectiveOrgId = actor.organization_id;
      effectiveBranchId = filters?.branchId || null;
    } else if (actor.role === UserRole.BRANCH_MANAGER || actor.role === UserRole.STAFF) {
      if (!actor.organization_id || !actor.branch_id) {
        throw new AppError('User is not assigned to an organization branch', 403);
      }
      if (filters?.organizationId && filters.organizationId !== actor.organization_id) {
        throw new AppError('Forbidden: Cannot view metrics for another organization', 403);
      }
      if (filters?.branchId && filters.branchId !== actor.branch_id) {
        throw new AppError('Forbidden: Cannot view metrics for an unassigned branch', 403);
      }
      effectiveOrgId = actor.organization_id;
      effectiveBranchId = actor.branch_id;
    } else {
      throw new AppError('Forbidden: Customers cannot access operations metrics', 403);
    }

    if (effectiveBranchId && effectiveOrgId) {
      const { data: branchCheck } = await supabase
        .from('branches')
        .select('id, organization_id')
        .eq('id', effectiveBranchId)
        .maybeSingle();
      if (!branchCheck || branchCheck.organization_id !== effectiveOrgId) {
        throw new AppError('Forbidden: Branch does not belong to your organization', 403);
      }
    }

    const applyScope = (q: any, opts?: { hasBranch?: boolean }) => {
      let query = q;
      if (effectiveOrgId) {
        query = query.eq('organization_id', effectiveOrgId);
      }
      if (effectiveBranchId && opts?.hasBranch !== false) {
        query = query.eq('branch_id', effectiveBranchId);
      }
      return query;
    };

    const { startIso, startDate } = this.getDateBounds(dateRange);

    // 1. Structural & live operational head-count queries
    const orgCountPromise =
      actor.role === UserRole.SUPER_ADMIN
        ? effectiveOrgId
          ? Promise.resolve({ count: 1 })
          : supabase.from('organizations').select('id', { count: 'exact', head: true })
        : Promise.resolve({ count: null });

    let branchesQuery = supabase.from('branches').select('id', { count: 'exact', head: true });
    if (effectiveOrgId) branchesQuery = branchesQuery.eq('organization_id', effectiveOrgId);
    if (effectiveBranchId) branchesQuery = branchesQuery.eq('id', effectiveBranchId);

    const departmentsQuery = applyScope(
      supabase.from('departments').select('id', { count: 'exact', head: true })
    );

    // Services belong to departments; if branch scoped, join departments!inner(branch_id)
    let servicesQuery: any;
    if (effectiveBranchId) {
      servicesQuery = supabase
        .from('services')
        .select('id, departments!inner(branch_id)', { count: 'exact', head: true })
        .eq('departments.branch_id', effectiveBranchId);
      if (effectiveOrgId) servicesQuery = servicesQuery.eq('organization_id', effectiveOrgId);
    } else {
      servicesQuery = applyScope(
        supabase.from('services').select('id', { count: 'exact', head: true }),
        { hasBranch: false }
      );
    }

    const countersQuery = applyScope(
      supabase.from('counters').select('id', { count: 'exact', head: true })
    );

    const activeCountersQuery = applyScope(
      supabase
        .from('counters')
        .select('id', { count: 'exact', head: true })
        .eq('is_active', true)
        .in('status', [CounterStatus.AVAILABLE, CounterStatus.OCCUPIED])
    );

    const activeStaffQuery = applyScope(
      supabase
        .from('staff')
        .select('id', { count: 'exact', head: true })
        .eq('status', StaffStatus.ACTIVE)
    );

    const waitingTicketsQuery = applyScope(
      supabase
        .from('queue_tickets')
        .select('id', { count: 'exact', head: true })
        .eq('status', QueueTicketStatus.WAITING)
    );

    const servingTicketsQuery = applyScope(
      supabase
        .from('queue_tickets')
        .select('id', { count: 'exact', head: true })
        .in('status', [QueueTicketStatus.CALLED, QueueTicketStatus.SERVING])
    );

    let completedTicketsQuery = applyScope(
      supabase
        .from('queue_tickets')
        .select('id', { count: 'exact', head: true })
        .eq('status', QueueTicketStatus.COMPLETED)
    );
    if (startIso) completedTicketsQuery = completedTicketsQuery.gte('issued_at', startIso);

    let cancelledTicketsQuery = applyScope(
      supabase
        .from('queue_tickets')
        .select('id', { count: 'exact', head: true })
        .eq('status', QueueTicketStatus.CANCELLED)
    );
    if (startIso) cancelledTicketsQuery = cancelledTicketsQuery.gte('issued_at', startIso);

    let appointmentsQuery = applyScope(
      supabase.from('appointments').select('id', { count: 'exact', head: true })
    );
    if (startDate) appointmentsQuery = appointmentsQuery.gte('appointment_date', startDate);

    let waitSamplesQuery = applyScope(
      supabase
        .from('queue_tickets')
        .select('issued_at, service_started_at')
        .not('service_started_at', 'is', null)
    );
    if (startIso) waitSamplesQuery = waitSamplesQuery.gte('issued_at', startIso);
    waitSamplesQuery = waitSamplesQuery.limit(500);

    const [
      orgRes,
      branchRes,
      deptRes,
      svcRes,
      ctrRes,
      actCtrRes,
      staffRes,
      waitRes,
      servRes,
      compRes,
      cancRes,
      apptRes,
      waitSampleRes,
    ] = await Promise.all([
      orgCountPromise,
      branchesQuery,
      departmentsQuery,
      servicesQuery,
      countersQuery,
      activeCountersQuery,
      activeStaffQuery,
      waitingTicketsQuery,
      servingTicketsQuery,
      completedTicketsQuery,
      cancelledTicketsQuery,
      appointmentsQuery,
      waitSamplesQuery,
    ]);

    const validWaitDurations: number[] = [];
    for (const row of (waitSampleRes.data as any[]) || []) {
      if (row.issued_at && row.service_started_at) {
        const diffMs = new Date(row.service_started_at).getTime() - new Date(row.issued_at).getTime();
        if (diffMs >= 0) {
          validWaitDurations.push(diffMs / 60000);
        }
      }
    }

    const avgWaitMinutes =
      validWaitDurations.length > 0
        ? Math.round((validWaitDurations.reduce((a, b) => a + b, 0) / validWaitDurations.length) * 10) / 10
        : null;

    return {
      scope: {
        role: actor.role,
        organizationId: effectiveOrgId,
        branchId: effectiveBranchId,
        dateRange,
      },
      totalOrganizations: actor.role === UserRole.SUPER_ADMIN ? orgRes.count ?? 0 : null,
      totalBranches: branchRes.count ?? 0,
      totalDepartments: deptRes.count ?? 0,
      totalServices: svcRes.count ?? 0,
      totalCounters: ctrRes.count ?? 0,
      activeCounters: actCtrRes.count ?? 0,
      activeStaff: staffRes.count ?? 0,
      waitingTickets: waitRes.count ?? 0,
      servingTickets: servRes.count ?? 0,
      completedTickets: compRes.count ?? 0,
      cancelledTickets: cancRes.count ?? 0,
      appointmentsCount: apptRes.count ?? 0,
      avgWaitMinutes,
      waitSampleCount: validWaitDurations.length,
    };
  }
}

export const dashboardService = new DashboardService();
