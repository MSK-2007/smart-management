import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Activity, ArrowRight, User, Building2, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { UserRole } from '@smart-queue/shared';
import { Button } from '../../components/ui/Button.js';
import { Input } from '../../components/ui/Input.js';
import { Select } from '../../components/ui/Select.js';
import { Alert } from '../../components/ui/Alert.js';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.js';
import { cn } from '../../lib/utils.js';

type AccountMode = 'customer' | 'organization';
type OrgType = 'HOSPITAL' | 'CLINIC' | 'BANK' | 'GOVERNMENT' | 'RETAIL' | 'OTHER';

export function RegisterPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { register } = useAuth();

  const initialMode: AccountMode =
    searchParams.get('mode') === 'organization' ? 'organization' : 'customer';
  const rawRedirect = searchParams.get('redirect');
  const redirectTarget =
    rawRedirect && rawRedirect.startsWith('/') && !rawRedirect.startsWith('//')
      ? rawRedirect
      : null;

  React.useEffect(() => {
    if (redirectTarget) {
      sessionStorage.setItem('sq_post_auth_redirect', redirectTarget);
    }
  }, [redirectTarget]);
  const [mode, setMode] = useState<AccountMode>(initialMode);
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    password: '',
    organizationName: '',
    organizationType: 'HOSPITAL' as OrgType,
    website: '',
    branchName: '',
    branchAddress: '',
    branchCity: '',
    branchState: '',
    branchPostalCode: '',
  });

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const pwd = formData.password;
    if (
      pwd.length < 8 ||
      !/[A-Z]/.test(pwd) ||
      !/[0-9]/.test(pwd) ||
      !/[^A-Za-z0-9]/.test(pwd)
    ) {
      setError('Password must be 8+ characters and include an uppercase letter, number, and special character.');
      return;
    }

    if (mode === 'organization' && !formData.organizationName.trim()) {
      setError('Organization or hospital name is required.');
      return;
    }

    setIsLoading(true);
    try {
      const payload =
        mode === 'organization'
          ? {
              firstName: formData.firstName.trim(),
              lastName: formData.lastName.trim(),
              email: formData.email.trim(),
              phone: formData.phone.trim() || null,
              password: formData.password,
              organizationName: formData.organizationName.trim(),
              organizationType: formData.organizationType,
              website: formData.website.trim() || null,
              branchName: formData.branchName.trim() || 'Main Branch',
              branchAddress: formData.branchAddress.trim() || undefined,
              branchCity: formData.branchCity.trim() || undefined,
              branchState: formData.branchState.trim() || undefined,
              branchPostalCode: formData.branchPostalCode.trim() || undefined,
            }
          : {
              firstName: formData.firstName.trim(),
              lastName: formData.lastName.trim(),
              email: formData.email.trim(),
              phone: formData.phone.trim() || null,
              password: formData.password,
            };

      const result = await register(payload);
      if (result.needsEmailVerification) {
        setSuccessMsg(`Verification email sent to ${result.email}. Redirecting...`);
        const verifyUrl = redirectTarget
          ? `/verify-email?email=${encodeURIComponent(result.email)}&redirect=${encodeURIComponent(redirectTarget)}`
          : `/verify-email?email=${encodeURIComponent(result.email)}`;
        navigate(verifyUrl, { replace: true });
        return;
      }

      setSuccessMsg('Account created successfully. Redirecting...');
      const authedUser = result.user;
      const savedRedirect = redirectTarget || sessionStorage.getItem('sq_post_auth_redirect');
      sessionStorage.removeItem('sq_post_auth_redirect');
      if (
        savedRedirect &&
        savedRedirect.startsWith('/') &&
        !savedRedirect.startsWith('//') &&
        !(authedUser?.role === UserRole.CUSTOMER && savedRedirect.startsWith('/admin'))
      ) {
        navigate(savedRedirect, { replace: true });
      } else if (authedUser?.role === UserRole.CUSTOMER) {
        navigate('/customer', { replace: true });
      } else {
        navigate('/admin/dashboard', { replace: true });
      }
    } catch (err: any) {
      setError(err?.message || 'Registration failed. Please verify your details.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-background">
      {/* Left Context Panel */}
      <div className="hidden lg:flex lg:col-span-4 flex-col justify-between border-r border-border bg-slate-900 text-slate-100 p-10">
        <div>
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-white">
              <Activity className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold tracking-tight text-white">Smart Queue 2.0</span>
          </Link>

          <div className="mt-14 space-y-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-400">
              {mode === 'customer' ? 'Visitor & Patient Onboarding' : 'Organization Provisioning'}
            </p>
            <h2 className="text-2xl font-semibold tracking-tight text-white leading-snug">
              {mode === 'customer'
                ? 'Book appointments and track your live queue turn.'
                : 'Launch your hospital or service center workspace.'}
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              {mode === 'customer'
                ? 'Create a customer account to manage walk-in tickets, appointment bookings, and instant notifications.'
                : 'Provision an isolated tenant organization, initial branch, and primary administrator account in one step.'}
            </p>
          </div>

          <div className="mt-10 space-y-3 border-t border-slate-800 pt-6 text-xs text-slate-300">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Instant access with Supabase Authentication</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Strict tenant isolation and role permissions</span>
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-400">
          Already registered?{' '}
          <Link to="/login" className="text-blue-400 hover:underline font-medium">
            Sign in here
          </Link>
        </div>
      </div>

      {/* Right Form */}
      <div className="lg:col-span-8 flex flex-col items-center justify-center px-4 py-8 sm:px-6">
        <div className={cn('w-full space-y-5', mode === 'organization' ? 'max-w-2xl' : 'max-w-md')}>
          <div className="flex items-center justify-between lg:hidden pb-2 border-b border-border">
            <Link to="/" className="inline-flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <Activity className="h-4 w-4" />
              </div>
              <span className="text-sm font-semibold text-foreground">Smart Queue 2.0</span>
            </Link>
            <Link to="/login" className="text-xs font-medium text-primary hover:underline">
              Sign In
            </Link>
          </div>

          <Card>
            <CardHeader className="space-y-3 pb-4">
              <div className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1 border border-border">
                <button
                  type="button"
                  onClick={() => {
                    setMode('customer');
                    setError(null);
                  }}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded py-1.5 text-xs font-medium transition-colors',
                    mode === 'customer'
                      ? 'bg-card text-foreground shadow-xs border border-border/60'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <User className="h-3.5 w-3.5" />
                  Customer
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('organization');
                    setError(null);
                  }}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded py-1.5 text-xs font-medium transition-colors',
                    mode === 'organization'
                      ? 'bg-card text-foreground shadow-xs border border-border/60'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Building2 className="h-3.5 w-3.5" />
                  Organization
                </button>
              </div>
              <div>
                <CardTitle className="text-base font-semibold">
                  {mode === 'customer' ? 'Customer Registration' : 'Organization Onboarding'}
                </CardTitle>
                <CardDescription className="text-xs mt-0.5">
                  {mode === 'customer'
                    ? 'Join queues, book appointments, and track live ticket status'
                    : 'Create your organization workspace, initial branch, and administrator account'}
                </CardDescription>
              </div>
            </CardHeader>

            <CardContent>
              {error && <Alert variant="error" message={error} className="mb-4" />}
              {successMsg && <Alert variant="success" message={successMsg} className="mb-4" />}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'organization' && (
                  <div className="space-y-3 rounded-md border border-border bg-muted/40 p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Organization &amp; Initial Branch
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Input
                        label="Organization / Hospital Name"
                        placeholder="City Medical Center"
                        value={formData.organizationName}
                        onChange={(e) => setFormData({ ...formData, organizationName: e.target.value })}
                        required
                      />
                      <Select
                        label="Organization Type"
                        value={formData.organizationType}
                        onChange={(e) => setFormData({ ...formData, organizationType: e.target.value as OrgType })}
                        options={[
                          { label: 'Hospital / Medical Center', value: 'HOSPITAL' },
                          { label: 'Clinic / Diagnostics', value: 'CLINIC' },
                          { label: 'Bank / Financial Services', value: 'BANK' },
                          { label: 'Government / Civic Center', value: 'GOVERNMENT' },
                          { label: 'Retail / Service Desk', value: 'RETAIL' },
                          { label: 'Other', value: 'OTHER' },
                        ]}
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Input
                        label="Initial Branch Name"
                        placeholder="Main Campus Branch"
                        value={formData.branchName}
                        onChange={(e) => setFormData({ ...formData, branchName: e.target.value })}
                        required
                      />
                      <Input
                        label="Website (Optional)"
                        type="url"
                        placeholder="https://hospital.example.com"
                        value={formData.website}
                        onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <Input
                        label="Branch Address"
                        placeholder="101 Main Road"
                        value={formData.branchAddress}
                        onChange={(e) => setFormData({ ...formData, branchAddress: e.target.value })}
                        required
                      />
                      <Input
                        label="City"
                        placeholder="Bengaluru"
                        value={formData.branchCity}
                        onChange={(e) => setFormData({ ...formData, branchCity: e.target.value })}
                        required
                      />
                      <Input
                        label="Postal Code"
                        placeholder="560001"
                        value={formData.branchPostalCode}
                        onChange={(e) => setFormData({ ...formData, branchPostalCode: e.target.value })}
                        required
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  {mode === 'organization' && (
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Administrator Account
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input
                      label="First Name"
                      placeholder="Jane"
                      value={formData.firstName}
                      onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                      required
                    />
                    <Input
                      label="Last Name"
                      placeholder="Doe"
                      value={formData.lastName}
                      onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input
                      label="Email Address"
                      type="email"
                      placeholder="name@example.com"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      autoComplete="email"
                      required
                    />
                    <Input
                      label="Contact Phone"
                      placeholder="+91 98765 43210"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      required={mode === 'organization'}
                    />
                  </div>

                  <Input
                    label="Password"
                    type="password"
                    placeholder="8+ chars, uppercase, number & symbol"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    autoComplete="new-password"
                    required
                  />
                </div>

                <Button type="submit" className="w-full" size="lg" isLoading={isLoading}>
                  <span>
                    {mode === 'customer' ? 'Create Customer Account' : 'Register Organization & Launch'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="text-center text-xs text-muted-foreground">
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-primary hover:underline">
              Sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
