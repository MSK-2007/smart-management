import { Router } from 'express';
import { intelligenceController } from '../controllers/intelligenceController.js';
import { authenticate } from '../middleware/auth.js';
import { requireBranchManager, requireStaff } from '../middleware/rbac.js';
import { requireBranchAccess } from '../middleware/branchScope.js';
import { getParam } from '../utils/params.js';

const router = Router();

// Overview (Crowd, Forecasts, Recommendations)
router.get('/overview/:branchId', authenticate, requireStaff, requireBranchAccess((req) => getParam(req.params.branchId)), intelligenceController.getOverview);

// Waiting time prediction (public/customer-accessible for wait estimation)
router.get('/waiting-time', intelligenceController.getWaitingTime);

// Demand forecast
router.get('/forecast/:branchId', authenticate, requireStaff, requireBranchAccess((req) => getParam(req.params.branchId)), intelligenceController.getDemandForecast);

// Crowd estimation
router.get('/crowd/:branchId', authenticate, requireStaff, requireBranchAccess((req) => getParam(req.params.branchId)), intelligenceController.getCrowdEstimation);

// Counter recommendations
router.get('/recommendations/:branchId', authenticate, requireBranchManager, requireBranchAccess((req) => getParam(req.params.branchId)), intelligenceController.getCounterRecommendations);
router.post('/recommendations/:id/approve', authenticate, requireBranchManager, intelligenceController.approveRecommendation);
router.post('/recommendations/:id/dismiss', authenticate, requireBranchManager, intelligenceController.dismissRecommendation);

// Appointment No-Show Risk Advisory
router.get('/no-show-risk/:appointmentId', authenticate, requireStaff, intelligenceController.getAppointmentRisk);

// Real Queue, Peak-Hour, Duration, No-Show & Branch Comparison Analytics
router.get(
  '/analytics/:branchId',
  authenticate,
  requireStaff,
  requireBranchAccess((req) => getParam(req.params.branchId)),
  intelligenceController.getBranchAnalytics
);

router.get(
  '/branch-comparison',
  authenticate,
  requireStaff,
  intelligenceController.getBranchComparison
);

// Queue What-If Simulator (Never modifies production queue records)
router.post(
  '/simulate',
  authenticate,
  requireBranchManager,
  intelligenceController.runSimulation
);

export default router;
