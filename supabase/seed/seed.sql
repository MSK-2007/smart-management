-- ==============================================================================
-- SMART QUEUE 2.0 - SEED DATA FOR DEMO & TESTING
-- ==============================================================================

-- 1. Create Demo Organization
INSERT INTO public.organizations (id, name, slug, code, logo_url, website, is_active)
VALUES (
    'a0000000-0000-0000-0000-000000000001',
    'Apex Enterprise Services',
    'apex-services',
    'APEX',
    'https://images.unsplash.com/photo-1572021335469-31706a17aaef?w=128',
    'https://apex-services.example.com',
    true
) ON CONFLICT (id) DO NOTHING;

-- 2. Create Demo Branches
INSERT INTO public.branches (id, organization_id, name, code, address_line1, city, state, postal_code, country, phone, email, is_active)
VALUES 
(
    'b0000000-0000-0000-0000-000000000001',
    'a0000000-0000-0000-0000-000000000001',
    'Downtown Main Branch',
    'APEX-DWTN',
    '101 Commercial Boulevard, Sector 4',
    'Bangalore',
    'Karnataka',
    '560001',
    'India',
    '+91 80 2345 6789',
    'dwtn@apex-services.example.com',
    true
),
(
    'b0000000-0000-0000-0000-000000000002',
    'a0000000-0000-0000-0000-000000000001',
    'Metro West Branch',
    'APEX-WEST',
    '45 Westside High Street, Tech Corridor',
    'Bangalore',
    'Karnataka',
    '560066',
    'India',
    '+91 80 9876 5432',
    'west@apex-services.example.com',
    true
) ON CONFLICT (id) DO NOTHING;

-- 3. Branch Settings
INSERT INTO public.branch_settings (branch_id, operating_hours, holidays, timezone, max_capacity, allow_walkins, allow_appointments, estimated_wait_calculation_method, no_show_timeout_minutes)
VALUES
(
    'b0000000-0000-0000-0000-000000000001',
    '[
        {"day": "MONDAY", "is_open": true, "open_time": "09:00", "close_time": "17:30", "lunch_start": "13:00", "lunch_end": "14:00"},
        {"day": "TUESDAY", "is_open": true, "open_time": "09:00", "close_time": "17:30", "lunch_start": "13:00", "lunch_end": "14:00"},
        {"day": "WEDNESDAY", "is_open": true, "open_time": "09:00", "close_time": "17:30", "lunch_start": "13:00", "lunch_end": "14:00"},
        {"day": "THURSDAY", "is_open": true, "open_time": "09:00", "close_time": "17:30", "lunch_start": "13:00", "lunch_end": "14:00"},
        {"day": "FRIDAY", "is_open": true, "open_time": "09:00", "close_time": "17:30", "lunch_start": "13:00", "lunch_end": "14:00"},
        {"day": "SATURDAY", "is_open": true, "open_time": "09:00", "close_time": "13:30", "lunch_start": null, "lunch_end": null},
        {"day": "SUNDAY", "is_open": false, "open_time": "00:00", "close_time": "00:00", "lunch_start": null, "lunch_end": null}
    ]'::jsonb,
    '[
        {"date": "2026-01-26", "name": "Republic Day", "is_recurring": true},
        {"date": "2026-08-15", "name": "Independence Day", "is_recurring": true},
        {"date": "2026-10-02", "name": "Gandhi Jayanti", "is_recurring": true}
    ]'::jsonb,
    'Asia/Kolkata',
    500,
    true,
    true,
    'HISTORICAL',
    15
),
(
    'b0000000-0000-0000-0000-000000000002',
    '[
        {"day": "MONDAY", "is_open": true, "open_time": "08:30", "close_time": "18:00", "lunch_start": "13:00", "lunch_end": "14:00"},
        {"day": "TUESDAY", "is_open": true, "open_time": "08:30", "close_time": "18:00", "lunch_start": "13:00", "lunch_end": "14:00"},
        {"day": "WEDNESDAY", "is_open": true, "open_time": "08:30", "close_time": "18:00", "lunch_start": "13:00", "lunch_end": "14:00"},
        {"day": "THURSDAY", "is_open": true, "open_time": "08:30", "close_time": "18:00", "lunch_start": "13:00", "lunch_end": "14:00"},
        {"day": "FRIDAY", "is_open": true, "open_time": "08:30", "close_time": "18:00", "lunch_start": "13:00", "lunch_end": "14:00"},
        {"day": "SATURDAY", "is_open": false, "open_time": "00:00", "close_time": "00:00", "lunch_start": null, "lunch_end": null},
        {"day": "SUNDAY", "is_open": false, "open_time": "00:00", "close_time": "00:00", "lunch_start": null, "lunch_end": null}
    ]'::jsonb,
    '[]'::jsonb,
    'Asia/Kolkata',
    350,
    true,
    true,
    'DYNAMIC',
    15
) ON CONFLICT (branch_id) DO NOTHING;

