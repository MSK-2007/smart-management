import { Request, Response, NextFunction } from 'express';
import { staffService } from '../services/staffService.js';
import { getParam } from '../utils/params.js';

export class StaffController {
  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const orgId = getParam(req.params.organizationId) || req.user?.organization_id;
      if (!orgId) {
        res.status(400).json({ success: false, error: 'Organization ID is required' });
        return;
      }
      const branchId = req.query.branchId as string | undefined;
      const staffList = await staffService.listStaff(orgId, branchId);
      res.json({ success: true, data: staffList });
    } catch (error) {
      next(error);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const staff = await staffService.getStaffById(getParam(req.params.id));
      res.json({ success: true, data: staff });
    } catch (error) {
      next(error);
    }
  }

  async addStaff(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const staff = await staffService.addStaff(req.body, req.user?.id);
      res.status(201).json({ success: true, data: staff });
    } catch (error) {
      next(error);
    }
  }

  async updateStaff(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const staff = await staffService.updateStaff(getParam(req.params.id), req.body, req.user?.id);
      res.json({ success: true, data: staff });
    } catch (error) {
      next(error);
    }
  }

  async assignToCounter(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { staffId, counterId } = req.body;
      const assignment = await staffService.assignToCounter(staffId, counterId, req.user?.id);
      res.json({
        success: true,
        message: 'Staff member successfully assigned to counter',
        data: assignment,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const staffController = new StaffController();
