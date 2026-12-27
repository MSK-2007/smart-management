import React from 'react';
import { Navigate, Outlet, Link, useLocation } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { UserRole } from '@smart-queue/shared';
import { Button } from '../ui/Button.js';

interface ProtectedRouteProps {
  allowedRoles?: UserRole[];
}

export function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { user, isAuthenticated, isLoading, unverifiedEmail, hasRole } = useAuth();
  const location = useLocation();
  const intendedPath = `${location.pathname}${location.search}`;

  if (isLoading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-xs font-medium text-muted-foreground">
            Verifying session...
          </p>
        </div>
      </div>
    );
  }

  if (unverifiedEmail) {
    if (intendedPath && intendedPath !== '/') {
      sessionStorage.setItem('sq_post_auth_redirect', intendedPath);
    }
    return (
      <Navigate
        to={`/verify-email?email=${encodeURIComponent(unverifiedEmail)}&redirect=${encodeURIComponent(intendedPath)}`}
        replace
      />
    );
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to={`/login?redirect=${encodeURIComponent(intendedPath)}`}
        replace
      />
    );
  }

  if (allowedRoles && !hasRole(allowedRoles)) {
    const fallbackRoute =
      user?.role === UserRole.CUSTOMER
        ? '/customer'
        : user?.role === UserRole.STAFF
        ? '/admin/staff-queue'
        : '/admin/dashboard';

    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background p-6">
        <div className="w-full max-w-md rounded-lg border border-border bg-card p-6 text-center shadow-sm space-y-4">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-semibold text-foreground">Access Restricted</h2>
            <p className="text-sm text-muted-foreground">
              Your account role ({user?.role?.replace('_', ' ').toLowerCase()}) does not have permission to access this workspace.
            </p>
          </div>
          <Link to={fallbackRoute} className="inline-block">
            <Button variant="outline" size="sm">
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Return to Authorized Portal
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return <Outlet />;
}
