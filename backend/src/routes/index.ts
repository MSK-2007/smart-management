import { Router } from 'express';
import authRoutes from './authRoutes.js';
import organizationRoutes from './organizationRoutes.js';
import branchRoutes from './branchRoutes.js';
import counterRoutes from './counterRoutes.js';
import staffRoutes from './staffRoutes.js';
import departmentRoutes from './departmentRoutes.js';
import systemRoutes from './systemRoutes.js';
import queueRoutes from './queueRoutes.js';
import appointmentRoutes from './appointmentRoutes.js';
import publicDisplayRoutes from './publicDisplayRoutes.js';
import intelligenceRoutes from './intelligenceRoutes.js';
import whatsappRoutes from './whatsappRoutes.js';
import ivrRoutes from './ivrRoutes.js';
import automationRoutes from './automationRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import platformRoutes from './platformRoutes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/organizations', organizationRoutes);
router.use('/branches', branchRoutes);
router.use('/counters', counterRoutes);
router.use('/staff', staffRoutes);
router.use('/departments', departmentRoutes);
router.use('/system', systemRoutes);
router.use('/queue', queueRoutes);
router.use('/appointments', appointmentRoutes);
router.use('/notifications', notificationRoutes);
router.use('/public/display', publicDisplayRoutes);
router.use('/intelligence', intelligenceRoutes);
router.use('/integrations/whatsapp', whatsappRoutes);
router.use('/integrations/ivr', ivrRoutes);
router.use('/automation', automationRoutes);
router.use('/platform', platformRoutes);

export default router;
