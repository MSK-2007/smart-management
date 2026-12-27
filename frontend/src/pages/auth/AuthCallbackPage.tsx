import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Activity, AlertCircle, CheckCircle2 } from 'lucide-react';
import { supabase } from '../../lib/supabase.js';
import { api } from '../../lib/api.js';
import { useAuth } from '../../context/AuthContext.js';
import { UserRole } from '@smart-queue/shared';
import { Button } from '../../components/ui/Button.js';
import { Card, CardContent } from '../../components/ui/Card.js';

export function AuthCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { refreshProfile } = useAuth();
  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');
  const [errorMessage, setErrorMessage] = useState<string>('');

  useEffect(() => {
    let active = true;

    async function handleCallback() {
      try {
        // Check for Supabase error parameters in query or hash
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
        const errDesc =
          searchParams.get('error_description') ||
          hashParams.get('error_description') ||
          searchParams.get('error') ||
          hashParams.get('error');

        if (errDesc) {
          throw new Error(decodeURIComponent(errDesc.replace(/\+/g, ' ')));
        }

        // Handle PKCE ?code= flow if present
        const code = searchParams.get('code');
        if (code) {
          const { error: exchangeErr } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeErr) throw exchangeErr;
        }

        // Handle token_hash OTP verification if present
        const tokenHash = searchParams.get('token_hash');
        const type = searchParams.get('type') as 'signup' | 'email' | 'recovery' | null;
        if (tokenHash && type) {
          const { error: verifyErr } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type,
          });
          if (verifyErr) throw verifyErr;
        }

        // Verify active session exists & is confirmed
        const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
        if (sessionErr) throw sessionErr;

        if (!sessionData.session || !sessionData.session.user?.email_confirmed_at) {
          throw new Error('This verification link is invalid or has expired. Please request a new verification email.');
        }

        // Idempotently sync profile (never overwrites existing admin/staff roles)
        await api.post('/auth/sync-profile', {});
        const authedUser = await refreshProfile();

        if (!active) return;
        setStatus('success');

        setTimeout(() => {
          if (!active) return;
          const savedRedirect = sessionStorage.getItem('sq_post_auth_redirect');
          sessionStorage.removeItem('sq_post_auth_redirect');
          if (
            savedRedirect &&
            savedRedirect.startsWith('/') &&
            !savedRedirect.startsWith('//') &&
            !(authedUser?.role === UserRole.CUSTOMER && savedRedirect.startsWith('/admin'))
          ) {
            navigate(savedRedirect, { replace: true });
          } else if (authedUser?.role === UserRole.STAFF) {
            navigate('/admin/staff-queue', { replace: true });
          } else if (
            authedUser?.role === UserRole.ADMIN ||
            authedUser?.role === UserRole.BRANCH_MANAGER ||
            authedUser?.role === UserRole.SUPER_ADMIN
          ) {
            navigate('/admin/dashboard', { replace: true });
          } else {
            navigate('/customer', { replace: true });
          }
        }, 900);
      } catch (err: any) {
        if (!active) return;
        setStatus('error');
        setErrorMessage(
          err?.message || 'Verification link is invalid or expired. Please request a new link.'
        );
      }
    }

    handleCallback();
    return () => {
      active = false;
    };
  }, [searchParams, navigate, refreshProfile]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Activity className="h-4 w-4" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Email Verification
          </h1>
        </div>

        <Card>
          <CardContent className="p-6 text-center space-y-4">
            {status === 'verifying' && (
              <div className="py-4 space-y-3">
                <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                <p className="text-sm font-medium text-foreground">Confirming your email address...</p>
                <p className="text-xs text-muted-foreground">Please wait while we activate your session.</p>
              </div>
            )}

            {status === 'success' && (
              <div className="py-4 space-y-3">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <p className="text-sm font-semibold text-foreground">Email Verified Successfully</p>
                <p className="text-xs text-muted-foreground">
                  Your session is active. Redirecting to your portal...
                </p>
              </div>
            )}

            {status === 'error' && (
              <div className="py-4 space-y-4">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                  <AlertCircle className="h-6 w-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-foreground">Verification Link Invalid or Expired</p>
                  <p className="text-xs text-muted-foreground leading-relaxed">{errorMessage}</p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
                  <Link to="/verify-email">
                    <Button size="sm" className="w-full sm:w-auto">
                      Resend Verification Email
                    </Button>
                  </Link>
                  <Link to="/login">
                    <Button variant="outline" size="sm" className="w-full sm:w-auto">
                      Return to Sign In
                    </Button>
                  </Link>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
