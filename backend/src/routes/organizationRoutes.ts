import { Router } from 'express';
import { organizationController } from '../controllers/organizationController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole, requireSuperAdmin } from '../middleware/rbac.js';
import { requireOrgAccess } from '../middleware/tenant.js';
import { validate } from '../middleware/validate.js';
import { UserRole, createOrganizationSchema, updateOrganizationSchema } from '@smart-queue/shared';
import { getParam } from '../utils/params.js';

const router = Router();

// Public/Customer catalog of active organizations and safe public details
router.get('/public', (req, res, next) => organizationController.listPublic(req, res, next));
router.get('/public/:id', (req, res, next) => organizationController.getPublicById(req, res, next));

router.use(authenticate);

router.get('/', (req, res, next) => organizationController.list(req, res, next));
router.get('/:id', requireOrgAccess((req) => getParam(req.params.id)), (req, res, next) => organizationController.getById(req, res, next));
router.post('/', requireSuperAdmin, validate(createOrganizationSchema), (req, res, next) => organizationController.create(req, res, next));
router.patch('/:id', requireOrgAccess((req) => getParam(req.params.id)), requireRole([UserRole.ADMIN, UserRole.SUPER_ADMIN]), validate(updateOrganizationSchema), (req, res, next) => organizationController.update(req, res, next));

export default router;
