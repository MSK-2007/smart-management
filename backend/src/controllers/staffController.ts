import { Request, Response, NextFunction } from 'express';
import { UserRole } from '@smart-queue/shared';
import { staffService } from '../services/staffService.js';
import { AppError } from '../middleware/errorHandler.js';
import { getParam } from '../utils/params.js';

function assertStaffManageScope(req: Request, organizationId: string, branchId?: string | null) {
  if (!req.user) throw new AppError('Authentication required', 401);
  if (req.user.role === UserRole.SUPER_ADMIN) return;
  if (req.user.organization_id !== organizationId) {
    throw new AppError('Access denied to staff outside your organization', 403);
  }
  if (
    req.user.role === UserRole.BRANCH_MANAGER &&
    branchId &&
    req.user.branch_id &&
    req.user.branch_id !== branchId
  ) {
    throw new AppError('Access denied to staff outside your assigned branch', 403);
  }
}

export class StaffController {
  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const orgId = getParam(req.params.organizationId) || req.user?.organization_id;
      if (!orgId) {
        res.status(400).json({ success: false, error: 'Organization ID is required' });
        return;
      }

      let branchId = req.query.branchId as string | undefined;
      if (req.user?.role === UserRole.BRANCH_MANAGER && req.user.branch_id) {
        branchId = req.user.branch_id;
      }

      const staffList = await staffService.listStaff(orgId, branchId);
      if (req.user?.role === UserRole.STAFF) {
        res.json({
          success: true,
          data: staffList.filter((s: any) => s.user_id === req.user?.id),
        });
        return;
      }

      res.json({ success: true, data: staffList });
    } catch (error) {
      next(error);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const staff = await staffService.getStaffById(getParam(req.params.id));
      assertStaffManageScope(req, staff.organization_id, staff.branch_id);
      if (req.user?.role === UserRole.STAFF && staff.user_id !== req.user.id) {
        throw new AppError('Staff members can only view their own record', 403);
      }
      res.json({ success: true, data: staff });
    } catch (error) {
      next(error);
    }
  }

  async addStaff(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      assertStaffManageScope(req, req.body.organizationId, req.body.branchId);
      if (
        req.user?.role === UserRole.BRANCH_MANAGER &&
        req.body.role !== UserRole.STAFF
      ) {
        throw new AppError('Branch managers can only create STAFF accounts', 403);
      }
      const staff = await staffService.addStaff(req.body, req.user?.id);
      res.status(201).json({ success: true, data: staff });
    } catch (error) {
      next(error);
    }
  }

  async updateStaff(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const staffId = getParam(req.params.id);
      const existing = await staffService.getStaffById(staffId);
      assertStaffManageScope(req, existing.organization_id, existing.branch_id);

      if (
        req.user?.role === UserRole.BRANCH_MANAGER &&
        req.body.role &&
        req.body.role !== UserRole.STAFF
      ) {
        throw new AppError('Branch managers cannot escalate staff roles', 403);
      }

      const staff = await staffService.updateStaff(staffId, req.body, req.user?.id);
      res.json({ success: true, data: staff });
    } catch (error) {
      next(error);
    }
  }

  async assignToCounter(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { staffId, counterId } = req.body;
      const existing = await staffService.getStaffById(staffId);
      assertStaffManageScope(req, existing.organization_id, existing.branch_id);
      const assignment = await staffService.assignToCounter(staffId, counterId, req.user?.id);
      res.json({
        success: true,
        message: 'Staff member successfully assigned to counter',
        data: assignment,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const staffController = new StaffController();
