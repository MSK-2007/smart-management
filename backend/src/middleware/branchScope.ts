import { Request, Response, NextFunction } from 'express';
import { UserRole } from '@smart-queue/shared';
import { AppError } from './errorHandler.js';

/**
 * Enforces branch-level authorization.
 * Org Admins and Super Admins have access to all branches within the organization.
 * Branch Managers and Staff are strictly restricted to their assigned branch.
 */
export function requireBranchAccess(
  branchIdExtractor: (req: Request) => string | undefined = (req) =>
    req.params.branchId || req.body.branchId || (req.query.branchId as string)
) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Unauthorized', 401));
      return;
    }

    // SUPER_ADMIN and ADMIN have access across branches of their organization
    if (req.user.role === UserRole.SUPER_ADMIN || req.user.role === UserRole.ADMIN) {
      next();
      return;
    }

    const targetBranchId = branchIdExtractor(req);
    if (!targetBranchId) {
      if (req.user.branch_id) {
        req.params.branchId = req.user.branch_id;
        next();
        return;
      }
      next(new AppError('Bad Request: Target branch ID is required', 400));
      return;
    }

    if (req.user.branch_id !== targetBranchId) {
      next(new AppError('Forbidden: Access denied to foreign branch', 403));
      return;
    }

    next();
  };
}
