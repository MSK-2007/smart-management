import React, { useEffect, useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { Activity, ArrowLeft, MailCheck, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { UserRole } from '@smart-queue/shared';
import { Button } from '../../components/ui/Button.js';
import { Input } from '../../components/ui/Input.js';
import { Alert } from '../../components/ui/Alert.js';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.js';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { unverifiedEmail, isAuthenticated, user, resendVerificationEmail } = useAuth();

  const initialEmail = searchParams.get('email') || unverifiedEmail || '';
  const [email, setEmail] = useState(initialEmail);
  const [cooldown, setCooldown] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    searchParams.get('error') || null
  );

  useEffect(() => {
    if (isAuthenticated && user) {
      if (user.role === UserRole.CUSTOMER) {
        navigate('/customer', { replace: true });
      } else if (user.role === UserRole.STAFF) {
        navigate('/admin/staff-queue', { replace: true });
      } else {
        navigate('/admin/dashboard', { replace: true });
      }
    }
  }, [isAuthenticated, user, navigate]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || cooldown > 0) return;
    setIsSending(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      await resendVerificationEmail(email);
      setSuccessMsg(`Verification link sent to ${email.trim().toLowerCase()}. Please check your inbox and spam folder.`);
      setCooldown(60);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to resend verification email right now.');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <Link to="/" className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Activity className="h-4 w-4" />
          </Link>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Verify Your Email
          </h1>
          <p className="text-xs text-muted-foreground">
            Email confirmation is required before accessing your Smart Queue workspace
          </p>
        </div>

        <Card>
          <CardHeader className="space-y-1 pb-4">
            <div className="flex items-center gap-2 text-primary">
              <MailCheck className="h-5 w-5" />
              <CardTitle className="text-base font-semibold">Check your inbox</CardTitle>
            </div>
            <CardDescription className="text-xs leading-relaxed">
              {initialEmail ? (
                <>
                  We sent a verification link to <strong className="text-foreground">{initialEmail}</strong>.
                  Click the link in that email to activate your account.
                </>
              ) : (
                'Enter your registered email address below to request a new verification link.'
              )}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {errorMsg && <Alert variant="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />}
            {successMsg && <Alert variant="success" message={successMsg} onDismiss={() => setSuccessMsg(null)} />}

            <form onSubmit={handleResend} className="space-y-3">
              <Input
                label="Email Address"
                type="email"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />

              <Button
                type="submit"
                variant="outline"
                className="w-full"
                isLoading={isSending}
                disabled={cooldown > 0 || !email.trim()}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSending ? 'animate-spin' : ''}`} />
                {cooldown > 0
                  ? `Resend available in ${cooldown}s`
                  : 'Resend Verification Email'}
              </Button>
            </form>

            <div className="pt-2 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
              <Link to="/login" className="inline-flex items-center text-primary hover:underline font-medium">
                <ArrowLeft className="mr-1 h-3.5 w-3.5" />
                Back to Sign In
              </Link>
              <Link to="/register" className="hover:text-foreground transition-colors">
                Use another email
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
