import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createApp } from './app.js';
import { UserRole } from '@smart-queue/shared';
import { requireRole } from './middleware/rbac.js';
import { requireOrgAccess } from './middleware/tenant.js';
import { requireBranchAccess } from './middleware/branchScope.js';

describe('Backend Architecture & Security Middleware', () => {
  it('should initialize Express app without runtime errors', () => {
    const app = createApp();
    assert.ok(app);
    assert.strictEqual(typeof app.listen, 'function');
  });

  describe('RBAC Middleware Enforcement', () => {
    it('should grant access to SUPER_ADMIN unconditionally', () => {
      const middleware = requireRole([UserRole.ADMIN]);
      let nextCalled = false;
      const req: any = {
        user: { role: UserRole.SUPER_ADMIN },
      };
      const res: any = {};
      const next = (err?: any) => {
        assert.strictEqual(err, undefined);
        nextCalled = true;
      };

      middleware(req, res, next);
      assert.strictEqual(nextCalled, true);
    });

    it('should allow user with exact required role', () => {
      const middleware = requireRole([UserRole.ADMIN, UserRole.BRANCH_MANAGER]);
      let nextCalled = false;
      const req: any = {
        user: { role: UserRole.BRANCH_MANAGER },
      };
      const res: any = {};
      const next = (err?: any) => {
        assert.strictEqual(err, undefined);
        nextCalled = true;
      };

      middleware(req, res, next);
      assert.strictEqual(nextCalled, true);
    });

    it('should forbid user with insufficient role', () => {
      const middleware = requireRole([UserRole.ADMIN]);
      let capturedError: any = null;
      const req: any = {
        user: { role: UserRole.STAFF },
      };
      const res: any = {};
      const next = (err?: any) => {
        capturedError = err;
      };

      middleware(req, res, next);
      assert.ok(capturedError);
      assert.strictEqual(capturedError.statusCode, 403);
    });
  });

  describe('Tenant Organization Isolation', () => {
    it('should allow access when requested organization matches authenticated user org', () => {
      const orgId = 'org-1234';
      const middleware = requireOrgAccess();
      let nextCalled = false;
      const req: any = {
        user: { organization_id: orgId, role: UserRole.ADMIN },
        params: { organizationId: orgId },
        body: {},
        query: {},
      };
      const res: any = {};
      const next = (err?: any) => {
        assert.strictEqual(err, undefined);
        nextCalled = true;
      };

      middleware(req, res, next);
      assert.strictEqual(nextCalled, true);
    });

    it('should block foreign organization access for regular tenant admins', () => {
      const middleware = requireOrgAccess();
      let capturedError: any = null;
      const req: any = {
        user: { organization_id: 'org-1111', role: UserRole.ADMIN },
        params: { organizationId: 'foreign-org-9999' },
        body: {},
        query: {},
      };
      const res: any = {};
      const next = (err?: any) => {
        capturedError = err;
      };

      middleware(req, res, next);
      assert.ok(capturedError);
      assert.strictEqual(capturedError.statusCode, 403);
    });

    it('should allow SUPER_ADMIN multi-tenant access to foreign organizations', () => {
      const middleware = requireOrgAccess();
      let nextCalled = false;
      const req: any = {
        user: { organization_id: null, role: UserRole.SUPER_ADMIN },
        params: { organizationId: 'any-org-uuid' },
        body: {},
        query: {},
      };
      const res: any = {};
      const next = (err?: any) => {
        assert.strictEqual(err, undefined);
        nextCalled = true;
      };

      middleware(req, res, next);
      assert.strictEqual(nextCalled, true);
    });
  });

  describe('Branch Scope Authorization', () => {
    it('should permit staff access to their assigned branch', () => {
      const branchId = 'branch-abc';
      const middleware = requireBranchAccess();
      let nextCalled = false;
      const req: any = {
        user: { branch_id: branchId, role: UserRole.STAFF },
        params: { branchId },
        body: {},
        query: {},
      };
      const res: any = {};
      const next = (err?: any) => {
        assert.strictEqual(err, undefined);
        nextCalled = true;
      };

      middleware(req, res, next);
      assert.strictEqual(nextCalled, true);
    });

    it('should forbid staff from accessing unauthorized branch', () => {
      const middleware = requireBranchAccess();
      let capturedError: any = null;
      const req: any = {
        user: { branch_id: 'branch-assigned', role: UserRole.STAFF },
        params: { branchId: 'branch-other' },
        body: {},
        query: {},
      };
      const res: any = {};
      const next = (err?: any) => {
        capturedError = err;
      };

      middleware(req, res, next);
      assert.ok(capturedError);
      assert.strictEqual(capturedError.statusCode, 403);
    });
  });
});
