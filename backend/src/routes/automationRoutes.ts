import { Router } from 'express';
import { automationController } from '../controllers/automationController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { requireBranchAccess } from '../middleware/branchScope.js';
import { UserRole } from '@smart-queue/shared';

const router = Router();

// Vercel Cron scheduled sweep endpoint (authorized via CRON_SECRET Bearer token)
router.get('/cron', (req, res) => automationController.executeScheduledCron(req, res));

router.use(authenticate);
router.use(requireRole([UserRole.ADMIN, UserRole.BRANCH_MANAGER]));

router.post('/sweep', requireBranchAccess(), (req, res) => automationController.executeSweep(req, res));
router.get('/history', requireBranchAccess(), (req, res) => automationController.getHistory(req, res));

export default router;
