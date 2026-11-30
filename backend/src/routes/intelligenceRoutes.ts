import { Router } from 'express';
import { intelligenceController } from '../controllers/intelligenceController.js';
import { authenticate } from '../middleware/auth.js';
import { requireBranchManager, requireStaff } from '../middleware/rbac.js';

const router = Router();

// Overview (Crowd, Forecasts, Recommendations)
router.get('/overview/:branchId', authenticate, intelligenceController.getOverview);

// Waiting time prediction
router.get('/waiting-time', intelligenceController.getWaitingTime);

// Demand forecast
router.get('/forecast/:branchId', authenticate, intelligenceController.getDemandForecast);

// Crowd estimation
router.get('/crowd/:branchId', authenticate, intelligenceController.getCrowdEstimation);

// Counter recommendations
router.get('/recommendations/:branchId', authenticate, requireBranchManager, intelligenceController.getCounterRecommendations);
router.post('/recommendations/:id/approve', authenticate, requireBranchManager, intelligenceController.approveRecommendation);
router.post('/recommendations/:id/dismiss', authenticate, requireBranchManager, intelligenceController.dismissRecommendation);

// Appointment No-Show Risk Advisory
router.get('/no-show-risk/:appointmentId', authenticate, requireStaff, intelligenceController.getAppointmentRisk);

export default router;
