import { Router } from 'express';
import { counterController } from '../controllers/counterController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { requireBranchAccess } from '../middleware/branchScope.js';
import { validate } from '../middleware/validate.js';
import {
  UserRole,
  createCounterSchema,
  updateCounterSchema,
  updateCounterStatusSchema,
} from '@smart-queue/shared';
import { getParam } from '../utils/params.js';

const router = Router();

router.use(authenticate);

router.get('/branch/:branchId', requireBranchAccess((req) => getParam(req.params.branchId)), (req, res, next) => counterController.list(req, res, next));
router.get('/:id', (req, res, next) => counterController.getById(req, res, next));
router.post(
  '/',
  requireRole([UserRole.ADMIN, UserRole.BRANCH_MANAGER]),
  validate(createCounterSchema),
  requireBranchAccess((req) => req.body.branchId),
  (req, res, next) => counterController.create(req, res, next)
);
router.patch(
  '/:id',
  requireRole([UserRole.ADMIN, UserRole.BRANCH_MANAGER]),
  validate(updateCounterSchema),
  (req, res, next) => counterController.update(req, res, next)
);
router.patch(
  '/:id/status',
  requireRole([UserRole.ADMIN, UserRole.BRANCH_MANAGER, UserRole.STAFF]),
  validate(updateCounterStatusSchema),
  (req, res, next) => counterController.updateStatus(req, res, next)
);
router.delete(
  '/:id',
  requireRole([UserRole.ADMIN, UserRole.BRANCH_MANAGER]),
  (req, res, next) => counterController.remove(req, res, next)
);

export default router;
