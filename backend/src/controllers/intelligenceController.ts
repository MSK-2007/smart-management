import { Request, Response, NextFunction } from 'express';
import { intelligenceService } from '../intelligence/intelligenceService.js';
import { analyticsService } from '../intelligence/analyticsService.js';
import {
  queueSimulatorEngine,
  queueSimulationInputSchema,
} from '../intelligence/queueSimulatorEngine.js';
import { getParam } from '../utils/params.js';
import { PriorityLevel } from '@smart-queue/shared';

export class IntelligenceController {
  async getOverview(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const branchId = getParam(req.params.branchId) || req.user?.branch_id || '';
      const orgId = req.user?.organization_id || undefined;

      const data = await intelligenceService.getBranchIntelligenceOverview(branchId, orgId);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async getWaitingTime(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const branchId = req.query.branchId as string;
      const serviceId = req.query.serviceId as string;
      const priority = (req.query.priority as PriorityLevel) || PriorityLevel.REGULAR;
      const ticketId = req.query.ticketId as string;

      if (!branchId || !serviceId) {
        res.status(400).json({ success: false, error: 'branchId and serviceId are required' });
        return;
      }

      const prediction = await intelligenceService.predictTicketWaitTime(branchId, serviceId, priority, ticketId);
      res.json({ success: true, data: prediction });
    } catch (error) {
      next(error);
    }
  }

  async getDemandForecast(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const branchId = getParam(req.params.branchId) || req.user?.branch_id || '';
      const orgId = req.user?.organization_id || undefined;

      const forecasts = await intelligenceService.forecastDemand(branchId, orgId);
      res.json({ success: true, data: forecasts });
    } catch (error) {
      next(error);
    }
  }

  async getCrowdEstimation(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const branchId = getParam(req.params.branchId) || req.user?.branch_id || '';
      const orgId = req.user?.organization_id || undefined;

      const crowd = await intelligenceService.estimateCrowd(branchId, orgId);
      res.json({ success: true, data: crowd });
    } catch (error) {
      next(error);
    }
  }

  async getCounterRecommendations(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const branchId = getParam(req.params.branchId) || req.user?.branch_id || '';
      const orgId = req.user?.organization_id || undefined;

      const recommendations = await intelligenceService.getCounterRecommendations(branchId, orgId);
      res.json({ success: true, data: recommendations });
    } catch (error) {
      next(error);
    }
  }

  async approveRecommendation(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) return;
      const id = getParam(req.params.id);

      const approved = await intelligenceService.approveRecommendation(id, req.user);
      res.json({
        success: true,
        message: 'Recommendation approved and executed successfully',
        data: approved,
      });
    } catch (error) {
      next(error);
    }
  }

  async dismissRecommendation(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) return;
      const id = getParam(req.params.id);

      const dismissed = await intelligenceService.dismissRecommendation(id, req.user);
      res.json({
        success: true,
        message: 'Recommendation dismissed',
        data: dismissed,
      });
    } catch (error) {
      next(error);
    }
  }

  async getAppointmentRisk(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const apptId = getParam(req.params.appointmentId);
      const orgId = req.user?.organization_id || undefined;

      const risk = await intelligenceService.evaluateAppointmentRisk(apptId, orgId);
      res.json({ success: true, data: risk });
    } catch (error) {
      next(error);
    }
  }

  async getBranchAnalytics(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) return;
      const branchId = getParam(req.params.branchId) || req.user.branch_id || '';
      const days = req.query.days ? parseInt(String(req.query.days), 10) || 30 : 30;
      const report = await analyticsService.getBranchAnalytics(branchId, req.user, days);
      res.json({ success: true, data: report });
    } catch (error) {
      next(error);
    }
  }

  async getBranchComparison(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) return;
      const organizationId = typeof req.query.organizationId === 'string' && req.query.organizationId ? req.query.organizationId : undefined;
      const days = req.query.days ? parseInt(String(req.query.days), 10) || 30 : 30;
      const rows = await analyticsService.getBranchComparison(req.user, organizationId, days);
      res.json({ success: true, data: rows });
    } catch (error) {
      next(error);
    }
  }

  async runSimulation(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = queueSimulationInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: 'Invalid simulation parameters',
          details: parsed.error.issues,
        });
        return;
      }

      const result = queueSimulatorEngine.runSimulation(parsed.data);
      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }
}

export const intelligenceController = new IntelligenceController();
