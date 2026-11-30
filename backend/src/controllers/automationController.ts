import { Request, Response } from 'express';
import { automationService } from '../services/automationService.js';
import { executeAutomationSweepSchema } from '@smart-queue/shared';

export class AutomationController {
  public async executeSweep(req: Request, res: Response): Promise<void> {
    const parseResult = executeAutomationSweepSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ success: false, error: parseResult.error.format() });
      return;
    }

    const { branchId, jobType, gracePeriodMinutes } = parseResult.data;
    const orgId = (req as unknown as { user?: { organization_id?: string } }).user?.organization_id || req.body.organizationId || '00000000-0000-0000-0000-000000000000';

    try {
      let result;
      if (jobType === 'NO_SHOW_SWEEP') {
        result = await automationService.runNoShowSweep(orgId, branchId, gracePeriodMinutes);
      } else if (jobType === 'QUEUE_TIMEOUT_SWEEP') {
        result = await automationService.runQueueTimeoutSweep(orgId, branchId, gracePeriodMinutes);
      } else {
        res.status(400).json({ success: false, error: `Unsupported job type: ${jobType}` });
        return;
      }

      res.json({ success: true, data: result });
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Unknown automation error';
      res.status(500).json({ success: false, error: errorMsg });
    }
  }

  public async getHistory(req: Request, res: Response): Promise<void> {
    const branchId = req.query.branchId as string;
    if (!branchId) {
      res.status(400).json({ success: false, error: 'branchId query parameter is required' });
      return;
    }

    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;

    try {
      const history = await automationService.getHistory(branchId, limit);
      res.json({ success: true, data: history });
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to retrieve automation history';
      res.status(500).json({ success: false, error: errorMsg });
    }
  }
}

export const automationController = new AutomationController();
