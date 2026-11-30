import { Router } from 'express';
import { automationController } from '../controllers/automationController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { UserRole } from '@smart-queue/shared';

const router = Router();

router.use(authenticate);
router.use(requireRole([UserRole.ADMIN, UserRole.BRANCH_MANAGER]));

router.post('/sweep', (req, res) => automationController.executeSweep(req, res));
router.get('/history', (req, res) => automationController.getHistory(req, res));

export default router;
