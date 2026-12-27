import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Activity, ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { UserRole } from '@smart-queue/shared';
import { Button } from '../../components/ui/Button.js';
import { Input } from '../../components/ui/Input.js';
import { Alert } from '../../components/ui/Alert.js';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.js';

function isSafeRedirect(path: string | null): path is string {
  return Boolean(path && path.startsWith('/') && !path.startsWith('//'));
}

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rawRedirect = searchParams.get('redirect');
  const redirectTarget = isSafeRedirect(rawRedirect) ? rawRedirect : null;
  const isCustomerMode =
    searchParams.get('role') === 'customer' ||
    Boolean(redirectTarget?.startsWith('/customer'));

  useEffect(() => {
    if (redirectTarget) {
      sessionStorage.setItem('sq_post_auth_redirect', redirectTarget);
    }
  }, [redirectTarget]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const authedUser = await login(email, password);
      const savedRedirect = redirectTarget || sessionStorage.getItem('sq_post_auth_redirect');
      sessionStorage.removeItem('sq_post_auth_redirect');

      if (
        isSafeRedirect(savedRedirect) &&
        !(authedUser?.role === UserRole.CUSTOMER && savedRedirect.startsWith('/admin'))
      ) {
        navigate(savedRedirect, { replace: true });
      } else if (authedUser?.role === UserRole.CUSTOMER) {
        navigate('/customer', { replace: true });
      } else if (authedUser?.role === UserRole.STAFF) {
        navigate('/admin/staff-queue', { replace: true });
      } else {
        navigate('/admin/dashboard', { replace: true });
      }
    } catch (err: any) {
      const msg = err?.message || 'Unable to sign in. Please verify your email and password.';
      if (msg.toLowerCase().includes('email not confirmed') || msg.toLowerCase().includes('verify your email')) {
        const verifyUrl = redirectTarget
          ? `/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}&redirect=${encodeURIComponent(redirectTarget)}`
          : `/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`;
        navigate(verifyUrl, { replace: true });
        return;
      }
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-background">
      {/* Left Enterprise Context Panel */}
      <div className="hidden lg:flex lg:col-span-5 flex-col justify-between border-r border-border bg-slate-900 text-slate-100 p-10">
        <div>
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-white">
              <Activity className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold tracking-tight text-white">Smart Queue 2.0</span>
          </Link>

          <div className="mt-14 space-y-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-400">
              Unified Operations Access
            </p>
            <h2 className="text-2xl font-semibold tracking-tight text-white leading-snug">
              Sign in to manage queues, appointments, and live service counters.
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Your workspace is automatically routed by role—whether you are tracking a visit,
              operating a counter, or overseeing multi-branch throughput.
            </p>
          </div>

          <div className="mt-10 space-y-3 border-t border-slate-800 pt-6 text-xs text-slate-300">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Role-scoped access for Super Admins, Branch Managers, Staff &amp; Customers</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Real-time counter synchronization and atomic ticket locking</span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-blue-400 shrink-0" />
              <span>Tenant-isolated data protection backed by Supabase Auth</span>
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-400">
          Need a customer ticket without signing in first?{' '}
          <Link to="/customer" className="text-blue-400 hover:underline font-medium">
            Open Customer Portal
          </Link>
        </div>
      </div>

      {/* Right Sign In Form */}
      <div className="lg:col-span-7 flex flex-col items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center justify-between lg:hidden pb-2 border-b border-border">
            <Link to="/" className="inline-flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <Activity className="h-4 w-4" />
              </div>
              <span className="text-sm font-semibold text-foreground">Smart Queue 2.0</span>
            </Link>
            <Link to="/customer" className="text-xs font-medium text-primary hover:underline">
              Customer Portal
            </Link>
          </div>

          <Card>
            <CardHeader className="space-y-1 pb-4">
              <CardTitle className="text-lg font-semibold">
                {isCustomerMode ? 'Customer Login' : 'Sign in to your account'}
              </CardTitle>
              <CardDescription>
                {isCustomerMode
                  ? 'Sign in with your verified customer account to book and manage appointments'
                  : 'Enter your registered email address and password'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {error && <Alert variant="error" message={error} className="mb-4" />}

              <form onSubmit={handleSubmit} className="space-y-4">
                <Input
                  label="Email Address"
                  type="email"
                  placeholder="name@organization.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                />

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="login-password" className="text-xs font-medium text-foreground">
                      Password
                    </label>
                    <Link
                      to="/forgot-password"
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <Input
                    id="login-password"
                    type="password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                  />
                </div>

                <Button type="submit" className="w-full" size="lg" isLoading={isLoading}>
                  <span>Sign In</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              New to Smart Queue?{' '}
              <Link
                to={redirectTarget ? `/register?redirect=${encodeURIComponent(redirectTarget)}` : '/register'}
                className="font-medium text-primary hover:underline"
              >
                Create an account
              </Link>
            </span>
            <Link to="/register?mode=organization" className="hover:text-foreground transition-colors">
              Register an organization
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
