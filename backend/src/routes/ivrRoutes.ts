import { Router } from 'express';
import { ivrController } from '../controllers/ivrController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { UserRole } from '@smart-queue/shared';

const router = Router();

// Twilio Webhook Endpoints (Public for Twilio incoming calls)
router.all('/voice', (req, res) => ivrController.handleInboundCall(req, res));
router.all('/gather-language', (req, res) => ivrController.handleGatherLanguage(req, res));
router.all('/gather-token', (req, res) => ivrController.handleGatherToken(req, res));

// Authenticated Simulation and Configuration Endpoints
router.use(authenticate);

router.post('/simulate', (req, res) => ivrController.simulate(req, res));
router.post('/call', requireRole([UserRole.ADMIN, UserRole.BRANCH_MANAGER, UserRole.STAFF]), (req, res) =>
  ivrController.initiateOutboundCall(req, res)
);

// Settings require Admin or Branch Manager
router.get('/settings', requireRole([UserRole.ADMIN, UserRole.BRANCH_MANAGER]), (req, res) =>
  ivrController.getSettings(req, res)
);
router.put('/settings', requireRole([UserRole.ADMIN, UserRole.BRANCH_MANAGER]), (req, res) =>
  ivrController.updateSettings(req, res)
);

export default router;
