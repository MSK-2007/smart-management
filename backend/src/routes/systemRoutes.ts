import { Router, Request, Response, NextFunction } from 'express';
import { getSupabaseAdmin } from '../config/supabase.js';
import { authenticate } from '../middleware/auth.js';
import { requireStaff } from '../middleware/rbac.js';
import { dashboardService, DashboardDateRange } from '../services/dashboardService.js';

const router = Router();

export async function healthCheckHandler(_req: Request, res: Response): Promise<void> {
  let dbStatus = 'unconfigured';
  let dbError: string | undefined;

  try {
    const supabaseUrl = process.env.SUPABASE_URL || '';
    const isMock = !supabaseUrl || supabaseUrl.includes('your-project') || supabaseUrl.includes('mock-project');
    if (isMock) {
      dbStatus = 'unconfigured_placeholder';
    } else {
      const supabase = getSupabaseAdmin();
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Database healthcheck timeout')), 3000)
      );
      const queryPromise = supabase.from('profiles').select('id').limit(1);
      const result = (await Promise.race([queryPromise, timeoutPromise])) as {
        error?: { message: string } | null;
      };
      if (result?.error) {
        dbStatus = 'error';
        dbError = result.error.message;
      } else {
        dbStatus = 'healthy';
      }
    }
  } catch (err: any) {
    dbStatus = 'disconnected';
    dbError = err?.message || 'Unknown database error';
  }

  const isHealthy = dbStatus === 'healthy';
  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? 'ok' : 'degraded',
    version: '2.0.0',
    timestamp: new Date().toISOString(),
    database: dbStatus,
    ...(dbError ? { error: dbError } : {}),
  });
}

router.get('/health', healthCheckHandler);

router.get(
  '/dashboard-metrics',
  authenticate,
  requireStaff,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) return;
      const organizationId = typeof req.query.organizationId === 'string' && req.query.organizationId ? req.query.organizationId : undefined;
      const branchId = typeof req.query.branchId === 'string' && req.query.branchId ? req.query.branchId : undefined;
      const rawRange = typeof req.query.dateRange === 'string' ? req.query.dateRange : 'today';
      const dateRange: DashboardDateRange =
        rawRange === '7d' || rawRange === '30d' || rawRange === 'all' ? rawRange : 'today';

      const metrics = await dashboardService.getDashboardMetrics(req.user, {
        organizationId,
        branchId,
        dateRange,
      });
      res.json({ success: true, data: metrics });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
