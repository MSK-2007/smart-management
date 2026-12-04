import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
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

interface AuthContextType {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<AuthUser | null>;
  register: (payload: RegisterPayload) => Promise<AuthUser | null>;
  logout: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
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

  const fetchUserProfile = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const response = await api.get<AuthUser>('/auth/me');
      if (response.success && response.data) {
        const normalized = normalizeAuthUser(response.data);
        setUser(normalized);
        return normalized;
      }
      setUser(null);
      return null;
    } catch {
      // Clear expired or invalid local Supabase session
      await supabase.auth.signOut().catch(() => {});
      setUser(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    // Check initial Supabase session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        fetchUserProfile();
      } else {
        setIsLoading(false);
      }
    });

    // Listen to Supabase Auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (session) {
        await fetchUserProfile();
      } else if (event === 'SIGNED_OUT') {
        setUser(null);
        setIsLoading(false);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [fetchUserProfile]);

  const login = async (email: string, password: string): Promise<AuthUser | null> => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (data.session) {
        return await fetchUserProfile();
      }
      return null;
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (payload: RegisterPayload): Promise<AuthUser | null> => {
    setIsLoading(true);
    try {
      const response = await api.post<any>('/auth/register', payload);
      if (!response.success) {
        throw new Error(response.error || 'Registration failed');
      }
      // After registration, auto login
      return await login(payload.email, payload.password);
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    setIsLoading(true);
    try {
      await supabase.auth.signOut();
      setUser(null);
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

  const refreshProfile = async () => {
    await fetchUserProfile();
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
        isAuthenticated: !!user,
        login,
        register,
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
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
