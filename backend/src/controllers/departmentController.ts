import { Request, Response, NextFunction } from 'express';
import { departmentService } from '../services/departmentService.js';
import { getParam } from '../utils/params.js';

export class DepartmentController {
  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const branchId = getParam(req.params.branchId) || (req.query.branchId as string) || req.user?.branch_id;
      if (!branchId) {
        res.status(400).json({ success: false, error: 'Branch ID is required' });
        return;
      }
      const departments = await departmentService.listDepartments(branchId);
      res.json({ success: true, data: departments });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const department = await departmentService.createDepartment(req.body);
      res.status(201).json({ success: true, data: department });
    } catch (error) {
      next(error);
    }
  }

  async listServices(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const departmentId = req.query.departmentId as string | undefined;
      const organizationId = (req.query.organizationId as string | undefined) || req.user?.organization_id || undefined;
      const services = await departmentService.listServices(departmentId, organizationId);
      res.json({ success: true, data: services });
    } catch (error) {
      next(error);
    }
  }

  async createService(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const service = await departmentService.createService(req.body);
      res.status(201).json({ success: true, data: service });
    } catch (error) {
      next(error);
    }
  }
}

export const departmentController = new DepartmentController();
