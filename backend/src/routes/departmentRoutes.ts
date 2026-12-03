import { Router } from 'express';
import { departmentController } from '../controllers/departmentController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';
import { getParam } from '../utils/params.js';
import {
  UserRole,
  createDepartmentSchema,
  createServiceSchema,
} from '@smart-queue/shared';

const router = Router();

// Customer/Kiosk catalog routes (publicly readable active departments & services)
router.get('/', (req, res, next) => departmentController.list(req, res, next));
router.get('/branch/:branchId', (req, res, next) => departmentController.list(req, res, next));
router.get('/services', (req, res, next) => departmentController.listServices(req, res, next));
router.get('/:departmentId/services', (req, res, next) => {
  req.query.departmentId = getParam(req.params.departmentId);
  return departmentController.listServices(req, res, next);
});

router.use(authenticate);

// Admin creation routes
router.post(
  '/',
  requireRole([UserRole.ADMIN, UserRole.SUPER_ADMIN]),
  validate(createDepartmentSchema),
  (req, res, next) => departmentController.create(req, res, next)
);

router.post(
  '/services',
  requireRole([UserRole.ADMIN, UserRole.SUPER_ADMIN]),
  validate(createServiceSchema),
  (req, res, next) => departmentController.createService(req, res, next)
);

export default router;
