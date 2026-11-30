import { Router, Request, Response } from 'express';
import { getSupabaseAdmin } from '../config/supabase.js';

const router = Router();

router.get('/health', async (_req: Request, res: Response) => {
  let dbStatus = 'configured';
  try {
    const supabase = getSupabaseAdmin();
    // Test if url is placeholder
    const isMock = !process.env.SUPABASE_URL || process.env.SUPABASE_URL.includes('your-project');
    if (isMock) {
      dbStatus = 'unconfigured_placeholder';
    } else {
      const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 2000));
      const queryPromise = supabase.from('profiles').select('id').limit(1);
      await Promise.race([queryPromise, timeoutPromise]);
      dbStatus = 'healthy';
    }
  } catch {
    dbStatus = 'disconnected';
  }

  res.status(200).json({
    status: 'ok',
    version: '2.0.0',
    phase: 'PHASE_01_FOUNDATION',
    timestamp: new Date().toISOString(),
    database: dbStatus,
  });
});

export default router;
