import { Request, Response, NextFunction } from 'express';
import { counterService } from '../services/counterService.js';
import { getParam } from '../utils/params.js';

export class CounterController {
  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const branchId = getParam(req.params.branchId) || (req.query.branchId as string) || req.user?.branch_id;
      if (!branchId) {
        res.status(400).json({ success: false, error: 'Branch ID is required' });
        return;
      }
      const departmentId = req.query.departmentId as string | undefined;
      const counters = await counterService.listCounters(branchId, departmentId);
      res.json({ success: true, data: counters });
    } catch (error) {
      next(error);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const counter = await counterService.getCounterById(getParam(req.params.id));
      res.json({ success: true, data: counter });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const counter = await counterService.createCounter(req.body, req.user?.id);
      res.status(201).json({ success: true, data: counter });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const counter = await counterService.updateCounter(getParam(req.params.id), req.body, req.user?.id);
      res.json({ success: true, data: counter });
    } catch (error) {
      next(error);
    }
  }

  async updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { status } = req.body;
      const counter = await counterService.updateCounterStatus(getParam(req.params.id), status, req.user?.id);
      res.json({ success: true, data: counter });
    } catch (error) {
      next(error);
    }
  }
}

export const counterController = new CounterController();
