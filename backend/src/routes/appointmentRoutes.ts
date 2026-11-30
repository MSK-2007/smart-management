import { Router } from 'express';
import { appointmentController } from '../controllers/appointmentController.js';
import { authenticate } from '../middleware/auth.js';
import { requireStaff } from '../middleware/rbac.js';
import { validateBody } from '../middleware/validate.js';
import {
  createAppointmentSchema,
  cancelAppointmentSchema,
} from '@smart-queue/shared';

const router = Router();

// 1. Get available slots for a branch & service
router.get('/slots', appointmentController.getAvailableSlots);

// 2. Book appointment (authenticated customer or guest)
router.post(
  '/',
  validateBody(createAppointmentSchema),
  (req, res, next) => {
    if (req.headers.authorization) {
      authenticate(req, res, next);
    } else {
      next();
    }
  },
  appointmentController.bookAppointment
);

// 3. Get customer's appointments
router.get('/my', authenticate, appointmentController.getMyAppointments);

// 4. Check-in appointment to convert into active queue ticket
router.post('/:id/check-in', authenticate, requireStaff, appointmentController.checkIn);

// 5. Cancel appointment
router.post(
  '/:id/cancel',
  authenticate,
  validateBody(cancelAppointmentSchema),
  appointmentController.cancelAppointment
);

export default router;
