import { Router } from 'express';
import { staffController } from '../controllers/staffController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { requireOrgAccess } from '../middleware/tenant.js';
import { validate } from '../middleware/validate.js';
import {
  UserRole,
  createStaffSchema,
  updateStaffSchema,
  assignStaffToCounterSchema,
} from '@smart-queue/shared';
import { getParam } from '../utils/params.js';

const router = Router();

router.use(authenticate);

router.get(
  '/organization/:organizationId',
  requireRole([UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.BRANCH_MANAGER, UserRole.STAFF]),
  requireOrgAccess((req) => getParam(req.params.organizationId)),
  (req, res, next) => staffController.list(req, res, next)
);
router.get(
  '/:id',
  requireRole([UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.BRANCH_MANAGER, UserRole.STAFF]),
  (req, res, next) => staffController.getById(req, res, next)
);
router.post(
  '/',
  requireRole([UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.BRANCH_MANAGER]),
  validate(createStaffSchema),
  requireOrgAccess((req) => req.body.organizationId),
  (req, res, next) => staffController.addStaff(req, res, next)
);
router.patch(
  '/:id',
  requireRole([UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.BRANCH_MANAGER]),
  validate(updateStaffSchema),
  (req, res, next) => staffController.updateStaff(req, res, next)
);
router.post(
  '/assign-counter',
  requireRole([UserRole.ADMIN, UserRole.BRANCH_MANAGER]),
  validate(assignStaffToCounterSchema),
  (req, res, next) => staffController.assignToCounter(req, res, next)
);

export default router;
