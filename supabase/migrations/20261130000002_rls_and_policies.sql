-- ==============================================================================
-- SMART QUEUE 2.0 - ROW LEVEL SECURITY (RLS) POLICIES (MIGRATION 002)
-- ==============================================================================

-- 1. Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branch_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.counter_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.queue_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.queue_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ==============================================================================
-- HELPER FUNCTIONS FOR RLS (Security Definer functions to prevent recursive checks)
-- ==============================================================================

-- Get current user's profile role
CREATE OR REPLACE FUNCTION public.get_auth_role()
RETURNS user_role AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Check if current user is SUPER_ADMIN
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles 
        WHERE id = auth.uid() AND role = 'SUPER_ADMIN'
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Get current user's primary organization ID
CREATE OR REPLACE FUNCTION public.get_auth_org_id()
RETURNS UUID AS $$
    SELECT organization_id FROM public.organization_members
    WHERE user_id = auth.uid()
    ORDER BY is_primary DESC, created_at ASC
    LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Check if current user belongs to an organization
CREATE OR REPLACE FUNCTION public.is_org_member(org_id UUID)
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.organization_members
        WHERE user_id = auth.uid() AND organization_id = org_id
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Check if user is Org Admin
CREATE OR REPLACE FUNCTION public.is_org_admin(org_id UUID)
RETURNS BOOLEAN AS $$
    SELECT public.is_super_admin() OR EXISTS (
        SELECT 1 FROM public.organization_members
        WHERE user_id = auth.uid() 
          AND organization_id = org_id 
          AND role IN ('ADMIN', 'SUPER_ADMIN')
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Check if user is assigned to a branch
CREATE OR REPLACE FUNCTION public.is_branch_staff(branch_id UUID)
RETURNS BOOLEAN AS $$
    SELECT public.is_super_admin() OR EXISTS (
        SELECT 1 FROM public.staff
        WHERE user_id = auth.uid() AND staff.branch_id = $1
    ) OR EXISTS (
        SELECT 1 FROM public.branches b
        JOIN public.organization_members om ON om.organization_id = b.organization_id
        WHERE b.id = $1 AND om.user_id = auth.uid() AND om.role IN ('ADMIN', 'SUPER_ADMIN')
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- ==============================================================================
-- 1. PROFILES POLICIES
-- ==============================================================================
CREATE POLICY "Users can view their own profile"
    ON public.profiles FOR SELECT
    USING (auth.uid() = id);

CREATE POLICY "Super admins can view all profiles"
    ON public.profiles FOR SELECT
    USING (public.is_super_admin());

CREATE POLICY "Org admins can view staff profiles in their organization"
    ON public.profiles FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.organization_members om_admin
            JOIN public.organization_members om_target ON om_target.organization_id = om_admin.organization_id
            WHERE om_admin.user_id = auth.uid()
              AND om_admin.role IN ('ADMIN', 'SUPER_ADMIN')
              AND om_target.user_id = public.profiles.id
        )
    );

CREATE POLICY "Users can update their own profile"
    ON public.profiles FOR UPDATE
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

CREATE POLICY "Super admin can update any profile"
    ON public.profiles FOR ALL
    USING (public.is_super_admin());

-- ==============================================================================
-- 2. ORGANIZATIONS POLICIES
-- ==============================================================================
CREATE POLICY "Super admins full access to organizations"
    ON public.organizations FOR ALL
    USING (public.is_super_admin());

CREATE POLICY "Members can view their own organization"
    ON public.organizations FOR SELECT
    USING (public.is_org_member(id));

CREATE POLICY "Org Admins can update their organization"
    ON public.organizations FOR UPDATE
    USING (public.is_org_admin(id))
    WITH CHECK (public.is_org_admin(id));

-- ==============================================================================
-- 3. BRANCHES & SETTINGS POLICIES
-- ==============================================================================
CREATE POLICY "Active branches visible to public and authenticated users"
    ON public.branches FOR SELECT
    USING (is_active = true OR public.is_super_admin() OR public.is_org_member(organization_id));

CREATE POLICY "Admins can manage branches"
    ON public.branches FOR ALL
    USING (public.is_org_admin(organization_id))
    WITH CHECK (public.is_org_admin(organization_id));

CREATE POLICY "View branch settings"
    ON public.branch_settings FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.branches b
            WHERE b.id = public.branch_settings.branch_id
              AND (b.is_active = true OR public.is_org_member(b.organization_id))
        )
    );