-- 4. Departments
INSERT INTO public.departments (id, organization_id, branch_id, name, code, description, is_active)
VALUES
(
    'd0000000-0000-0000-0000-000000000001',
    'a0000000-0000-0000-0000-000000000001',
    'b0000000-0000-0000-0000-000000000001',
    'Customer Relations & Helpdesk',
    'REL',
    'General customer inquiries, onboarding and account support',
    true
),
(
    'd0000000-0000-0000-0000-000000000002',
    'a0000000-0000-0000-0000-000000000001',
    'b0000000-0000-0000-0000-000000000001',
    'Payments & Billing Clearance',
    'BILL',
    'Cashiers, fee collections and invoice verification',
    true
) ON CONFLICT (id) DO NOTHING;

-- 5. Service Categories & Services
INSERT INTO public.service_categories (id, organization_id, name, description, icon, sort_order)
VALUES
(
    'c0000000-0000-0000-0000-000000000001',
    'a0000000-0000-0000-0000-000000000001',
    'Citizen & Customer Assistance',
    'General public assistance and requests',
    'user-check',
    1
) ON CONFLICT (id) DO NOTHING;

INSERT INTO public.services (id, organization_id, department_id, category_id, name, code, prefix, estimated_duration_minutes, max_daily_tickets, is_active)
VALUES
(
    's0000000-0000-0000-0000-000000000001',
    'a0000000-0000-0000-0000-000000000001',
    'd0000000-0000-0000-0000-000000000001',
    'c0000000-0000-0000-0000-000000000001',
    'General Inquiry & Consultation',
    'GEN-INQ',
    'A',
    10,
    200,
    true
),
(
    's0000000-0000-0000-0000-000000000002',
    'a0000000-0000-0000-0000-000000000001',
    'd0000000-0000-0000-0000-000000000001',
    'c0000000-0000-0000-0000-000000000001',
    'Document Verification & KYC',
    'DOC-VER',
    'B',
    20,
    100,
    true
),
(
    's0000000-0000-0000-0000-000000000003',
    'a0000000-0000-0000-0000-000000000001',
    'd0000000-0000-0000-0000-000000000002',
    'c0000000-0000-0000-0000-000000000001',
    'Payments & Fee Clearance',
    'PAY-CLR',
    'P',
    8,
    300,
    true
) ON CONFLICT (id) DO NOTHING;

-- 6. Counters
INSERT INTO public.counters (id, organization_id, branch_id, department_id, name, number, status, is_active)
VALUES
(
    'e0000000-0000-0000-0000-000000000001',
    'a0000000-0000-0000-0000-000000000001',
    'b0000000-0000-0000-0000-000000000001',
    'd0000000-0000-0000-0000-000000000001',
    'Inquiry Counter 1',
    '1',
    'AVAILABLE',
    true
),
(
    'e0000000-0000-0000-0000-000000000002',
    'a0000000-0000-0000-0000-000000000001',
    'b0000000-0000-0000-0000-000000000001',
    'd0000000-0000-0000-0000-000000000001',
    'Verification Counter 2',
    '2',
    'OCCUPIED',
    true
),
(
    'e0000000-0000-0000-0000-000000000003',
    'a0000000-0000-0000-0000-000000000001',
    'b0000000-0000-0000-0000-000000000001',
    'd0000000-0000-0000-0000-000000000002',
    'Cashier Desk 3',
    '3',
    'BREAK',
    true
),
(
    'e0000000-0000-0000-0000-000000000004',
    'a0000000-0000-0000-0000-000000000001',
    'b0000000-0000-0000-0000-000000000001',
    'd0000000-0000-0000-0000-000000000002',
    'Express Counter 4',
    '4',
    'OFFLINE',
    true
) ON CONFLICT (id) DO NOTHING;

-- Map counters to services
INSERT INTO public.counter_services (counter_id, service_id)
VALUES
('e0000000-0000-0000-0000-000000000001', 's0000000-0000-0000-0000-000000000001'),
('e0000000-0000-0000-0000-000000000002', 's0000000-0000-0000-0000-000000000002'),
('e0000000-0000-0000-0000-000000000003', 's0000000-0000-0000-0000-000000000003'),
('e0000000-0000-0000-0000-000000000004', 's0000000-0000-0000-0000-000000000001')
ON CONFLICT DO NOTHING;

-- 7. System Settings
INSERT INTO public.system_settings (organization_id, key, value, description, is_public)
VALUES
(
    'a0000000-0000-0000-0000-000000000001',
    'theme.primary_color',
    '"#2563eb"'::jsonb,
    'Enterprise Brand Primary Color',
    true
),
(
    'a0000000-0000-0000-0000-000000000001',
    'queue.announcement_voice',
    '"en-IN-Wavenet-A"'::jsonb,
    'Default IVR voice model for text-to-speech',
    false
) ON CONFLICT (organization_id, key) DO NOTHING;
