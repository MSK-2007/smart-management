import { Request, Response, NextFunction } from 'express';
import { appointmentService } from '../services/appointmentService.js';
import { getParam } from '../utils/params.js';

export class AppointmentController {
  async getAvailableSlots(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const branchId = req.query.branchId as string;
      const serviceId = req.query.serviceId as string;
      const dateStr = req.query.date as string;

      if (!branchId || !serviceId || !dateStr) {
        res.status(400).json({
          success: false,
          error: 'branchId, serviceId, and date query parameters are required',
        });
        return;
      }

      const result = await appointmentService.getAvailableSlots(branchId, serviceId, dateStr);
      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async bookAppointment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const appointment = await appointmentService.bookAppointment(
        {
          ...req.body,
          userId: req.user?.id,
        },
        req.user
      );

      res.status(201).json({
        success: true,
        message: 'Appointment booked successfully',
        data: appointment,
      });
    } catch (error) {
      next(error);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) return;
      const appointment = await appointmentService.getAppointmentById(getParam(req.params.id), req.user);
      res.json({ success: true, data: appointment });
    } catch (error) {
      next(error);
    }
  }

  async reschedule(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) return;
      const appointment = await appointmentService.rescheduleAppointment(
        getParam(req.params.id),
        req.body,
        req.user
      );
      res.json({
        success: true,
        message: 'Appointment rescheduled successfully',
        data: appointment,
      });
    } catch (error) {
      next(error);
    }
  }

  async checkIn(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) return;
      const appointmentId = getParam(req.params.id) || req.body.appointmentId;
      const result = await appointmentService.checkInAppointment(appointmentId, req.user);

      res.json({
        success: true,
        message: `Appointment checked in. Token ${result.ticket.ticket_number} assigned.`,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async cancelAppointment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) return;
      const appointmentId = getParam(req.params.id);
      const reason = req.body.reason;

      const appointment = await appointmentService.cancelAppointment(appointmentId, req.user, reason);
      res.json({
        success: true,
        message: 'Appointment cancelled',
        data: appointment,
      });
    } catch (error) {
      next(error);
    }
  }

  async getMyAppointments(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) return;
      const appointments = await appointmentService.getCustomerAppointments(req.user.id);
      res.json({
        success: true,
        data: appointments,
      });
    } catch (error) {
      next(error);
    }
  }

  async getBranchAppointments(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const branchId = getParam(req.params.branchId);
      const date = typeof req.query.date === 'string' ? req.query.date : undefined;
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const serviceId = typeof req.query.serviceId === 'string' ? req.query.serviceId : undefined;

      const appointments = await appointmentService.getBranchAppointments(branchId, {
        date,
        status,
        serviceId,
      });
      res.json({ success: true, data: appointments });
    } catch (error) {
      next(error);
    }
  }

  async getConfig(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const config = await appointmentService.getAppointmentConfig(getParam(req.params.branchId));
      res.json({ success: true, data: config });
    } catch (error) {
      next(error);
    }
  }

  async updateConfig(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) return;
      const config = await appointmentService.updateAppointmentConfig(
        getParam(req.params.branchId),
        req.body,
        req.user
      );
      res.json({ success: true, data: config });
    } catch (error) {
      next(error);
    }
  }
}

export const appointmentController = new AppointmentController();
