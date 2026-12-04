import { Router } from 'express';
import { branchController } from '../controllers/branchController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { requireOrgAccess } from '../middleware/tenant.js';
import { validate } from '../middleware/validate.js';
import { UserRole, createBranchSchema, updateBranchSchema } from '@smart-queue/shared';
import { getParam } from '../utils/params.js';

const router = Router();

// Public/Customer catalog of active branches (supports ?organizationId=..., ?search=..., ?location=...)
router.get('/', (req, res, next) => branchController.listPublic(req, res, next));
router.get('/public/:id', (req, res, next) => branchController.getPublicById(req, res, next));

router.use(authenticate);

router.get('/organization/:organizationId', requireOrgAccess((req) => getParam(req.params.organizationId)), (req, res, next) => branchController.list(req, res, next));
router.get('/:id', (req, res, next) => branchController.getById(req, res, next));
router.post(
  '/',
  requireRole([UserRole.ADMIN, UserRole.SUPER_ADMIN]),
  validate(createBranchSchema),
  requireOrgAccess((req) => req.body.organizationId),
  (req, res, next) => branchController.create(req, res, next)
);
router.patch(
  '/:id',
  requireRole([UserRole.ADMIN, UserRole.SUPER_ADMIN]),
  validate(updateBranchSchema),
  (req, res, next) => branchController.update(req, res, next)
);
router.delete(
  '/:id',
  requireRole([UserRole.ADMIN, UserRole.SUPER_ADMIN]),
  (req, res, next) => branchController.deactivate(req, res, next)
);

export default router;
