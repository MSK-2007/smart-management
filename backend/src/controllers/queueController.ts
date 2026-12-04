import { Request, Response, NextFunction } from 'express';
import { queueEngine } from '../services/queueEngine.js';
import { getParam } from '../utils/params.js';
import { ApiResponse, UserRole } from '@smart-queue/shared';

export class QueueController {
  async getMyTickets(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, error: 'Authentication required' });
        return;
      }
      const tickets = await queueEngine.getCustomerTickets(req.user.id);
      res.json({ success: true, data: tickets });
    } catch (error) {
      next(error);
    }
  }

  async generateToken(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const ticket = await queueEngine.generateToken(
        {
          ...req.body,
          userId: req.user?.id,
        },
        req.user
      );

      const response: ApiResponse = {
        success: true,
        message: 'Queue token generated successfully',
        data: ticket,
      };
      res.status(201).json(response);
    } catch (error) {
      next(error);
    }
  }

  async getActiveQueue(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const branchId = getParam(req.params.branchId) || (req.query.branchId as string) || req.user?.branch_id || '';
      const filter = {
        departmentId: req.query.departmentId as string,
        serviceId: req.query.serviceId as string,
        status: req.query.status as any,
        priority: req.query.priority as any,
        search: req.query.search as string,
        page: req.query.page ? parseInt(req.query.page as string, 10) : 1,
        pageSize: req.query.pageSize ? parseInt(req.query.pageSize as string, 10) : 50,
      };

      const result = await queueEngine.getActiveQueue(branchId, filter);
      const response: ApiResponse = {
        success: true,
        data: result,
      };
      res.json(response);
    } catch (error) {
      next(error);
    }
  }

  async callNext(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) return;
      const counterId = req.body.counterId;
      const staffId = req.user.id; // User profile/staff id

      const ticket = await queueEngine.callNextTicket(counterId, staffId, req.user);
      const response: ApiResponse = {
        success: true,
        message: ticket ? `Token ${ticket.ticket_number} called` : 'No customers waiting in queue',
        data: ticket,
      };
      res.json(response);
    } catch (error) {
      next(error);
    }
  }

  async recall(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) return;
      const ticketId = getParam(req.params.id);
      const counterId = req.body.counterId;

      const ticket = await queueEngine.recallTicket(ticketId, counterId, req.user);
      res.json({
        success: true,
        message: `Token ${ticket.ticket_number} recalled`,
        data: ticket,
      });
    } catch (error) {
      next(error);
    }
  }

  async startService(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) return;
      const ticketId = getParam(req.params.id);
      const counterId = req.body.counterId;

      const ticket = await queueEngine.startService(ticketId, counterId, req.user);
      res.json({
        success: true,
        message: `Service started for token ${ticket.ticket_number}`,
        data: ticket,
      });
    } catch (error) {
      next(error);
    }
  }

  async completeService(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) return;
      const ticketId = getParam(req.params.id);
      const counterId = req.body.counterId;
      const notes = req.body.notes;

      const ticket = await queueEngine.completeService(ticketId, counterId, req.user, notes);
      res.json({
        success: true,
        message: `Token ${ticket.ticket_number} completed`,
        data: ticket,
      });
    } catch (error) {
      next(error);
    }
  }

  async markNoShow(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) return;
      const ticketId = getParam(req.params.id);
      const counterId = req.body.counterId;

      const ticket = await queueEngine.markNoShow(ticketId, counterId, req.user);
      res.json({
        success: true,
        message: `Token ${ticket.ticket_number} marked as no-show`,
        data: ticket,
      });
    } catch (error) {
      next(error);
    }
  }

  async holdTicket(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) return;
      const ticketId = getParam(req.params.id);
      const counterId = req.body.counterId;
      const reason = req.body.reason || req.body.notes;

      const ticket = await queueEngine.holdTicket(ticketId, counterId, req.user, reason);
      res.json({
        success: true,
        message: `Token ${ticket.ticket_number} placed on hold`,
        data: ticket,
      });
    } catch (error) {
      next(error);
    }
  }

  async resumeTicket(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) return;
      const ticketId = getParam(req.params.id);

      const ticket = await queueEngine.resumeTicket(ticketId, req.user);
      res.json({
        success: true,
        message: `Token ${ticket.ticket_number} returned to waiting queue`,
        data: ticket,
      });
    } catch (error) {
      next(error);
    }
  }

  async transferTicket(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) return;
      const ticketId = getParam(req.params.id);
      const { targetDepartmentId, targetServiceId, reason } = req.body;

      const ticket = await queueEngine.transferTicket(ticketId, targetDepartmentId, targetServiceId, req.user, reason);
      res.json({
        success: true,
        message: `Token ${ticket.ticket_number} transferred successfully`,
        data: ticket,
      });
    } catch (error) {
      next(error);
    }
  }

  async cancelTicket(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) return;
      const ticketId = getParam(req.params.id);
      const reason = req.body.reason;

      const ticket = await queueEngine.cancelTicket(ticketId, req.user, reason);
      res.json({
        success: true,
        message: `Token ${ticket.ticket_number} cancelled`,
        data: ticket,
      });
    } catch (error) {
      next(error);
    }
  }

  async changePriority(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) return;
      const ticketId = getParam(req.params.id);
      const { priorityLevel, reason } = req.body;

      const ticket = await queueEngine.changePriority(ticketId, priorityLevel, req.user, reason);
      res.json({
        success: true,
        message: `Priority updated to ${priorityLevel}`,
        data: ticket,
      });
    } catch (error) {
      next(error);
    }
  }

  async getTicketDetails(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const ticketId = getParam(req.params.id);
      const ticket = await queueEngine.getTicketDetails(ticketId, req.user);
      res.json({
        success: true,
        data: ticket,
      });
    } catch (error) {
      next(error);
    }
  }

  async getTicketEvents(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const ticketId = getParam(req.params.id);
      const events = await queueEngine.getTicketEvents(ticketId, req.user);
      res.json({
        success: true,
        data: events,
      });
    } catch (error) {
      next(error);
    }
  }

  async getQueueStats(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const branchId = getParam(req.params.branchId) || (req.query.branchId as string) || req.user?.branch_id || '';
      const stats = await queueEngine.getQueueStats(branchId);
      res.json({
        success: true,
        data: stats,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const queueController = new QueueController();
