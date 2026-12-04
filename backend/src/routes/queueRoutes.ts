import { Router } from 'express';
import { queueController } from '../controllers/queueController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole, requireStaff, requireBranchManager } from '../middleware/rbac.js';
import { requireBranchAccess } from '../middleware/branchScope.js';
import { getParam } from '../utils/params.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import {
  createTicketSchema,
  callNextSchema,
  ticketActionSchema,
  changePrioritySchema,
  transferTicketSchema,
  queueFilterSchema,
  UserRole,
} from '@smart-queue/shared';

const router = Router();

// ==============================================================================
// CUSTOMER & WALK-IN QUEUE ROUTES
// ==============================================================================

// Authenticated customer's own tickets
router.get('/my-tickets', authenticate, queueController.getMyTickets);

// Generate token (Optional authentication: logged-in customer or guest walk-in)
router.post(
  '/tickets',
  validateBody(createTicketSchema),
  (req, res, next) => {
    // Optional auth check: if token present, parse; otherwise allow walk-in
    if (req.headers.authorization) {
      authenticate(req, res, next);
    } else {
      next();
    }
  },
  queueController.generateToken
);

// Ticket details & queue position (populates req.user if authenticated)
router.get(
  '/tickets/:id',
  (req, res, next) => {
    if (req.headers.authorization) {
      authenticate(req, res, next);
    } else {
      next();
    }
  },
  queueController.getTicketDetails
);

// Ticket audit history (populates req.user if authenticated)
router.get(
  '/tickets/:id/events',
  (req, res, next) => {
    if (req.headers.authorization) {
      authenticate(req, res, next);
    } else {
      next();
    }
  },
  queueController.getTicketEvents
);

// Cancel ticket (Customer can cancel own, Staff/Admin can cancel any)
router.post(
  '/tickets/:id/cancel',
  authenticate,
  validateBody(ticketActionSchema),
  queueController.cancelTicket
);

// Active queue list (filtered, staff/manager/admin only, scoped to branch)
router.get(
  '/active/:branchId',
  authenticate,
  requireStaff,
  requireBranchAccess((req) => getParam(req.params.branchId)),
  validateQuery(queueFilterSchema),
  queueController.getActiveQueue
);

// Branch queue overview stats (staff/manager/admin only, scoped to branch)
router.get(
  '/stats/:branchId',
  authenticate,
  requireStaff,
  requireBranchAccess((req) => getParam(req.params.branchId)),
  queueController.getQueueStats
);

// ==============================================================================
// STAFF OPERATIONAL QUEUE ROUTES
// ==============================================================================

router.post(
  '/staff/call-next',
  authenticate,
  requireStaff,
  validateBody(callNextSchema),
  queueController.callNext
);

router.post(
  '/staff/tickets/:id/recall',
  authenticate,
  requireStaff,
  validateBody(ticketActionSchema),
  queueController.recall
);

router.post(
  '/staff/tickets/:id/start',
  authenticate,
  requireStaff,
  validateBody(ticketActionSchema),
  queueController.startService
);

router.post(
  '/staff/tickets/:id/complete',
  authenticate,
  requireStaff,
  validateBody(ticketActionSchema),
  queueController.completeService
);

router.post(
  '/staff/tickets/:id/no-show',
  authenticate,
  requireStaff,
  validateBody(ticketActionSchema),
  queueController.markNoShow
);

router.post(
  '/staff/tickets/:id/hold',
  authenticate,
  requireStaff,
  validateBody(ticketActionSchema),
  queueController.holdTicket
);

router.post(
  '/staff/tickets/:id/resume',
  authenticate,
  requireStaff,
  queueController.resumeTicket
);

router.post(
  '/staff/tickets/:id/transfer',
  authenticate,
  requireStaff,
  validateBody(transferTicketSchema),
  queueController.transferTicket
);

// ==============================================================================
// ADMIN CONTROL ROOM ROUTES
// ==============================================================================

router.patch(
  '/admin/tickets/:id/priority',
  authenticate,
  requireBranchManager,
  validateBody(changePrioritySchema),
  queueController.changePriority
);

export default router;
