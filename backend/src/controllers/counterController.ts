import { Request, Response, NextFunction } from 'express';
import { UserRole } from '@smart-queue/shared';
import { counterService } from '../services/counterService.js';
import { AppError } from '../middleware/errorHandler.js';
import { getParam } from '../utils/params.js';

function assertCounterScope(req: Request, organizationId: string, branchId: string) {
  if (!req.user) throw new AppError('Authentication required', 401);
  if (req.user.role === UserRole.SUPER_ADMIN) return;
  if (req.user.organization_id !== organizationId) {
    throw new AppError('Access denied to counter outside your organization', 403);
  }
  if (
    (req.user.role === UserRole.BRANCH_MANAGER || req.user.role === UserRole.STAFF) &&
    req.user.branch_id &&
    req.user.branch_id !== branchId
  ) {
    throw new AppError('Access denied to counter outside your assigned branch', 403);
  }
}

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
      assertCounterScope(req, counter.organization_id, counter.branch_id);
      res.json({ success: true, data: counter });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      assertCounterScope(req, req.body.organizationId, req.body.branchId);
      const counter = await counterService.createCounter(req.body, req.user?.id);
      res.status(201).json({ success: true, data: counter });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const counterId = getParam(req.params.id);
      const existing = await counterService.getCounterById(counterId);
      assertCounterScope(req, existing.organization_id, existing.branch_id);
      const counter = await counterService.updateCounter(counterId, req.body, req.user?.id);
      res.json({ success: true, data: counter });
    } catch (error) {
      next(error);
    }
  }

  async updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const counterId = getParam(req.params.id);
      const existing = await counterService.getCounterById(counterId);
      assertCounterScope(req, existing.organization_id, existing.branch_id);
      const { status } = req.body;
      const counter = await counterService.updateCounterStatus(counterId, status, req.user?.id);
      res.json({ success: true, data: counter });
    } catch (error) {
      next(error);
    }
  }

  async remove(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const counterId = getParam(req.params.id);
      const existing = await counterService.getCounterById(counterId);
      assertCounterScope(req, existing.organization_id, existing.branch_id);
      const result = await counterService.deleteCounter(counterId, req.user?.id);
      res.json({ success: true, message: 'Counter deleted successfully', data: result });
    } catch (error) {
      next(error);
    }
  }
}

export const counterController = new CounterController();
