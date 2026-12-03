import { Request, Response, NextFunction } from 'express';
import { branchService } from '../services/branchService.js';
import { getParam } from '../utils/params.js';

export class BranchController {
  async listPublic(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const organizationId = req.query.organizationId as string | undefined;
      const branches = await branchService.listPublicBranches(organizationId);
      res.json({ success: true, data: branches });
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
      const branch = await branchService.getBranchById(getParam(req.params.id));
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
      const branch = await branchService.updateBranch(getParam(req.params.id), req.body, req.user?.id);
      res.json({ success: true, data: branch });
    } catch (error) {
      next(error);
    }
  }

  async deactivate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const branch = await branchService.deactivateBranch(getParam(req.params.id), req.user?.id);
      res.json({ success: true, message: 'Branch deactivated successfully', data: branch });
    } catch (error) {
      next(error);
    }
  }
}

export const branchController = new BranchController();
