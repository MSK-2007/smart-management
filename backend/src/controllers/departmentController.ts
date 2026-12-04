import { Request, Response, NextFunction } from 'express';
import { UserRole } from '@smart-queue/shared';
import { departmentService } from '../services/departmentService.js';
import { AppError } from '../middleware/errorHandler.js';
import { getParam } from '../utils/params.js';

function assertOrgAndBranchScope(req: Request, organizationId: string, branchId?: string | null) {
  if (!req.user) throw new AppError('Authentication required', 401);
  if (req.user.role === UserRole.SUPER_ADMIN) return;
  if (req.user.organization_id !== organizationId) {
    throw new AppError('Access denied to resource outside your organization', 403);
  }
  if (
    req.user.role === UserRole.BRANCH_MANAGER &&
    branchId &&
    req.user.branch_id &&
    req.user.branch_id !== branchId
  ) {
    throw new AppError('Access denied to branch outside your assignment', 403);
  }
}

export class DepartmentController {
  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const branchId = getParam(req.params.branchId) || (req.query.branchId as string) || req.user?.branch_id;
      if (!branchId) {
        res.status(400).json({ success: false, error: 'Branch ID is required' });
        return;
      }
      const wantsInactive = req.query.includeInactive === 'true';
      const canSeeInactive =
        wantsInactive &&
        req.user &&
        [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.BRANCH_MANAGER, UserRole.STAFF].includes(req.user.role);

      const departments = await departmentService.listDepartments(branchId, Boolean(canSeeInactive));
      res.json({ success: true, data: departments });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      assertOrgAndBranchScope(req, req.body.organizationId, req.body.branchId);
      const department = await departmentService.createDepartment(req.body, req.user?.id);
      res.status(201).json({ success: true, data: department });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const deptId = getParam(req.params.id);
      const existing = await departmentService.getDepartmentById(deptId);
      assertOrgAndBranchScope(req, existing.organization_id, existing.branch_id);
      const updated = await departmentService.updateDepartment(deptId, req.body, req.user?.id);
      res.json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }

  async remove(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const deptId = getParam(req.params.id);
      const existing = await departmentService.getDepartmentById(deptId);
      assertOrgAndBranchScope(req, existing.organization_id, existing.branch_id);
      const result = await departmentService.deleteDepartment(deptId, req.user?.id);
      res.json({ success: true, message: 'Department deleted successfully', data: result });
    } catch (error) {
      next(error);
    }
  }

  async listServices(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const departmentId = req.query.departmentId as string | undefined;
      const organizationId = (req.query.organizationId as string | undefined) || req.user?.organization_id || undefined;
      const wantsInactive = req.query.includeInactive === 'true';
      const canSeeInactive =
        wantsInactive &&
        req.user &&
        [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.BRANCH_MANAGER, UserRole.STAFF].includes(req.user.role);

      const services = await departmentService.listServices(departmentId, organizationId, Boolean(canSeeInactive));
      res.json({ success: true, data: services });
    } catch (error) {
      next(error);
    }
  }

  async createService(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const dept = await departmentService.getDepartmentById(req.body.departmentId);
      assertOrgAndBranchScope(req, req.body.organizationId, dept.branch_id);
      const service = await departmentService.createService(req.body, req.user?.id);
      res.status(201).json({ success: true, data: service });
    } catch (error) {
      next(error);
    }
  }

  async updateService(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const serviceId = getParam(req.params.id);
      const existing = await departmentService.getServiceById(serviceId);
      const branchId = (existing as any).departments?.branch_id ?? null;
      assertOrgAndBranchScope(req, existing.organization_id, branchId);
      const updated = await departmentService.updateService(serviceId, req.body, req.user?.id);
      res.json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }

  async removeService(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const serviceId = getParam(req.params.id);
      const existing = await departmentService.getServiceById(serviceId);
      const branchId = (existing as any).departments?.branch_id ?? null;
      assertOrgAndBranchScope(req, existing.organization_id, branchId);
      const result = await departmentService.deleteService(serviceId, req.user?.id);
      res.json({ success: true, message: 'Service deleted successfully', data: result });
    } catch (error) {
      next(error);
    }
  }
}

export const departmentController = new DepartmentController();