CREATE POLICY "Admins can manage branch settings"
    ON public.branch_settings FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.branches b
            WHERE b.id = public.branch_settings.branch_id
              AND public.is_org_admin(b.organization_id)
        )
    );

-- ==============================================================================
-- 4. DEPARTMENTS & SERVICES POLICIES
-- ==============================================================================
CREATE POLICY "Anyone can view active services and departments"
    ON public.departments FOR SELECT
    USING (is_active = true OR public.is_org_member(organization_id));

CREATE POLICY "Org admins can manage departments"
    ON public.departments FOR ALL
    USING (public.is_org_admin(organization_id))
    WITH CHECK (public.is_org_admin(organization_id));

CREATE POLICY "Anyone can view active services"
    ON public.services FOR SELECT
    USING (is_active = true OR public.is_org_member(organization_id));

CREATE POLICY "Org admins can manage services"
    ON public.services FOR ALL
    USING (public.is_org_admin(organization_id))
    WITH CHECK (public.is_org_admin(organization_id));

-- ==============================================================================
-- 5. COUNTERS POLICIES
-- ==============================================================================
CREATE POLICY "View counters"
    ON public.counters FOR SELECT
    USING (
        is_active = true OR public.is_branch_staff(branch_id)
    );

CREATE POLICY "Admins and managers can manage counters"
    ON public.counters FOR ALL
    USING (public.is_branch_staff(branch_id))
    WITH CHECK (public.is_branch_staff(branch_id));

-- ==============================================================================
-- 6. STAFF & ASSIGNMENTS POLICIES
-- ==============================================================================
CREATE POLICY "View staff members in same organization"
    ON public.staff FOR SELECT
    USING (public.is_org_member(organization_id));

CREATE POLICY "Admins can manage staff"
    ON public.staff FOR ALL
    USING (public.is_org_admin(organization_id))
    WITH CHECK (public.is_org_admin(organization_id));

CREATE POLICY "View staff assignments"
    ON public.staff_assignments FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.staff s
            WHERE s.id = public.staff_assignments.staff_id
              AND public.is_org_member(s.organization_id)
        )
    );

CREATE POLICY "Manage staff assignments"
    ON public.staff_assignments FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.staff s
            WHERE s.id = public.staff_assignments.staff_id
              AND public.is_branch_staff(s.branch_id)
        )
    );

-- ==============================================================================
-- 7. QUEUE TICKETS & EVENTS POLICIES
-- ==============================================================================
CREATE POLICY "Customers view their own tickets"
    ON public.queue_tickets FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.customers c
            WHERE c.id = public.queue_tickets.customer_id
              AND c.user_id = auth.uid()
        )
        OR public.is_branch_staff(branch_id)
    );

CREATE POLICY "Staff manage queue tickets for their branch"
    ON public.queue_tickets FOR ALL
    USING (public.is_branch_staff(branch_id))
    WITH CHECK (public.is_branch_staff(branch_id));

CREATE POLICY "Customers create queue tickets"
    ON public.queue_tickets FOR INSERT
    WITH CHECK (true);

-- Events viewable by staff or ticket customer
CREATE POLICY "View queue events"
    ON public.queue_events FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.queue_tickets qt
            WHERE qt.id = public.queue_events.ticket_id
              AND (
                  public.is_branch_staff(qt.branch_id)
                  OR EXISTS (
                      SELECT 1 FROM public.customers c
                      WHERE c.id = qt.customer_id AND c.user_id = auth.uid()
                  )
              )
        )
    );

-- ==============================================================================
-- 8. AUDIT LOGS & SYSTEM SETTINGS POLICIES
-- ==============================================================================
CREATE POLICY "Admins view audit logs"
    ON public.audit_logs FOR SELECT
    USING (
        public.is_super_admin() OR (
            organization_id IS NOT NULL AND public.is_org_admin(organization_id)
        )
    );

CREATE POLICY "View public system settings"
    ON public.system_settings FOR SELECT
    USING (is_public = true OR public.is_super_admin() OR (organization_id IS NOT NULL AND public.is_org_member(organization_id)));

CREATE POLICY "Super admin manage system settings"
    ON public.system_settings FOR ALL
    USING (public.is_super_admin() OR (organization_id IS NOT NULL AND public.is_org_admin(organization_id)));
