import { Request, Response, NextFunction } from 'express';
import { UserRole } from '@smart-queue/shared';
import { AppError } from './errorHandler.js';

export function requireRole(allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Unauthorized: Authentication required', 401));
      return;
    }

    // SUPER_ADMIN has system-wide override privileges
    if (req.user.role === UserRole.SUPER_ADMIN) {
      next();
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          `Forbidden: Insufficient privileges. Required: [${allowedRoles.join(', ')}], Current: ${req.user.role}`,
          403
        )
      );
      return;
    }

    next();
  };
}

export const requireSuperAdmin = requireRole([UserRole.SUPER_ADMIN]);
export const requireAdmin = requireRole([UserRole.ADMIN]);
export const requireBranchManager = requireRole([UserRole.ADMIN, UserRole.BRANCH_MANAGER]);
export const requireStaff = requireRole([UserRole.ADMIN, UserRole.BRANCH_MANAGER, UserRole.STAFF]);
