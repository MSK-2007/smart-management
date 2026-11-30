import { Router } from 'express';
import { whatsappController } from '../controllers/whatsappController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { UserRole } from '@smart-queue/shared';

const router = Router();

// Public webhook endpoints for Meta (no JWT)
router.get('/webhook', (req, res) => whatsappController.verifyWebhook(req, res));
router.post('/webhook', (req, res) => whatsappController.handleWebhook(req, res));

// Authenticated API endpoints
router.use(authenticate);

router.get('/templates', (req, res) => whatsappController.getTemplates(req, res));
router.post('/simulate', (req, res) => whatsappController.simulateSend(req, res));
router.post('/send', (req, res) => whatsappController.send(req, res));

// Settings require Admin or Branch Manager
router.get('/settings', requireRole([UserRole.ADMIN, UserRole.BRANCH_MANAGER]), (req, res) =>
  whatsappController.getSettings(req, res)
);
router.put('/settings', requireRole([UserRole.ADMIN, UserRole.BRANCH_MANAGER]), (req, res) =>
  whatsappController.updateSettings(req, res)
);

export default router;
