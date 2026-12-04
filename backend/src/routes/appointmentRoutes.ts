import { Router } from 'express';
import { appointmentController } from '../controllers/appointmentController.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.js';
import { requireStaff, requireBranchManager } from '../middleware/rbac.js';
import { requireBranchAccess } from '../middleware/branchScope.js';
import { validateBody } from '../middleware/validate.js';
import { getParam } from '../utils/params.js';
import {
  createAppointmentSchema,
  cancelAppointmentSchema,
  rescheduleAppointmentSchema,
  appointmentConfigSchema,
} from '@smart-queue/shared';

const router = Router();

// 1. Get available slots for a branch & service
router.get('/slots', appointmentController.getAvailableSlots);

// 2. Book appointment (authenticated customer or guest)
router.post(
  '/',
  optionalAuthenticate,
  validateBody(createAppointmentSchema),
  appointmentController.bookAppointment
);

// 3. Get customer's appointments
router.get('/my', authenticate, appointmentController.getMyAppointments);

// 4. Admin / Staff branch appointment listing & schedule configuration
router.get(
  '/branch/:branchId',
  authenticate,
  requireStaff,
  requireBranchAccess((req) => getParam(req.params.branchId)),
  appointmentController.getBranchAppointments
);

router.get(
  '/config/:branchId',
  authenticate,
  requireBranchManager,
  requireBranchAccess((req) => getParam(req.params.branchId)),
  appointmentController.getConfig
);

router.put(
  '/config/:branchId',
  authenticate,
  requireBranchManager,
  requireBranchAccess((req) => getParam(req.params.branchId)),
  validateBody(appointmentConfigSchema),
  appointmentController.updateConfig
);

router.patch(
  '/config/:branchId',
  authenticate,
  requireBranchManager,
  requireBranchAccess((req) => getParam(req.params.branchId)),
  validateBody(appointmentConfigSchema),
  appointmentController.updateConfig
);

// 5. View appointment details (owner or authorized branch staff)
router.get('/:id', authenticate, appointmentController.getById);

// 6. Reschedule appointment (owner or authorized branch staff)
router.patch(
  '/:id/reschedule',
  authenticate,
  validateBody(rescheduleAppointmentSchema),
  appointmentController.reschedule
);

// 7. Check-in appointment to convert into active queue ticket
router.post('/:id/check-in', authenticate, requireStaff, appointmentController.checkIn);

// 8. Cancel appointment
router.post(
  '/:id/cancel',
  authenticate,
  validateBody(cancelAppointmentSchema),
  appointmentController.cancelAppointment
);

export default router;
