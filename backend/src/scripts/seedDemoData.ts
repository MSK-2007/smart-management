import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const DEMO_DOMAIN = 'demo.smartqueue.local';

function assertSafetyGuards(isCleanup: boolean): {
  supabaseUrl: string;
  serviceRoleKey: string;
  demoPassword: string;
  targetEnv: string;
} {
  if (process.env.DEMO_SEED_ENABLED !== 'true') {
    throw new Error('Blocked: DEMO_SEED_ENABLED=true is required to run the demo seed.');
  }

  const targetEnv = (process.env.DEMO_SEED_TARGET || '').trim().toLowerCase();
  if (!targetEnv) {
    throw new Error('Blocked: DEMO_SEED_TARGET must be explicitly set (e.g. development or staging).');
  }
  if (targetEnv === 'production' || process.env.NODE_ENV === 'production') {
    throw new Error('Blocked: Demo seed is strictly forbidden in production environments.');
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey || supabaseUrl.includes('mock-project')) {
    throw new Error('Missing valid SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.');
  }

  const demoPassword = process.env.DEMO_SEED_PASSWORD || '';
  if (!isCleanup && demoPassword.length < 8) {
    throw new Error(
      'Blocked: DEMO_SEED_PASSWORD (min 8 chars) must be provided at runtime when seeding demo Auth accounts.'
    );
  }

  return { supabaseUrl, serviceRoleKey, demoPassword, targetEnv };
}

async function ensureDemoAuthUser(
  supabaseAdmin: any,
  email: string,
  password: string,
  firstName: string,
  lastName: string,
  role: string,
  phone?: string
): Promise<string> {
  // Look up existing profile by reserved demo email
  const { data: existingProfile } = await supabaseAdmin
    .from('profiles')
    .select('id')
    .eq('email', email)
    .maybeSingle();

  let userId = existingProfile?.id as string | undefined;

  if (!userId) {
    // Check auth users list in case profile wasn't created yet
    const { data: listed } = await supabaseAdmin.auth.admin.listUsers({ perPage: 200 });
    const foundAuth = listed?.users?.find((u: any) => (u.email || '').toLowerCase() === email.toLowerCase());
    if (foundAuth) {
      userId = foundAuth.id;
    } else {
      const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { first_name: firstName, last_name: lastName, is_demo: true },
      });
      if (createErr) throw new Error(`Auth create failed for ${email}: ${createErr.message}`);
      userId = created.user.id;
    }
  }

  const { error: profErr } = await supabaseAdmin.from('profiles').upsert({
    id: userId,
    email,
    first_name: firstName,
    last_name: lastName,
    phone: phone || null,
    role,
    is_active: true,
    metadata: { is_demo: true, demo_tag: 'SMART_QUEUE_DEMO_V1' },
  });
  if (profErr) throw new Error(`Profile upsert failed for ${email}: ${profErr.message}`);

  if (!userId) {
    throw new Error(`Could not resolve userId for ${email}`);
  }
  return userId;
}

