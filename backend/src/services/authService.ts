import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from './auditService.js';
import { UserRole } from '@smart-queue/shared';

export interface RegisterDTO {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  organizationName?: string;
  role?: UserRole;
}

export class AuthService {
  /**
   * Registers a new user with Supabase Auth, initializes profile,
   * and optionally provisions an organization with admin rights.
   */
  async register(dto: RegisterDTO, clientIp?: string, userAgent?: string) {
    const supabase = getSupabaseAdmin();

    // 1. Create auth user in Supabase
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: dto.email,
      password: dto.password,
      email_confirm: true, // Auto-confirm in managed admin provisioning
      user_metadata: {
        first_name: dto.firstName,
        last_name: dto.lastName,
      },
    });

    if (authError || !authData.user) {
      throw new AppError(authError?.message || 'Failed to create user account', 400);
    }

    const userId = authData.user.id;
    // Public registration only grants ADMIN when provisioning a new organization; otherwise strictly CUSTOMER
    const assignedRole = dto.organizationName?.trim() ? UserRole.ADMIN : UserRole.CUSTOMER;

    // 2. Insert into profiles table
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .insert({
        id: userId,
        email: dto.email,
        first_name: dto.firstName,
        last_name: dto.lastName,
        phone: dto.phone || null,
        role: assignedRole,
        is_active: true,
      })
      .select()
      .single();

    if (profileError || !profile) {
      // Rollback auth user
      await supabase.auth.admin.deleteUser(userId);
      throw new AppError(`Profile creation failed: ${profileError?.message}`, 500);
    }

    let organization = null;

    // 3. If organizationName is supplied, create organization and member
    if (dto.organizationName) {
      const slug = dto.organizationName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const code = dto.organizationName.substring(0, 4).toUpperCase();

      const { data: orgData, error: orgError } = await supabase
        .from('organizations')
        .insert({
          name: dto.organizationName,
          slug: `${slug}-${Math.floor(1000 + Math.random() * 9000)}`,
          code: `${code}${Math.floor(10 + Math.random() * 90)}`,
          is_active: true,
        })
        .select()
        .single();

      if (!orgError && orgData) {
        organization = orgData;
        await supabase.from('organization_members').insert({
          organization_id: orgData.id,
          user_id: userId,
          role: UserRole.ADMIN,
          is_primary: true,
        });
      }
    }

    // 4. Record audit log
    await recordAuditLog({
      organizationId: organization?.id,
      userId,
      action: 'USER_REGISTERED',
      entityType: 'USER',
      entityId: userId,
      ipAddress: clientIp,
      userAgent,
      newValues: { email: dto.email, role: assignedRole },
    });

    return {
      user: {
        id: userId,
        email: dto.email,
        firstName: dto.firstName,
        lastName: dto.lastName,
        role: assignedRole,
      },
      organization,
    };
  }

  /**
   * Log in user using email and password via Supabase.
   */
  async login(email: string, password: string, clientIp?: string, userAgent?: string) {
    const supabase = getSupabaseAdmin();

    const { data: sessionData, error: sessionError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (sessionError || !sessionData.session || !sessionData.user) {
      throw new AppError('Invalid email or password', 401);
    }

    const userId = sessionData.user.id;

    // Fetch verified profile
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (profileError || !profile) {
      throw new AppError('Profile not found', 404);
    }

    if (!profile.is_active) {
      throw new AppError('Account has been deactivated. Please contact support.', 403);
    }

    // Fetch organization membership
    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id, role, organizations(*)')
      .eq('user_id', userId)
      .order('is_primary', { ascending: false })
      .limit(1)
      .maybeSingle();

    // Fetch staff branch assignment
    const { data: staff } = await supabase
      .from('staff')
      .select('id, branch_id, department_id, employee_id, branches(name, code)')
      .eq('user_id', userId)
      .maybeSingle();

    await recordAuditLog({
      organizationId: member?.organization_id,
      userId,
      action: 'USER_LOGIN_SUCCESS',
      entityType: 'AUTH',
      entityId: userId,
      ipAddress: clientIp,
      userAgent,
    });

    return {
      session: {
        accessToken: sessionData.session.access_token,
        refreshToken: sessionData.session.refresh_token,
        expiresAt: sessionData.session.expires_at,
      },
      user: {
        id: userId,
        email: profile.email,
        firstName: profile.first_name,
        lastName: profile.last_name,
        role: profile.role,
        organizationId: member?.organization_id || null,
        organization: member?.organizations || null,
        branchId: staff?.branch_id || null,
        branch: staff?.branches || null,
        staffId: staff?.id || null,
      },
    };
  }

  /**
   * Request password reset email
   */
  async requestPasswordReset(email: string) {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    if (error) {
      // Avoid revealing whether an email exists for security
      console.warn('Password reset request error:', error.message);
    }
    return { success: true, message: 'If an account exists, a password reset link has been dispatched.' };
  }

  /**
   * Update profile information
   */
  async updateProfile(userId: string, data: { firstName?: string; lastName?: string; phone?: string | null; avatarUrl?: string | null }) {
    const supabase = getSupabaseAdmin();
    const updatePayload: Record<string, unknown> = {};

    if (data.firstName !== undefined) updatePayload.first_name = data.firstName;
    if (data.lastName !== undefined) updatePayload.last_name = data.lastName;
    if (data.phone !== undefined) updatePayload.phone = data.phone;
    if (data.avatarUrl !== undefined) updatePayload.avatar_url = data.avatarUrl;

    const { data: updated, error } = await supabase
      .from('profiles')
      .update(updatePayload)
      .eq('id', userId)
      .select()
      .single();

    if (error || !updated) {
      throw new AppError(`Failed to update profile: ${error?.message}`, 500);
    }

    return updated;
  }
}

export const authService = new AuthService();
