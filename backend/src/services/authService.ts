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
  organizationType?: string;
  website?: string | null;
  branchName?: string;
  branchAddress?: string;
  branchCity?: string;
  branchState?: string;
  branchPostalCode?: string;
  role?: UserRole;
}

export class AuthService {
  /**
   * Registers a new user with Supabase Auth, initializes profile,
   * and optionally provisions an organization, initial branch, and admin rights.
   */
  async register(dto: RegisterDTO, clientIp?: string, userAgent?: string) {
    const supabase = getSupabaseAdmin();
    const cleanEmail = dto.email.trim().toLowerCase();
    const cleanOrgName = dto.organizationName?.trim();

    // 0a. Prevent duplicate account email before creating Auth user
    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('id')
      .ilike('email', cleanEmail)
      .maybeSingle();
    if (existingProfile) {
      throw new AppError('An account with this email address already exists.', 409);
    }

    // 0b. Prevent duplicate organization name before creating Auth user
    if (cleanOrgName) {
      const { data: existingOrg } = await supabase
        .from('organizations')
        .select('id')
        .ilike('name', cleanOrgName)
        .maybeSingle();
      if (existingOrg) {
        throw new AppError(`An organization named "${cleanOrgName}" is already registered.`, 409);
      }
    }

    // 1. Create auth user in Supabase
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: cleanEmail,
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
    const assignedRole = cleanOrgName ? UserRole.ADMIN : UserRole.CUSTOMER;

    // 2. Insert into profiles table
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .insert({
        id: userId,
        email: cleanEmail,
        first_name: dto.firstName,
        last_name: dto.lastName,
        phone: dto.phone || null,
        role: assignedRole,
        is_active: true,
      })
      .select()
      .single();

    if (profileError || !profile) {
      await supabase.auth.admin.deleteUser(userId);
      throw new AppError(`Profile creation failed: ${profileError?.message}`, 500);
    }

    let organization = null;
    let initialBranch = null;

    // 3. If organizationName is supplied, create organization, member, metadata setting, and initial branch
    if (cleanOrgName) {
      const slug = cleanOrgName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'org';
      const codePrefix = cleanOrgName.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'ORG';

      const { data: orgData, error: orgError } = await supabase
        .from('organizations')
        .insert({
          name: cleanOrgName,
          slug: `${slug}-${Math.floor(1000 + Math.random() * 9000)}`,
          code: `${codePrefix}${Math.floor(10 + Math.random() * 90)}`,
          website: dto.website?.trim() || null,
          is_active: true,
        })
        .select()
        .single();

      if (orgError || !orgData) {
        await supabase.from('profiles').delete().eq('id', userId);
        await supabase.auth.admin.deleteUser(userId);
        throw new AppError(`Organization provisioning failed: ${orgError?.message || 'Unknown error'}`, 500);
      }

      organization = orgData;
      const { error: memberError } = await supabase.from('organization_members').insert({
        organization_id: orgData.id,
        user_id: userId,
        role: UserRole.ADMIN,
        is_primary: true,
      });

      if (memberError) {
        await supabase.from('organizations').delete().eq('id', orgData.id);
        await supabase.from('profiles').delete().eq('id', userId);
        await supabase.auth.admin.deleteUser(userId);
        throw new AppError(`Organization membership failed: ${memberError.message}`, 500);
      }

      if (dto.organizationType) {
        await supabase.from('system_settings').insert({
          organization_id: orgData.id,
          key: 'organization_profile',
          value: {
            organization_type: dto.organizationType,
            contact_phone: dto.phone || null,
          },
          description: 'Organization onboarding metadata',
          is_public: false,
        });
      }

      if (dto.branchName?.trim()) {
        const bName = dto.branchName.trim();
        const bCode = bName.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'MAIN';
        const { data: branchData, error: branchErr } = await supabase
          .from('branches')
          .insert({
            organization_id: orgData.id,
            name: bName,
            code: `${bCode}${Math.floor(10 + Math.random() * 90)}`,
            address_line1: dto.branchAddress?.trim() || 'Primary Campus',
            city: dto.branchCity?.trim() || 'City',
            state: dto.branchState?.trim() || 'State',
            postal_code: dto.branchPostalCode?.trim() || '000000',
            country: 'India',
            phone: dto.phone || null,
            email: cleanEmail,
            is_active: true,
          })
          .select()
          .single();

        if (branchErr || !branchData) {
          await supabase.from('organizations').delete().eq('id', orgData.id);
          await supabase.from('profiles').delete().eq('id', userId);
          await supabase.auth.admin.deleteUser(userId);
          throw new AppError(`Initial branch provisioning failed: ${branchErr?.message || 'Unknown error'}`, 500);
        }

        initialBranch = branchData;
        await supabase.from('branch_settings').insert({
          branch_id: branchData.id,
          timezone: 'Asia/Kolkata',
          max_capacity: 250,
          allow_walkins: true,
          allow_appointments: true,
          no_show_timeout_minutes: 15,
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
      newValues: { email: cleanEmail, role: assignedRole, organizationType: dto.organizationType || null },
    });

    return {
      user: {
        id: userId,
        email: cleanEmail,
        firstName: dto.firstName,
        lastName: dto.lastName,
        role: assignedRole,
      },
      organization,
      branch: initialBranch,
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

  /**
   * Idempotently initializes profile (and optional pending organization) for a verified Supabase Auth user.
   * Never creates duplicate profiles and never overwrites existing admin/staff roles.
   */
  async syncVerifiedUserProfile(token: string) {
    const supabase = getSupabaseAdmin();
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
    const cleanEmail = (authData.user.email || '').trim().toLowerCase();

    // Never overwrite existing profile or role
    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (existingProfile) {
      return { profile: existingProfile, created: false };
    }

    const metadata = authData.user.user_metadata || {};
    const firstName =
      typeof metadata.first_name === 'string' && metadata.first_name.trim()
        ? metadata.first_name.trim()
        : 'User';
    const lastName =
      typeof metadata.last_name === 'string' && metadata.last_name.trim()
        ? metadata.last_name.trim()
        : '';
    const phone = typeof metadata.phone === 'string' && metadata.phone.trim() ? metadata.phone.trim() : null;
    const pendingOrg =
      metadata.pending_org && typeof metadata.pending_org === 'object'
        ? (metadata.pending_org as Record<string, unknown>)
        : null;
    const pendingOrgName =
      typeof pendingOrg?.organizationName === 'string' ? pendingOrg.organizationName.trim() : '';

    const assignedRole = pendingOrgName ? UserRole.ADMIN : UserRole.CUSTOMER;

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .insert({
        id: userId,
        email: cleanEmail,
        first_name: firstName,
        last_name: lastName,
        phone,
        role: assignedRole,
        is_active: true,
      })
      .select()
      .single();

    if (profileError || !profile) {
      // Handle concurrent call race safely
      const { data: raceProfile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();
      if (raceProfile) {
        return { profile: raceProfile, created: false };
      }
      throw new AppError(`Profile sync failed: ${profileError?.message}`, 500);
    }

    if (pendingOrgName) {
      const slugBase =
        pendingOrgName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'org';
      const codePrefix = pendingOrgName.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'ORG';

      const { data: orgData, error: orgError } = await supabase
        .from('organizations')
        .insert({
          name: pendingOrgName,
          slug: `${slugBase}-${Math.floor(1000 + Math.random() * 9000)}`,
          code: `${codePrefix}${Math.floor(10 + Math.random() * 90)}`,
          website: typeof pendingOrg?.website === 'string' ? pendingOrg.website.trim() || null : null,
          is_active: true,
        })
        .select()
        .single();

      if (!orgError && orgData) {
        await supabase.from('organization_members').insert({
          organization_id: orgData.id,
          user_id: userId,
          role: UserRole.ADMIN,
          is_primary: true,
        });

        const branchName =
          typeof pendingOrg?.branchName === 'string' && pendingOrg.branchName.trim()
            ? pendingOrg.branchName.trim()
            : 'Main Branch';
        const branchCode = `${codePrefix}01`;

        const { data: branchData } = await supabase
          .from('branches')
          .insert({
            organization_id: orgData.id,
            name: branchName,
            code: branchCode,
            address_line1:
              typeof pendingOrg?.branchAddress === 'string' && pendingOrg.branchAddress.trim()
                ? pendingOrg.branchAddress.trim()
                : 'Main Campus',
            city:
              typeof pendingOrg?.branchCity === 'string' && pendingOrg.branchCity.trim()
                ? pendingOrg.branchCity.trim()
                : 'Bengaluru',
            state:
              typeof pendingOrg?.branchState === 'string' && pendingOrg.branchState.trim()
                ? pendingOrg.branchState.trim()
                : 'Karnataka',
            postal_code:
              typeof pendingOrg?.branchPostalCode === 'string' && pendingOrg.branchPostalCode.trim()
                ? pendingOrg.branchPostalCode.trim()
                : '560001',
            is_active: true,
          })
          .select()
          .single();

        if (branchData) {
          await supabase.from('branch_settings').insert({
            branch_id: branchData.id,
            allow_appointments: true,
            allow_walk_ins: true,
            timezone: 'Asia/Kolkata',
            default_slot_capacity: 4,
          });
        }
      }
    }

    return { profile, created: true };
  }
}

export const authService = new AuthService();
