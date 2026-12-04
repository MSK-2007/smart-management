import { Router } from 'express';
import { departmentController } from '../controllers/departmentController.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { requireOrgAccess } from '../middleware/tenant.js';
import { validate } from '../middleware/validate.js';
import { getParam } from '../utils/params.js';
import {
  UserRole,
  createDepartmentSchema,
  updateDepartmentSchema,
  createServiceSchema,
  updateServiceSchema,
} from '@smart-queue/shared';

const router = Router();

// Customer/Kiosk catalog routes (optional auth so staff/admins can pass ?includeInactive=true)
router.get('/', optionalAuthenticate, (req, res, next) => departmentController.list(req, res, next));
router.get('/branch/:branchId', optionalAuthenticate, (req, res, next) => departmentController.list(req, res, next));
router.get('/services', optionalAuthenticate, (req, res, next) => departmentController.listServices(req, res, next));
router.get('/:departmentId/services', optionalAuthenticate, (req, res, next) => {
  req.query.departmentId = getParam(req.params.departmentId);
  return departmentController.listServices(req, res, next);
});

router.use(authenticate);

// Department CRUD (Admin, Super Admin, Branch Manager)
router.post(
  '/',
  requireRole([UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.BRANCH_MANAGER]),
  validate(createDepartmentSchema),
  requireOrgAccess((req) => req.body.organizationId),
  (req, res, next) => departmentController.create(req, res, next)
);

router.patch(
  '/:id',
  requireRole([UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.BRANCH_MANAGER]),
  validate(updateDepartmentSchema),
  (req, res, next) => departmentController.update(req, res, next)
);

router.delete(
  '/:id',
  requireRole([UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.BRANCH_MANAGER]),
  (req, res, next) => departmentController.remove(req, res, next)
);

// Service CRUD (Admin, Super Admin, Branch Manager)
router.post(
  '/services',
  requireRole([UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.BRANCH_MANAGER]),
  validate(createServiceSchema),
  requireOrgAccess((req) => req.body.organizationId),
  (req, res, next) => departmentController.createService(req, res, next)
);

router.patch(
  '/services/:id',
  requireRole([UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.BRANCH_MANAGER]),
  validate(updateServiceSchema),
  (req, res, next) => departmentController.updateService(req, res, next)
);

router.delete(
  '/services/:id',
  requireRole([UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.BRANCH_MANAGER]),
  (req, res, next) => departmentController.removeService(req, res, next)
);

export default router;
