import { Request, Response, NextFunction } from 'express';
import { UserRole } from '@smart-queue/shared';
import { branchService } from '../services/branchService.js';
import { AppError } from '../middleware/errorHandler.js';
import { getParam } from '../utils/params.js';

export class BranchController {
  async listPublic(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const organizationId = typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const location = typeof req.query.location === 'string' ? req.query.location : undefined;
      const branches = await branchService.listPublicBranches(organizationId, { search, location });
      res.json({ success: true, data: branches });
    } catch (error) {
      next(error);
    }
  }

  async getPublicById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const branch = await branchService.getPublicBranchById(getParam(req.params.id));
      res.json({ success: true, data: branch });
    } catch (error) {
      next(error);
    }
  }

  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const orgId = getParam(req.params.organizationId) || req.user?.organization_id;
      if (!orgId) {
        res.status(400).json({ success: false, error: 'Organization ID is required' });
        return;
      }
      const includeInactive = req.query.includeInactive === 'true';
      const branches = await branchService.listBranches(orgId, includeInactive);
      res.json({ success: true, data: branches });
    } catch (error) {
      next(error);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const branchId = getParam(req.params.id);
      if (req.user?.role === UserRole.CUSTOMER) {
        const branch = await branchService.getPublicBranchById(branchId);
        res.json({ success: true, data: branch });
        return;
      }

      const branch = await branchService.getBranchById(branchId);
      if (
        req.user?.role !== UserRole.SUPER_ADMIN &&
        req.user?.organization_id !== branch.organization_id
      ) {
        throw new AppError('Access denied to branch outside your organization', 403);
      }

      res.json({ success: true, data: branch });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const branch = await branchService.createBranch(req.body, req.user?.id);
      res.status(201).json({ success: true, data: branch });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const branchId = getParam(req.params.id);
      const existing = await branchService.getBranchById(branchId);
      if (
        req.user?.role !== UserRole.SUPER_ADMIN &&
        req.user?.organization_id !== existing.organization_id
      ) {
        throw new AppError('Access denied to branch outside your organization', 403);
      }
      const branch = await branchService.updateBranch(branchId, req.body, req.user?.id);
      res.json({ success: true, data: branch });
    } catch (error) {
      next(error);
    }
  }

  async deactivate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const branchId = getParam(req.params.id);
      const existing = await branchService.getBranchById(branchId);
      if (
        req.user?.role !== UserRole.SUPER_ADMIN &&
        req.user?.organization_id !== existing.organization_id
      ) {
        throw new AppError('Access denied to branch outside your organization', 403);
      }

      if (req.query.permanent === 'true') {
        const result = await branchService.deleteBranch(branchId, req.user?.id);
        res.json({ success: true, message: 'Branch deleted successfully', data: result });
        return;
      }

      const branch = await branchService.deactivateBranch(branchId, req.user?.id);
      res.json({ success: true, message: 'Branch deactivated successfully', data: branch });
    } catch (error) {
      next(error);
    }
  }
}

export const branchController = new BranchController();
