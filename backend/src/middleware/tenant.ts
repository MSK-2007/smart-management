import { Request, Response, NextFunction } from 'express';
import { UserRole } from '@smart-queue/shared';
import { AppError } from './errorHandler.js';

/**
 * Enforces organization-level isolation.
 * Verifies that the requested organizationId matches the authenticated user's organization,
 * or allows SUPER_ADMIN system-wide access.
 */
export function requireOrgAccess(
  orgIdExtractor: (req: Request) => string | undefined = (req) =>
    req.params.organizationId || req.body.organizationId || (req.query.organizationId as string)
) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Unauthorized', 401));
      return;
    }

    // SUPER_ADMIN has global multi-tenant access
    if (req.user.role === UserRole.SUPER_ADMIN) {
      next();
      return;
    }

    const targetOrgId = orgIdExtractor(req);
    if (!targetOrgId) {
      // If target org is not explicitly specified, inject user's own organization
      if (req.user.organization_id) {
        req.params.organizationId = req.user.organization_id;
        next();
        return;
      }
      next(new AppError('Bad Request: Target organization ID is required', 400));
      return;
    }

    if (req.user.organization_id !== targetOrgId) {
      next(new AppError('Forbidden: Access denied to foreign organization', 403));
      return;
    }

    next();
  };
}
