import { Request, Response, NextFunction } from 'express';
import { organizationService } from '../services/organizationService.js';
import { UserRole } from '@smart-queue/shared';
import { getParam } from '../utils/params.js';

export class OrganizationController {
  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (req.user?.role !== UserRole.SUPER_ADMIN) {
        if (req.user?.organization_id) {
          const org = await organizationService.getOrganizationById(req.user.organization_id);
          res.json({ success: true, data: [org] });
          return;
        }
        res.json({ success: true, data: [] });
        return;
      }
      const orgs = await organizationService.listOrganizations();
      res.json({ success: true, data: orgs });
    } catch (error) {
      next(error);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const org = await organizationService.getOrganizationById(getParam(req.params.id));
      res.json({ success: true, data: org });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const org = await organizationService.createOrganization(req.body, req.user?.id);
      res.status(201).json({ success: true, data: org });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const org = await organizationService.updateOrganization(getParam(req.params.id), req.body, req.user?.id);
      res.json({ success: true, data: org });
    } catch (error) {
      next(error);
    }
  }
}

export const organizationController = new OrganizationController();
