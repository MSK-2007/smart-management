import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const DEMO_DOMAIN = '@demo.smartqueue.local';

function assertLocalSafeguards(): {
  supabaseUrl: string;
  serviceRoleKey: string;
  newPassword: string;
  targetEnv: string;
} {
  if (process.env.DEMO_SEED_ENABLED !== 'true') {
    throw new Error('Blocked: DEMO_SEED_ENABLED=true is required to run demo password reset.');
  }

  const targetEnv = (process.env.DEMO_SEED_TARGET || '').trim().toLowerCase();
  if (!targetEnv) {
    throw new Error('Blocked: DEMO_SEED_TARGET must be explicitly set (e.g. development or local).');
  }

  if (
    targetEnv === 'production' ||
    targetEnv === 'prod' ||
    process.env.NODE_ENV === 'production' ||
    process.env.VERCEL === '1'
  ) {
    throw new Error('Blocked: Demo password reset is strictly forbidden in production environments.');
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey || supabaseUrl.includes('mock-project')) {
    throw new Error('Missing valid SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in backend environment.');
  }

  const newPassword = process.env.DEMO_SEED_PASSWORD || '';
  if (newPassword.length < 8) {
    throw new Error('Blocked: DEMO_SEED_PASSWORD (minimum 8 characters) must be set.');
  }

  return { supabaseUrl, serviceRoleKey, newPassword, targetEnv };
}

async function main() {
  const { supabaseUrl, serviceRoleKey, newPassword, targetEnv } = assertLocalSafeguards();
  console.log(`Running local demo password reset (target: ${targetEnv})`);

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Fetch all auth users and filter strictly to @demo.smartqueue.local
  const allAuthUsers: Array<{ id: string; email?: string }> = [];
  let page = 1;
  const perPage = 200;

  while (true) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
    if (error) {
      throw new Error(`Failed listing Auth users: ${error.message}`);
    }
    const batch = data?.users || [];
    allAuthUsers.push(...batch);
    if (batch.length < perPage) break;
    page++;
  }

  const demoAuthUsers = allAuthUsers
    .filter((u) => (u.email || '').toLowerCase().endsWith(DEMO_DOMAIN))
    .sort((a, b) => (a.email || '').localeCompare(b.email || ''));

  if (demoAuthUsers.length === 0) {
    throw new Error(`No accounts ending in ${DEMO_DOMAIN} were found.`);
  }

  // Read-only lookup of roles from profiles for reporting
  const demoIds = demoAuthUsers.map((u) => u.id);
  const { data: profiles, error: profErr } = await supabaseAdmin
    .from('profiles')
    .select('id, role')
    .in('id', demoIds);

  if (profErr) {
    throw new Error(`Failed reading demo profile roles: ${profErr.message}`);
  }

  const roleById = new Map<string, string>();
  for (const p of profiles || []) {
    roleById.set(p.id, p.role);
  }

  let successCount = 0;
  let failureCount = 0;

  for (const u of demoAuthUsers) {
    const email = u.email || 'unknown';
    const role = roleById.get(u.id) || 'UNKNOWN';
    const { error: updateErr } = await supabaseAdmin.auth.admin.updateUserById(u.id, {
      password: newPassword,
    });

    if (updateErr) {
      failureCount++;
      console.log(`${email} | ${role} | FAILED (${updateErr.message})`);
    } else {
      successCount++;
      console.log(`${email} | ${role} | SUCCESS`);
    }
  }

  console.log(
    `Summary: ${successCount}/${demoAuthUsers.length} demo accounts updated, ${failureCount} failed.`
  );

  if (demoAuthUsers.length !== 19 || failureCount > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Demo password reset aborted:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
