import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Layers, ArrowRight, User, Building2, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { UserRole } from '@smart-queue/shared';
import { Button } from '../../components/ui/Button.js';
import { Input } from '../../components/ui/Input.js';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.js';
import { cn } from '../../lib/utils.js';

type AccountMode = 'customer' | 'organization';

export function RegisterPage() {
  const navigate = useNavigate();
  const { register } = useAuth();

  const [mode, setMode] = useState<AccountMode>('customer');
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    organizationName: '',
  });

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (formData.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    if (mode === 'organization' && !formData.organizationName.trim()) {
      setError('Organization or hospital name is required.');
      return;
    }

    setIsLoading(true);
    try {
      const payload = {
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        email: formData.email.trim(),
        password: formData.password,
        ...(mode === 'organization' ? { organizationName: formData.organizationName.trim() } : {}),
      };
      const authedUser = await register(payload);
      if (authedUser?.role === UserRole.CUSTOMER) {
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
    <div className="min-h-screen flex flex-col items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Layers className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Create your account
          </h1>
          <p className="text-sm text-muted-foreground">
            Choose a customer account or register a new organization
          </p>
        </div>

        <Card className="border-border shadow-sm">
          <CardHeader className="space-y-3 pb-4">
            <div className="grid grid-cols-2 gap-1.5 rounded-md bg-muted p-1">
              <button
                type="button"
                onClick={() => setMode('customer')}
                className={cn(
                  'flex items-center justify-center gap-1.5 rounded-sm py-1.5 text-xs font-medium transition-colors',
                  mode === 'customer'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <User className="h-3.5 w-3.5" />
                Customer
              </button>
              <button
                type="button"
                onClick={() => setMode('organization')}
                className={cn(
                  'flex items-center justify-center gap-1.5 rounded-sm py-1.5 text-xs font-medium transition-colors',
                  mode === 'organization'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Building2 className="h-3.5 w-3.5" />
                Organization
              </button>
            </div>
            <div>
              <CardTitle className="text-base font-semibold">
                {mode === 'customer' ? 'Customer Registration' : 'Organization Registration'}
              </CardTitle>
              <CardDescription className="text-xs">
                {mode === 'customer'
                  ? 'Join queues, book appointments, and track live ticket status'
                  : 'Provision a new hospital or service organization workspace'}
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent>
            {error && (
              <div className="mb-4 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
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

              {mode === 'organization' && (
                <Input
                  label="Organization / Hospital Name"
                  placeholder="City Medical Center"
                  value={formData.organizationName}
                  onChange={(e) => setFormData({ ...formData, organizationName: e.target.value })}
                  required
                />
              )}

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
                label="Password"
                type="password"
                placeholder="Minimum 8 characters"
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                autoComplete="new-password"
                required
              />

              <Button type="submit" className="w-full" isLoading={isLoading}>
                <span>
                  {mode === 'customer' ? 'Create Customer Account' : 'Create Organization'}
                </span>
                <ArrowRight className="ml-2 h-4 w-4" />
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
  );
}
