import { Request, Response, NextFunction } from 'express';
import { organizationService } from '../services/organizationService.js';
import { platformService } from '../services/platformService.js';
import { UserRole } from '@smart-queue/shared';
import { getParam } from '../utils/params.js';

export class OrganizationController {
  async listPublic(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const type = typeof req.query.type === 'string' ? req.query.type : undefined;
      const orgs = await organizationService.listPublicOrganizations({ search, type });
      res.json({ success: true, data: orgs });
    } catch (error) {
      next(error);
    }
  }

  async getPublicById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const org = await organizationService.getPublicOrganizationById(getParam(req.params.id));
      res.json({ success: true, data: org });
    } catch (error) {
      next(error);
    }
  }

  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (req.user?.role === UserRole.CUSTOMER) {
        const search = typeof req.query.search === 'string' ? req.query.search : undefined;
        const type = typeof req.query.type === 'string' ? req.query.type : undefined;
        const orgs = await organizationService.listPublicOrganizations({ search, type });
        res.json({ success: true, data: orgs });
        return;
      }
      if (req.user?.role === UserRole.SUPER_ADMIN) {
        const orgs = await organizationService.listOrganizations();
        res.json({ success: true, data: orgs });
        return;
      }
      if (req.user?.organization_id) {
        const org = await organizationService.getOrganizationById(req.user.organization_id);
        res.json({ success: true, data: [org] });
        return;
      }
      res.json({ success: true, data: [] });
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
      await platformService.recordAuditLog({
        organizationId: org.id,
        userId: req.user?.id,
        action: 'ORG_CREATED',
        entityType: 'organization',
        entityId: org.id,
        newValues: { name: org.name, slug: org.slug, code: org.code },
        req,
      });
      res.status(201).json({ success: true, data: org });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const org = await organizationService.updateOrganization(getParam(req.params.id), req.body, req.user?.id);
      await platformService.recordAuditLog({
        organizationId: org.id,
        userId: req.user?.id,
        action: 'ORG_UPDATED',
        entityType: 'organization',
        entityId: org.id,
        newValues: req.body,
        req,
      });
      res.json({ success: true, data: org });
    } catch (error) {
      next(error);
    }
  }
}

export const organizationController = new OrganizationController();
