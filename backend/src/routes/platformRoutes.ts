import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import { requireSuperAdmin } from '../middleware/rbac.js';
import { validateBody } from '../middleware/validate.js';
import { platformService } from '../services/platformService.js';
import { getParam } from '../utils/params.js';

const router = Router();

// Strictly SUPER_ADMIN only for all platform governance endpoints
router.use(authenticate, requireSuperAdmin);

const statusUpdateSchema = z.object({
  isActive: z.boolean(),
  reason: z.string().max(300).optional(),
});

router.get('/organizations', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await platformService.listOrganizationsWithStats();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.get('/organizations/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await platformService.getOrganizationDetailWithBranchStats(getParam(req.params.id));
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/organizations/:id/status',
  validateBody(statusUpdateSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await platformService.setOrganizationStatus(
        getParam(req.params.id),
        req.body.isActive,
        req.user!.id,
        req.body.reason,
        req
      );
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/users', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const role = typeof req.query.role === 'string' && req.query.role ? req.query.role : undefined;
    const search = typeof req.query.search === 'string' && req.query.search ? req.query.search : undefined;
    const data = await platformService.getPlatformUsersOverview({ role, search });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/users/:id/status',
  validateBody(z.object({ isActive: z.boolean() })),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await platformService.setUserStatus(
        getParam(req.params.id),
        req.body.isActive,
        req.user!.id,
        req
      );
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/audit-logs', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const organizationId =
      typeof req.query.organizationId === 'string' && req.query.organizationId
        ? req.query.organizationId
        : undefined;
    const action = typeof req.query.action === 'string' && req.query.action ? req.query.action : undefined;
    const limit = typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) || 50 : 50;
    const data = await platformService.listAuditLogs({ organizationId, action, limit });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

export default router;
