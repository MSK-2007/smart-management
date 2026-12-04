import { Request, Response, NextFunction } from 'express';
import { UserRole } from '@smart-queue/shared';
import { AppError } from './errorHandler.js';
import { getSupabaseAdmin } from '../config/supabase.js';

/**
 * Enforces branch-level authorization.
 * - SUPER_ADMIN: access across all branches and organizations.
 * - ADMIN: access to branches belonging to their own organization.
 * - BRANCH_MANAGER / STAFF: strictly restricted to their assigned branch.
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

    if (req.user.role === UserRole.SUPER_ADMIN) {
      next();
      return;
    }

    const targetBranchId = branchIdExtractor(req);

    if (req.user.role === UserRole.ADMIN) {
      if (!targetBranchId) {
        next();
        return;
      }
      getSupabaseAdmin()
        .from('branches')
        .select('organization_id')
        .eq('id', targetBranchId)
        .maybeSingle()
        .then(
          ({ data, error }) => {
            if (error || !data) {
              next(new AppError('Branch not found', 404));
              return;
            }
            if (data.organization_id !== req.user?.organization_id) {
              next(new AppError('Forbidden: Access denied to foreign organization branch', 403));
              return;
            }
            next();
          },
          () => next(new AppError('Failed to verify branch ownership', 500))
        );
      return;
    }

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
