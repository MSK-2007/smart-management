import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase.js';
import { api } from '../lib/api.js';
import { Profile, UserRole } from '@smart-queue/shared';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  organizationId?: string | null;
  branchId?: string | null;
  organization_id?: string | null;
  branch_id?: string | null;
  profile?: Profile | null;
}

export interface RegisterPayload {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  organizationName?: string;
  organizationType?: 'HOSPITAL' | 'CLINIC' | 'BANK' | 'GOVERNMENT' | 'RETAIL' | 'OTHER';
  website?: string | null;
  branchName?: string;
  branchAddress?: string;
  branchCity?: string;
  branchState?: string;
  branchPostalCode?: string;
}

export interface RegisterResult {
  needsEmailVerification: boolean;
  email: string;
  user: AuthUser | null;
}

interface AuthContextType {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isEmailVerified: boolean;
  unverifiedEmail: string | null;
  login: (email: string, password: string) => Promise<AuthUser | null>;
  register: (payload: RegisterPayload) => Promise<RegisterResult>;
  resendVerificationEmail: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  refreshProfile: () => Promise<AuthUser | null>;
  hasRole: (roles: UserRole[]) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function normalizeAuthUser(raw: AuthUser): AuthUser {
  const organizationId = raw.organizationId ?? raw.organization_id ?? null;
  const branchId = raw.branchId ?? raw.branch_id ?? null;
  return {
    ...raw,
    organizationId,
    branchId,
    organization_id: organizationId,
    branch_id: branchId,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isEmailVerified, setIsEmailVerified] = useState<boolean>(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const inFlightProfile = useRef<Promise<AuthUser | null> | null>(null);

  const fetchUserProfile = useCallback(async (): Promise<AuthUser | null> => {
    if (inFlightProfile.current) {
      return inFlightProfile.current;
    }

    const promise = (async (): Promise<AuthUser | null> => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const sessionUser = sessionData.session?.user;
        if (!sessionData.session || !sessionUser) {
          setUser(null);
          setIsEmailVerified(false);
          setUnverifiedEmail(null);
          return null;
        }

        if (!sessionUser.email_confirmed_at) {
          setUser(null);
          setIsEmailVerified(false);
          setUnverifiedEmail(sessionUser.email || null);
          return null;
        }

        setIsEmailVerified(true);
        setUnverifiedEmail(null);

        try {
          const response = await api.get<AuthUser>('/auth/me');
          if (response.success && response.data) {
            const normalized = normalizeAuthUser(response.data);
            setUser(normalized);
            return normalized;
          }
        } catch (meErr: any) {
          const msg = String(meErr?.message || '');
          // If verified in Supabase Auth but profile not yet synced, sync idempotently
          if (msg.toLowerCase().includes('profile not found')) {
            await api.post('/auth/sync-profile', {});
            const retry = await api.get<AuthUser>('/auth/me');
            if (retry.success && retry.data) {
              const normalized = normalizeAuthUser(retry.data);
              setUser(normalized);
              return normalized;
            }
          } else if (msg.toLowerCase().includes('verification required')) {
            setUser(null);
            setIsEmailVerified(false);
            setUnverifiedEmail(sessionUser.email || null);
            return null;
          } else if (msg.toLowerCase().includes('unauthorized') || msg.includes('401')) {
            await supabase.auth.signOut().catch(() => {});
            setUser(null);
            setIsEmailVerified(false);
            return null;
          } else {
            // Preserve local Supabase session on transient backend errors; do not force-logout
            throw meErr;
          }
        }

        setUser(null);
        return null;
      } finally {
        setIsLoading(false);
        inFlightProfile.current = null;
      }
    })();

    inFlightProfile.current = promise;
    return promise;
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return;
      if (session) {
        fetchUserProfile().catch(() => {});
      } else {
        setIsLoading(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT') {
        setUser(null);
        setIsEmailVerified(false);
        setUnverifiedEmail(null);
        setIsLoading(false);
      } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        if (session) {
          await fetchUserProfile().catch(() => {});
        }
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [fetchUserProfile]);

  const login = async (email: string, password: string): Promise<AuthUser | null> => {
    setIsLoading(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error) {
        const lower = error.message.toLowerCase();
        if (lower.includes('email not confirmed')) {
          setUnverifiedEmail(cleanEmail);
          setIsEmailVerified(false);
        }
        throw error;
      }

      if (data.user && !data.user.email_confirmed_at) {
        setUnverifiedEmail(data.user.email || cleanEmail);
        setIsEmailVerified(false);
        throw new Error('Email not confirmed. Please verify your email address before signing in.');
      }

      if (data.session) {
        return await fetchUserProfile();
      }
      return null;
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (payload: RegisterPayload): Promise<RegisterResult> => {
    setIsLoading(true);
    try {
      const cleanEmail = payload.email.trim().toLowerCase();
      const cleanOrgName = payload.organizationName?.trim();

      const metadata: Record<string, unknown> = {
        first_name: payload.firstName.trim(),
        last_name: payload.lastName.trim(),
        phone: payload.phone?.trim() || null,
      };

      if (cleanOrgName) {
        metadata.pending_org = {
          organizationName: cleanOrgName,
          organizationType: payload.organizationType,
          website: payload.website?.trim() || null,
          branchName: payload.branchName?.trim() || 'Main Branch',
          branchAddress: payload.branchAddress?.trim() || undefined,
          branchCity: payload.branchCity?.trim() || undefined,
          branchState: payload.branchState?.trim() || undefined,
          branchPostalCode: payload.branchPostalCode?.trim() || undefined,
        };
      }

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password: payload.password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
          data: metadata,
        },
      });

      if (error) {
        throw error;
      }

      // Supabase returns empty identities array when email is already registered (when Confirm Email is enabled)
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        throw new Error('An account with this email address already exists. Please sign in.');
      }

      // If email confirmation is required (no active session or email_confirmed_at missing)
      if (!data.session || !data.user?.email_confirmed_at) {
        setUser(null);
        setIsEmailVerified(false);
        setUnverifiedEmail(cleanEmail);
        return {
          needsEmailVerification: true,
          email: cleanEmail,
          user: null,
        };
      }

      // Session is immediately verified (e.g., email confirmation disabled in dev)
      await api.post('/auth/sync-profile', {});
      const authedUser = await fetchUserProfile();
      return {
        needsEmailVerification: false,
        email: cleanEmail,
        user: authedUser,
      };
    } finally {
      setIsLoading(false);
    }
  };

  const resendVerificationEmail = async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: cleanEmail,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) throw error;
  };

  const logout = async () => {
    setIsLoading(true);
    try {
      await supabase.auth.signOut();
      setUser(null);
      setIsEmailVerified(false);
      setUnverifiedEmail(null);
    } finally {
      setIsLoading(false);
    }
  };

  const requestPasswordReset = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/login`,
    });
    if (error) throw error;
  };

  const refreshProfile = async (): Promise<AuthUser | null> => {
    return await fetchUserProfile();
  };

  const hasRole = (roles: UserRole[]): boolean => {
    if (!user) return false;
    if (user.role === UserRole.SUPER_ADMIN) return true;
    return roles.includes(user.role);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: !!user && isEmailVerified,
        isEmailVerified,
        unverifiedEmail,
        login,
        register,
        resendVerificationEmail,
        logout,
        requestPasswordReset,
        refreshProfile,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
