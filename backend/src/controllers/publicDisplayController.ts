import { Request, Response, NextFunction } from 'express';
import { publicDisplayService } from '../services/publicDisplayService.js';
import { getParam } from '../utils/params.js';
import { ApiResponse } from '@smart-queue/shared';

export class PublicDisplayController {
  async getDisplayData(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const branchId = getParam(req.params.branchId);
      if (!branchId) {
        res.status(400).json({ success: false, error: 'Branch ID is required' });
        return;
      }

      const displayData = await publicDisplayService.getDisplayData(branchId);
      res.json({
        success: true,
        data: displayData,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const publicDisplayController = new PublicDisplayController();
