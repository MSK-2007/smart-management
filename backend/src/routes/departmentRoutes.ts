import { Router } from 'express';
import { departmentController } from '../controllers/departmentController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';
import {
  UserRole,
  createDepartmentSchema,
  createServiceSchema,
} from '@smart-queue/shared';

const router = Router();

router.use(authenticate);

// Departments
router.get('/branch/:branchId', (req, res, next) => departmentController.list(req, res, next));
router.post(
  '/',
  requireRole([UserRole.ADMIN, UserRole.SUPER_ADMIN]),
  validate(createDepartmentSchema),
  (req, res, next) => departmentController.create(req, res, next)
);

// Services
router.get('/services', (req, res, next) => departmentController.listServices(req, res, next));
router.post(
  '/services',
  requireRole([UserRole.ADMIN, UserRole.SUPER_ADMIN]),
  validate(createServiceSchema),
  (req, res, next) => departmentController.createService(req, res, next)
);

export default router;