async function cleanupDemoData(supabaseAdmin: any): Promise<void> {
  console.log('Starting safe DEMO DATA cleanup...');

  const { data: demoOrgs, error: orgFetchErr } = await supabaseAdmin
    .from('organizations')
    .select('id, name, slug, settings')
    .like('slug', 'demo-%');

  if (orgFetchErr) throw new Error(`Failed querying demo orgs: ${orgFetchErr.message}`);

  const verifiedDemoOrgs = (demoOrgs || []).filter(
    (o: any) => o.settings && o.settings.is_demo === true
  );
  const demoOrgIds = verifiedDemoOrgs.map((o: any) => o.id);

  if (demoOrgIds.length > 0) {
    for (const orgId of demoOrgIds) {
      const { data: notifs } = await supabaseAdmin
        .from('notifications')
        .select('id')
        .eq('organization_id', orgId);
      const notifIds = (notifs || []).map((n: any) => n.id);
      if (notifIds.length > 0) {
        await supabaseAdmin.from('notification_logs').delete().in('notification_id', notifIds);
      }
      await supabaseAdmin.from('notifications').delete().eq('organization_id', orgId);
      await supabaseAdmin.from('counters').update({ current_ticket_id: null }).eq('organization_id', orgId);
      await supabaseAdmin.from('queue_events').delete().eq('organization_id', orgId);
      await supabaseAdmin.from('queue_tickets').delete().eq('organization_id', orgId);
      await supabaseAdmin.from('appointments').delete().eq('organization_id', orgId);
      await supabaseAdmin.from('appointment_slots').delete().eq('organization_id', orgId);
      await supabaseAdmin.from('staff_assignments').delete().eq('organization_id', orgId);
      await supabaseAdmin.from('staff').delete().eq('organization_id', orgId);
      await supabaseAdmin.from('customers').delete().eq('organization_id', orgId);
      await supabaseAdmin.from('counters').delete().eq('organization_id', orgId);
      await supabaseAdmin.from('services').delete().eq('organization_id', orgId);
      await supabaseAdmin.from('departments').delete().eq('organization_id', orgId);

      const { data: brs } = await supabaseAdmin.from('branches').select('id').eq('organization_id', orgId);
      const brIds = (brs || []).map((b: any) => b.id);
      if (brIds.length > 0) {
        await supabaseAdmin.from('branch_settings').delete().in('branch_id', brIds);
      }
      await supabaseAdmin.from('branches').delete().eq('organization_id', orgId);
      await supabaseAdmin.from('organization_members').delete().eq('organization_id', orgId);
      await supabaseAdmin.from('organizations').delete().eq('id', orgId);
    }
  }

  // Delete only reserved @demo.smartqueue.local auth accounts & profiles
  const { data: listed } = await supabaseAdmin.auth.admin.listUsers({ perPage: 200 });
  const demoUsers = (listed?.users || []).filter((u: any) =>
    (u.email || '').toLowerCase().endsWith(`@${DEMO_DOMAIN}`)
  );

  for (const u of demoUsers) {
    await supabaseAdmin.from('profiles').delete().eq('id', u.id);
    await supabaseAdmin.auth.admin.deleteUser(u.id);
  }

  console.log(
    `Cleanup complete: removed ${verifiedDemoOrgs.length} demo organization(s) and ${demoUsers.length} demo Auth user(s).`
  );
}

