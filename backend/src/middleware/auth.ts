import { Request, Response, NextFunction } from 'express';
import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from './errorHandler.js';
import { AuthenticatedUser, UserRole } from '@smart-queue/shared';

// Extend Express Request interface
declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      token?: string;
    }
  }
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Unauthorized: Missing or invalid authorization token', 401);
    }

    const token = authHeader.split(' ')[1];
    const supabase = getSupabaseAdmin();

    // Verify token with Supabase Auth
    const { data: authData, error: authError } = await supabase.auth.getUser(token);
    if (authError || !authData?.user) {
      throw new AppError('Unauthorized: Invalid or expired token', 401);
    }

    if (!authData.user.email_confirmed_at) {
      throw new AppError(
        'Email verification required. Please verify your email address before continuing.',
        403
      );
    }

    const userId = authData.user.id;

    // Fetch verified profile from database (NEVER trust frontend claims)
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (profileError || !profile) {
      throw new AppError('User profile not found', 404);
    }

    if (!profile.is_active) {
      throw new AppError('User account is deactivated', 403);
    }

    // Fetch primary organization membership
    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id, role')
      .eq('user_id', userId)
      .order('is_primary', { ascending: false })
      .limit(1)
      .maybeSingle();

    // Fetch staff branch assignment if applicable
    const { data: staffRecord } = await supabase
      .from('staff')
      .select('branch_id, department_id')
      .eq('user_id', userId)
      .maybeSingle();

    req.token = token;
    req.user = {
      id: userId,
      email: authData.user.email || profile.email,
      role: profile.role as UserRole,
      organization_id: member?.organization_id || null,
      branch_id: staffRecord?.branch_id || null,
      profile: {
        id: profile.id,
        email: profile.email,
        first_name: profile.first_name,
        last_name: profile.last_name,
        phone: profile.phone,
        avatar_url: profile.avatar_url,
        role: profile.role,
        is_active: profile.is_active,
        metadata: profile.metadata,
        created_at: profile.created_at,
        updated_at: profile.updated_at,
      },
    };

    next();
  } catch (error) {
    next(error);
  }
}

export async function optionalAuthenticate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }
  return authenticate(req, res, next);
}
