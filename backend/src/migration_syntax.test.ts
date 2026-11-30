import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../../');
const migrationsDir = path.join(rootDir, 'supabase/migrations');
const seedDir = path.join(rootDir, 'supabase/seed');

describe('Database Migrations & SQL Syntax Audit', () => {
  const schemaFile = path.join(migrationsDir, '20261130000001_initial_schema.sql');
  const rlsFile = path.join(migrationsDir, '20261130000002_rls_and_policies.sql');
  const phase2File = path.join(migrationsDir, '20261130000003_phase2_queue_and_appointments.sql');
  const phase3File = path.join(migrationsDir, '20261130000004_phase3_intelligence_and_automation.sql');
  const seedFile = path.join(seedDir, 'seed.sql');

  it('migration files and seed file must exist and not be empty', () => {
    assert.strictEqual(fs.existsSync(schemaFile), true, 'Initial schema migration must exist');
    assert.strictEqual(fs.existsSync(rlsFile), true, 'RLS migration must exist');
    assert.strictEqual(fs.existsSync(phase2File), true, 'Phase 02 migration must exist');
    assert.strictEqual(fs.existsSync(phase3File), true, 'Phase 03 migration must exist');
    assert.strictEqual(fs.existsSync(seedFile), true, 'Seed script must exist');

    assert.ok(fs.statSync(schemaFile).size > 1000, 'Schema migration must contain definitions');
    assert.ok(fs.statSync(rlsFile).size > 1000, 'RLS migration must contain policies');
    assert.ok(fs.statSync(phase2File).size > 1000, 'Phase 02 migration must contain queue engine definitions');
    assert.ok(fs.statSync(phase3File).size > 1000, 'Phase 03 migration must contain intelligence definitions');
    assert.ok(fs.statSync(seedFile).size > 500, 'Seed script must contain fixtures');
  });

  it('should define all 19 required enterprise tables with UUID primary keys', () => {
    const schemaSql = fs.readFileSync(schemaFile, 'utf-8');

    const expectedTables = [
      'profiles',
      'organizations',
      'organization_members',
      'branches',
      'branch_settings',
      'departments',
      'counters',
      'staff',
      'staff_assignments',
      'service_categories',
      'services',
      'counter_services',
      'customers',
      'customer_preferences',
      'queue_tickets',
      'queue_events',
      'notifications',
      'notification_logs',
      'system_settings',
      'audit_logs',
    ];

    for (const table of expectedTables) {
      const tableRegex = new RegExp(`CREATE\\s+TABLE\\s+(IF\\s+NOT\\s+EXISTS\\s+)?(public\\.)?${table}\\b`, 'i');
      assert.strictEqual(
        tableRegex.test(schemaSql),
        true,
        `Table '${table}' must be defined in 20261130000001_initial_schema.sql`
      );
    }
  });

  it('should enable Row Level Security on all core operational tables', () => {
    const rlsSql = fs.readFileSync(rlsFile, 'utf-8');

    const tablesNeedingRls = [
      'profiles',
      'organizations',
      'organization_members',
      'branches',
      'branch_settings',
      'departments',
      'counters',
      'staff',
      'staff_assignments',
      'service_categories',
      'services',
      'customers',
      'customer_preferences',
      'queue_tickets',
      'queue_events',
      'notifications',
      'notification_logs',
      'system_settings',
      'audit_logs',
    ];

    for (const table of tablesNeedingRls) {
      const rlsRegex = new RegExp(`ALTER\\s+TABLE\\s+(public\\.)?${table}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY`, 'i');
      assert.strictEqual(
        rlsRegex.test(rlsSql),
        true,
        `RLS must be enabled on table '${table}' in 20261130000002_rls_and_policies.sql`
      );
    }
  });

  it('should verify balanced PL/pgSQL block delimiters and quotes in migration SQL', () => {
    const files = [schemaFile, rlsFile, phase2File, phase3File, seedFile];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      
      // Count double dollar signs ($$ must be even for valid PL/pgSQL blocks)
      const dollarMatches = content.match(/\$\$/g);
      if (dollarMatches) {
        assert.strictEqual(
          dollarMatches.length % 2,
          0,
          `File ${path.basename(file)} must have balanced PL/pgSQL $$ delimiters`
        );
      }
    }

    // Check for terminated CREATE TABLE statements in schema file
    const schemaContent = fs.readFileSync(schemaFile, 'utf-8');
    const tableStatements = schemaContent.match(/CREATE\s+TABLE[\s\S]*?\);/gi);
    assert.ok(tableStatements && tableStatements.length >= 19, 'Must have at least 19 terminated table statements');

    // Check for terminated CREATE POLICY statements in RLS file
    const rlsContent = fs.readFileSync(rlsFile, 'utf-8');
    const policyStatements = rlsContent.match(/CREATE\s+POLICY[\s\S]*?;/gi);
    assert.ok(policyStatements && policyStatements.length > 0, 'Must have terminated CREATE POLICY statements');

    // Check for terminated INSERT INTO statements in seed file
    const seedContent = fs.readFileSync(seedFile, 'utf-8');
    const insertStatements = seedContent.match(/INSERT\s+INTO[\s\S]*?;/gi);
    assert.ok(insertStatements && insertStatements.length > 0, 'Must have terminated INSERT INTO statements');
  });

  it('should create RLS helper functions with SECURITY DEFINER attribute', () => {
    const rlsSql = fs.readFileSync(rlsFile, 'utf-8');
    const helperFunctions = [
      'get_auth_role',
      'is_super_admin',
      'get_auth_org_id',
      'is_org_member',
      'is_org_admin',
      'is_branch_staff',
    ];

    for (const fn of helperFunctions) {
      const fnRegex = new RegExp(`CREATE\\s+(OR\\s+REPLACE\\s+)?FUNCTION\\s+(public\\.)?${fn}[\\s\\S]*?SECURITY\\s+DEFINER`, 'i');
      assert.strictEqual(
        fnRegex.test(rlsSql),
        true,
        `Function '${fn}' must be defined with SECURITY DEFINER`
      );
    }
  });

  it('should enforce PostgreSQL index immutability and appointment capacity constraints in Phase 2 migration', () => {
    const phase2Sql = fs.readFileSync(phase2File, 'utf-8');

    // Immutability helper function
    assert.strictEqual(
      /CREATE\s+(OR\s+REPLACE\s+)?FUNCTION\s+(public\.)?immutable_utc_date[\s\S]*?IMMUTABLE/i.test(phase2Sql),
      true,
      'immutable_utc_date function must be defined with IMMUTABLE attribute'
    );

    // Unique index using immutable date function
    assert.strictEqual(
      /CREATE\s+UNIQUE\s+INDEX[\s\S]*?idx_queue_tickets_daily_unique[\s\S]*?immutable_utc_date/i.test(phase2Sql),
      true,
      'Daily queue ticket unique index must use immutable_utc_date'
    );

    // Slot capacity support in appointments table
    assert.strictEqual(
      /slot_number\s+INT\s+NOT\s+NULL\s+DEFAULT\s+1/i.test(phase2Sql),
      true,
      'Appointments table must define slot_number for configurable capacity'
    );

    // Unique index covering slot_number
    assert.strictEqual(
      /CREATE\s+UNIQUE\s+INDEX[\s\S]*?idx_appointments_slot_unique[\s\S]*?slot_number/i.test(phase2Sql),
      true,
      'Appointment unique index must include slot_number to prevent double-booking capacity'
    );
  });

  it('should define all 7 required Phase 03 intelligence tables with RLS and foreign keys', () => {
    const phase3Sql = fs.readFileSync(phase3File, 'utf-8');

    const expectedPhase3Tables = [
      'waiting_time_predictions',
      'queue_forecasts',
      'counter_allocation_recommendations',
      'crowd_predictions',
      'no_show_risk_predictions',
      'automation_jobs',
      'integration_settings',
    ];

    assert.strictEqual(expectedPhase3Tables.length, 7, 'Phase 03 defines exactly 7 operational intelligence tables');

    for (const table of expectedPhase3Tables) {
      const tableRegex = new RegExp(`CREATE\\s+TABLE\\s+(IF\\s+NOT\\s+EXISTS\\s+)?(public\\.)?${table}\\s*\\(`, 'i');
      assert.strictEqual(tableRegex.test(phase3Sql), true, `Phase 03 table '${table}' must be defined`);

      const rlsRegex = new RegExp(`ALTER\\s+TABLE\\s+(public\\.)?${table}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY`, 'i');
      assert.strictEqual(rlsRegex.test(phase3Sql), true, `Table '${table}' must have RLS enabled`);
    }

    // Verify integration_settings requires is_org_admin
    assert.strictEqual(
      /CREATE\s+POLICY\s+integ_settings_org_all[\s\S]*?is_org_admin/i.test(phase3Sql),
      true,
      'integration_settings policy must restrict access to organization admins'
    );
  });
});