async function seedDemoData(supabaseAdmin: any, demoPassword: string): Promise<void> {
  console.log('Seeding idempotent Smart Queue 2.0 DEMO DATA...');

  const orgSpecs = [
    {
      slug: 'demo-sahyadri-hospital',
      code: 'DEMO-SMH',
      name: '[DEMO] Sahyadri Multispecialty Hospital',
      type: 'HOSPITAL',
      branches: [
        {
          code: 'DEMO-SMH-IND',
          name: 'Indiranagar Main Campus',
          address_line1: '100 Feet Road, HAL 2nd Stage',
          city: 'Bengaluru',
          state: 'Karnataka',
          postal_code: '560038',
          departments: [
            { code: 'GM', name: 'General Medicine', prefix: 'GM' },
            { code: 'CR', name: 'Cardiology', prefix: 'CR' },
          ],
        },
        {
          code: 'DEMO-SMH-MYS',
          name: 'Mysuru Vijayanagar Wing',
          address_line1: '42 Kalidasa Road, Vijayanagar',
          city: 'Mysuru',
          state: 'Karnataka',
          postal_code: '570017',
          departments: [
            { code: 'OR', name: 'Orthopedics', prefix: 'OR' },
            { code: 'PD', name: 'Pediatrics', prefix: 'PD' },
          ],
        },
        {
          code: 'DEMO-SMH-MNG',
          name: 'Mangaluru Coastal Center',
          address_line1: '18 MG Road, Ballalbagh',
          city: 'Mangaluru',
          state: 'Karnataka',
          postal_code: '575003',
          departments: [
            { code: 'LB', name: 'Diagnostics & Lab', prefix: 'LB' },
            { code: 'GM', name: 'General Medicine', prefix: 'GM' },
          ],
        },
      ],
    },
    {
      slug: 'demo-kaveri-diagnostics',
      code: 'DEMO-KDC',
      name: '[DEMO] Kaveri Diagnostics & Care',
      type: 'CLINIC',
      branches: [
        {
          code: 'DEMO-KDC-KOR',
          name: 'Koramangala 4th Block',
          address_line1: '80 Feet Road, Koramangala',
          city: 'Bengaluru',
          state: 'Karnataka',
          postal_code: '560034',
          departments: [
            { code: 'LB', name: 'Pathology & Lab', prefix: 'LB' },
            { code: 'RD', name: 'Radiology & Imaging', prefix: 'RD' },
          ],
        },
        {
          code: 'DEMO-KDC-JAY',
          name: 'Jayanagar 3rd Block',
          address_line1: '11th Main Road, Jayanagar',
          city: 'Bengaluru',
          state: 'Karnataka',
          postal_code: '560011',
          departments: [
            { code: 'GM', name: 'Preventive Health', prefix: 'PH' },
            { code: 'CR', name: 'Cardiac Screening', prefix: 'CS' },
          ],
        },
      ],
    },
    {
      slug: 'demo-indiranagar-heart',
      code: 'DEMO-IHE',
      name: '[DEMO] Indiranagar Heart & Eye Institute',
      type: 'HOSPITAL',
      branches: [
        {
          code: 'DEMO-IHE-WHT',
          name: 'Whitefield Specialty Hub',
          address_line1: 'ITPL Main Road, Whitefield',
          city: 'Bengaluru',
          state: 'Karnataka',
          postal_code: '560066',
          departments: [
            { code: 'OP', name: 'Ophthalmology', prefix: 'OP' },
            { code: 'CR', name: 'Interventional Cardiology', prefix: 'IC' },
          ],
        },
        {
          code: 'DEMO-IHE-HUB',
          name: 'Hubballi Vidyanagar Clinic',
          address_line1: 'PB Road, Vidyanagar',
          city: 'Hubballi',
          state: 'Karnataka',
          postal_code: '580021',
          departments: [
            { code: 'OP', name: 'Optometry & Retina', prefix: 'OR' },
            { code: 'GM', name: 'Outpatient Triage', prefix: 'OT' },
          ],
        },
      ],
    },
  ];

  const orgRecords: any[] = [];
  const branchRecords: any[] = [];
  const deptRecords: any[] = [];
  const serviceRecords: any[] = [];
  const counterRecords: any[] = [];

  for (const orgSpec of orgSpecs) {
    const { data: org, error: orgErr } = await supabaseAdmin
      .from('organizations')
      .upsert(
        {
          name: orgSpec.name,
          slug: orgSpec.slug,
          code: orgSpec.code,
          is_active: true,
          settings: { is_demo: true, demo_tag: 'SMART_QUEUE_DEMO_V1', organization_type: orgSpec.type },
        },
        { onConflict: 'slug' }
      )
      .select()
      .single();
    if (orgErr) throw new Error(`Org upsert failed (${orgSpec.slug}): ${orgErr.message}`);
    orgRecords.push(org);

    for (const brSpec of orgSpec.branches) {
      const { data: branch, error: brErr } = await supabaseAdmin
        .from('branches')
        .upsert(
          {
            organization_id: org.id,
            name: brSpec.name,
            code: brSpec.code,
            address_line1: brSpec.address_line1,
            city: brSpec.city,
            state: brSpec.state,
            postal_code: brSpec.postal_code,
            country: 'India',
            is_active: true,
          },
          { onConflict: 'organization_id,code' }
        )
        .select()
        .single();
      if (brErr) throw new Error(`Branch upsert failed (${brSpec.code}): ${brErr.message}`);
      branchRecords.push({ ...branch, orgId: org.id });

      await supabaseAdmin.from('branch_settings').upsert(
        {
          branch_id: branch.id,
          allow_appointments: true,
          allow_walk_ins: true,
          timezone: 'Asia/Kolkata',
          default_slot_capacity: 4,
        },
        { onConflict: 'branch_id' }
      );

      // 3 counters per branch = 21 counters
      for (let cNum = 1; cNum <= 3; cNum++) {
        const cStatus = cNum === 1 ? 'OCCUPIED' : cNum === 2 ? 'AVAILABLE' : 'AVAILABLE';
        const { data: counter, error: cErr } = await supabaseAdmin
          .from('counters')
          .upsert(
            {
              organization_id: org.id,
              branch_id: branch.id,
              name: `Counter ${cNum}`,
              number: String(cNum),
              status: cStatus,
              is_active: true,
            },
            { onConflict: 'branch_id,number' }
          )
          .select()
          .single();
        if (cErr) throw new Error(`Counter upsert failed: ${cErr.message}`);
        counterRecords.push(counter);
      }

      // 2 departments per branch = 14 departments
      for (const dSpec of brSpec.departments) {
        const { data: dept, error: dErr } = await supabaseAdmin
          .from('departments')
          .upsert(
            {
              organization_id: org.id,
              branch_id: branch.id,
              name: dSpec.name,
              code: dSpec.code,
              is_active: true,
            },
            { onConflict: 'branch_id,code' }
          )
          .select()
          .single();
        if (dErr) throw new Error(`Department upsert failed: ${dErr.message}`);
        deptRecords.push(dept);

        // 3 services per department = 42 services
        const svcTemplates = [
          { suffix: 'Consultation', code: `${dSpec.code}1`, prefix: dSpec.prefix, dur: 12 },
          { suffix: 'Follow-Up', code: `${dSpec.code}2`, prefix: `${dSpec.prefix}F`, dur: 8 },
          { suffix: 'Priority Assessment', code: `${dSpec.code}3`, prefix: `${dSpec.prefix}P`, dur: 15 },
        ];
        for (const sSpec of svcTemplates) {
          const { data: svc, error: sErr } = await supabaseAdmin
            .from('services')
            .upsert(
              {
                organization_id: org.id,
                department_id: dept.id,
                name: `${dSpec.name} ${sSpec.suffix}`,
                code: sSpec.code,
                prefix: sSpec.prefix,
                estimated_duration_minutes: sSpec.dur,
                is_active: true,
              },
              { onConflict: 'department_id,code' }
            )
            .select()
            .single();
          if (sErr) throw new Error(`Service upsert failed: ${sErr.message}`);
          serviceRecords.push({ ...svc, branchId: branch.id });
        }
      }
    }
  }

  // 2. Staff & Auth accounts: 1 SUPER_ADMIN + 2 ADMIN + 3 BRANCH_MANAGER + 10 STAFF = 16
  const superAdminUid = await ensureDemoAuthUser(
    supabaseAdmin,
    `superadmin@${DEMO_DOMAIN}`,
    demoPassword,
    'Demo',
    'SuperAdmin',
    'SUPER_ADMIN'
  );

  const staffSpecs = [
    { email: `admin.sahyadri@${DEMO_DOMAIN}`, first: 'Dr. Rajesh', last: 'Murthy', role: 'ADMIN', orgIdx: 0, brIdx: 0, empId: 'DEMO-ADM-01' },
    { email: `admin.kaveri@${DEMO_DOMAIN}`, first: 'Dr. Nandini', last: 'Rao', role: 'ADMIN', orgIdx: 1, brIdx: 3, empId: 'DEMO-ADM-02' },
    { email: `manager.indiranagar@${DEMO_DOMAIN}`, first: 'Suresh', last: 'Kamath', role: 'BRANCH_MANAGER', orgIdx: 0, brIdx: 0, empId: 'DEMO-MGR-01' },
    { email: `manager.koramangala@${DEMO_DOMAIN}`, first: 'Lakshmi', last: 'Shenoy', role: 'BRANCH_MANAGER', orgIdx: 1, brIdx: 3, empId: 'DEMO-MGR-02' },
    { email: `manager.whitefield@${DEMO_DOMAIN}`, first: 'Prakash', last: 'Pai', role: 'BRANCH_MANAGER', orgIdx: 2, brIdx: 5, empId: 'DEMO-MGR-03' },
  ];

  for (let i = 1; i <= 10; i++) {
    const brIdx = (i - 1) % branchRecords.length;
    const br = branchRecords[brIdx];
    const orgIdx = orgRecords.findIndex((o) => o.id === br.organization_id);
    staffSpecs.push({
      email: `staff${i}@${DEMO_DOMAIN}`,
      first: `Staff${i}`,
      last: ['Kulkarni', 'Nair', 'Shetty', 'Desai', 'Menon', 'Hegde', 'Bhat', 'Patil', 'Gowda', 'Iyer'][i - 1],
      role: 'STAFF',
      orgIdx,
      brIdx,
      empId: `DEMO-STF-${String(i).padStart(2, '0')}`,
    });
  }

  const staffUsers: { userId: string; staffId: string; orgId: string; branchId: string; counterId: string; email: string; role: string }[] = [];

  for (const sp of staffSpecs) {
    const org = orgRecords[sp.orgIdx];
    const branch = branchRecords[sp.brIdx];
    const branchCounters = counterRecords.filter((c) => c.branch_id === branch.id);
    const counter = branchCounters[0];

    const userId = await ensureDemoAuthUser(
      supabaseAdmin,
      sp.email,
      demoPassword,
      sp.first,
      sp.last,
      sp.role
    );

    await supabaseAdmin.from('organization_members').upsert(
      {
        organization_id: org.id,
        user_id: userId,
        role: sp.role,
        is_primary: true,
      },
      { onConflict: 'organization_id,user_id' }
    );

    const { data: staffRow, error: stErr } = await supabaseAdmin
      .from('staff')
      .upsert(
        {
          organization_id: org.id,
          branch_id: branch.id,
          user_id: userId,
          employee_id: sp.empId,
          status: 'ACTIVE',
        },
        { onConflict: 'organization_id,employee_id' }
      )
      .select()
      .single();
    if (stErr) throw new Error(`Staff upsert failed (${sp.email}): ${stErr.message}`);

    // Assign counter idempotently
    const { data: existingAssign } = await supabaseAdmin
      .from('staff_assignments')
      .select('id')
      .eq('staff_id', staffRow.id)
      .eq('counter_id', counter.id)
      .maybeSingle();
    if (!existingAssign) {
      await supabaseAdmin.from('staff_assignments').insert({
        organization_id: org.id,
        branch_id: branch.id,
        staff_id: staffRow.id,
        counter_id: counter.id,
        is_primary: true,
      });
    }

    staffUsers.push({
      userId,
      staffId: staffRow.id,
      orgId: org.id,
      branchId: branch.id,
      counterId: counter.id,
      email: sp.email,
      role: sp.role,
    });
  }

  // 3. 15 Fictional Customers (first 3 also get Demo Auth Customer accounts)
  const customerNames = [
    ['Aarav', 'Kulkarni'],
    ['Diya', 'Nair'],
    ['Rohan', 'Deshmukh'],
    ['Ananya', 'Iyer'],
    ['Vikramaditya', 'Rao'],
    ['Meera', 'Krishnan'],
    ['Karthik', 'Shetty'],
    ['Priya', 'Menon'],
    ['Siddharth', 'Joshi'],
    ['Kavya', 'Hegde'],
    ['Arjun', 'Bhat'],
    ['Sneha', 'Patil'],
    ['Nikhil', 'Gowda'],
    ['Pooja', 'Sharma'],
    ['Aditya', 'Verma'],
  ];

  const customerRecords: any[] = [];
  for (let i = 0; i < customerNames.length; i++) {
    const [first, last] = customerNames[i];
    const email = `patient${i + 1}@${DEMO_DOMAIN}`;
    const phone = `+91900001${String(i + 1).padStart(4, '0')}`;
    const org = orgRecords[i % orgRecords.length];

    let authUserId: string | null = null;
    if (i < 3) {
      authUserId = await ensureDemoAuthUser(
        supabaseAdmin,
        email,
        demoPassword,
        first,
        last,
        'CUSTOMER',
        phone
      );
    }

    const { data: existingCust } = await supabaseAdmin
      .from('customers')
      .select('*')
      .eq('organization_id', org.id)
      .eq('phone', phone)
      .maybeSingle();

    if (existingCust) {
      customerRecords.push(existingCust);
    } else {
      const { data: newCust, error: custErr } = await supabaseAdmin
        .from('customers')
        .insert({
          organization_id: org.id,
          user_id: authUserId,
          full_name: `[DEMO] ${first} ${last}`,
          phone,
          email,
        })
        .select()
        .single();
      if (custErr) throw new Error(`Customer insert failed (${email}): ${custErr.message}`);
      customerRecords.push(newCust);
    }
  }

  // 4. 28 Queue Tickets across all 6 statuses
  const ticketStatuses = [
    'WAITING', 'WAITING', 'WAITING', 'WAITING', 'WAITING', 'WAITING', 'WAITING', 'WAITING', 'WAITING', 'WAITING',
    'CALLED', 'CALLED', 'CALLED', 'CALLED',
    'SERVING', 'SERVING', 'SERVING', 'SERVING',
    'COMPLETED', 'COMPLETED', 'COMPLETED', 'COMPLETED', 'COMPLETED', 'COMPLETED',
    'CANCELLED', 'CANCELLED',
    'NO_SHOW', 'NO_SHOW',
  ];

  const now = Date.now();
  const ticketRecords: any[] = [];

  for (let i = 0; i < ticketStatuses.length; i++) {
    const demoKey = `[DEMO_SEED_KEY:ticket_${String(i + 1).padStart(2, '0')}]`;
    const status = ticketStatuses[i];
    const cust = customerRecords[i % customerRecords.length];
    const orgBranches = branchRecords.filter((b) => b.organization_id === cust.organization_id);
    const branch = orgBranches[i % orgBranches.length];
    const brServices = serviceRecords.filter((s) => s.branchId === branch.id);
    const svc = brServices[i % brServices.length];
    const brCounters = counterRecords.filter((c) => c.branch_id === branch.id);
    const counter = brCounters[i % brCounters.length];

    const { data: existingTicket } = await supabaseAdmin
      .from('queue_tickets')
      .select('*')
      .eq('organization_id', cust.organization_id)
      .eq('notes', demoKey)
      .maybeSingle();

    if (existingTicket) {
      ticketRecords.push(existingTicket);
      continue;
    }

    const seq = 101 + i;
    const ticketNumber = `${svc.prefix}-${seq}`;
    const issuedAt = new Date(now - (45 - i) * 60_000).toISOString();
    const calledAt = ['CALLED', 'SERVING', 'COMPLETED', 'NO_SHOW'].includes(status)
      ? new Date(now - (35 - i) * 60_000).toISOString()
      : null;
    const servingStartedAt = ['SERVING', 'COMPLETED'].includes(status)
      ? new Date(now - (30 - i) * 60_000).toISOString()
      : null;
    const completedAt = ['COMPLETED', 'CANCELLED', 'NO_SHOW'].includes(status)
      ? new Date(now - (18 - Math.min(i, 17)) * 60_000).toISOString()
      : null;

    const { data: ticket, error: tErr } = await supabaseAdmin
      .from('queue_tickets')
      .insert({
        organization_id: cust.organization_id,
        branch_id: branch.id,
        department_id: svc.department_id,
        service_id: svc.id,
        customer_id: cust.id,
        counter_id: ['CALLED', 'SERVING', 'COMPLETED'].includes(status) ? counter.id : null,
        ticket_number: ticketNumber,
        daily_sequence: seq,
        priority_level: i % 7 === 0 ? 'SENIOR_CITIZEN' : 'REGULAR',
        status,
        notes: demoKey,
        issued_at: issuedAt,
        called_at: calledAt,
        service_started_at: servingStartedAt,
        service_completed_at: completedAt,
      })
      .select()
      .single();
    if (tErr) throw new Error(`Ticket insert failed (${demoKey}): ${tErr.message}`);
    ticketRecords.push(ticket);

    if (status === 'SERVING') {
      await supabaseAdmin
        .from('counters')
        .update({ current_ticket_id: ticket.id, status: 'OCCUPIED' })
        .eq('id', counter.id);
    }
  }

  // 5. 12 Appointments across statuses
  const apptStatuses = [
    'CONFIRMED', 'CONFIRMED', 'CONFIRMED', 'CONFIRMED', 'CONFIRMED',
    'CHECKED_IN', 'CHECKED_IN',
    'COMPLETED', 'COMPLETED', 'COMPLETED',
    'CANCELLED', 'CANCELLED',
  ];
  const todayStr = new Date().toISOString().split('T')[0];
  const tomorrowStr = new Date(now + 86_400_000).toISOString().split('T')[0];
  const yesterdayStr = new Date(now - 86_400_000).toISOString().split('T')[0];

  for (let i = 0; i < apptStatuses.length; i++) {
    const demoKey = `[DEMO_SEED_KEY:appt_${String(i + 1).padStart(2, '0')}]`;
    const status = apptStatuses[i];
    const cust = customerRecords[i % customerRecords.length];
    const orgBranches = branchRecords.filter((b) => b.organization_id === cust.organization_id);
    const branch = orgBranches[i % orgBranches.length];
    const brServices = serviceRecords.filter((s) => s.branchId === branch.id);
    const svc = brServices[i % brServices.length];

    const { data: existingAppt } = await supabaseAdmin
      .from('appointments')
      .select('id')
      .eq('organization_id', cust.organization_id)
      .eq('notes', demoKey)
      .maybeSingle();

    if (existingAppt) continue;

    const apptDate = status === 'CONFIRMED' ? tomorrowStr : status === 'CHECKED_IN' ? todayStr : yesterdayStr;
    const hour = 9 + (i % 6);
    const startTime = `${String(hour).padStart(2, '0')}:00:00`;
    const endTime = `${String(hour).padStart(2, '0')}:30:00`;

    const { error: aErr } = await supabaseAdmin.from('appointments').insert({
      organization_id: cust.organization_id,
      branch_id: branch.id,
      department_id: svc.department_id,
      service_id: svc.id,
      customer_id: cust.id,
      appointment_date: apptDate,
      start_time: startTime,
      end_time: endTime,
      status,
      notes: demoKey,
    });
    if (aErr) throw new Error(`Appointment insert failed (${demoKey}): ${aErr.message}`);
  }

  // 6. 12 Notifications (mix of read DELIVERED and unread SENT)
  const demoAuthCustomers = customerRecords.filter((c) => Boolean(c.user_id));
  for (let i = 0; i < 12; i++) {
    const cust = demoAuthCustomers[i % demoAuthCustomers.length];
    const subject = `[DEMO] ${i % 2 === 0 ? 'Ticket Status Update' : 'Appointment Reminder'} #${i + 1}`;
    const recipient = `in-app:${cust.user_id}`;

    const { data: existingNotif } = await supabaseAdmin
      .from('notifications')
      .select('id')
      .eq('customer_id', cust.id)
      .eq('subject', subject)
      .maybeSingle();
    if (existingNotif) continue;

    const { error: nErr } = await supabaseAdmin.from('notifications').insert({
      organization_id: cust.organization_id,
      customer_id: cust.id,
      channel: 'EMAIL',
      recipient,
      subject,
      content:
        i % 2 === 0
          ? 'Your demo queue token is approaching the counter. Please stay near the waiting area.'
          : 'Reminder: You have an upcoming demo appointment scheduled at Sahyadri / Kaveri Healthcare.',
      status: i % 3 === 0 ? 'DELIVERED' : 'SENT',
    });
    if (nErr) throw new Error(`Notification insert failed: ${nErr.message}`);
  }

  console.log(
    `Demo seed complete: ${orgRecords.length} orgs, ${branchRecords.length} branches, ${deptRecords.length} depts, ${serviceRecords.length} services, ${counterRecords.length} counters, ${staffUsers.length + 1} staff/admin auth accounts, ${customerRecords.length} customers, ${ticketRecords.length} tickets, 12 appointments, 12 notifications.`
  );
  console.log(`Super Admin demo login: superadmin@${DEMO_DOMAIN}`);
}

async function main() {
  const isCleanup = process.argv.includes('--cleanup');
  const { supabaseUrl, serviceRoleKey, demoPassword, targetEnv } = assertSafetyGuards(isCleanup);

  console.log(`Target environment: ${targetEnv} (${supabaseUrl})`);
  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  if (isCleanup) {
    await cleanupDemoData(supabaseAdmin);
  } else {
    await seedDemoData(supabaseAdmin, demoPassword);
  }
}

main().catch((err) => {
  console.error('❌ Demo seed error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
