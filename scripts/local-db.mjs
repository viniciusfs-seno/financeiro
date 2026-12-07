import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import pg from 'pg';

export const container = 'supabase_db_financeiro-s0-test';
const root = fileURLToPath(new URL('../', import.meta.url));
const cliEnvironment = { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1', DO_NOT_TRACK: '1' };
// Exact M1 signatures, covered by recurrence-http/recovery/concurrency tests.
// This only classifies the expected authenticated-definer advisor notice;
// it does not grant privileges, bypass a finding category, or allow overloads.
const recurrenceRpcSignatures = new Map([
  ['create_personal_recurrence','p_terms jsonb, p_schedule jsonb'],
  ['revise_personal_recurrence','p_series_id uuid, p_segment_id uuid, p_from_ordinal jsonb, p_terms jsonb, p_reason jsonb'],
  ['replace_personal_recurrence_schedule','p_series_id uuid, p_segment_id uuid, p_cutoff_on jsonb, p_schedule jsonb, p_terms jsonb, p_reason jsonb'],
  ['set_personal_recurrence_lifecycle','p_series_id uuid, p_segment_id uuid, p_action text, p_from_ordinal jsonb, p_until_ordinal jsonb, p_reason jsonb'],
  ['reschedule_personal_recurrence_occurrence','p_key jsonb, p_adjusted_on jsonb, p_reason jsonb'],
  ['set_personal_recurrence_due','p_key jsonb, p_mode text, p_due_minor jsonb, p_reason jsonb'],
  ['waive_personal_recurrence_occurrence','p_key jsonb, p_reason jsonb, p_supplier_waiver_confirmed jsonb'],
  ['rebate_personal_recurrence_due','p_key jsonb, p_due_minor jsonb, p_reason jsonb, p_supplier_reduction_confirmed jsonb'],
  ['reopen_personal_recurrence_occurrence','p_key jsonb, p_due jsonb, p_reason jsonb'],
  ['allocate_personal_recurrence_evidence','p_key jsonb, p_allocations jsonb, p_due_confirmation jsonb, p_override jsonb, p_accept_excess jsonb, p_reason jsonb'],
  ['release_personal_recurrence_evidence','p_key jsonb, p_allocation_ids jsonb, p_reason jsonb'],
  ['rebind_personal_recurrence_evidence','p_key jsonb, p_previous_allocation_id uuid, p_replacement jsonb, p_override jsonb, p_reason jsonb'],
  ['close_personal_recurrence_by_refund','p_key jsonb, p_proofs jsonb, p_obligation_closed_confirmed jsonb, p_reason jsonb'],
  ['revise_personal_recurrence_occurrence_terms','p_key jsonb, p_override jsonb, p_intent text, p_reason jsonb'],
].map(([name,args])=>[name,'p_request_id uuid, p_expected jsonb, p_review jsonb, '+args]).concat([
  ['preview_personal_recurrence_command','p_command text, p_arguments jsonb, p_expected jsonb'],
  ['get_personal_recurrence_series','p_series_id uuid, p_cursor jsonb, p_page_size integer'],
  ['get_personal_recurrence_calendar','p_range jsonb, p_cutoff jsonb, p_filters jsonb, p_cursor jsonb, p_page_size integer'],
  ['get_personal_recurrence_occurrence','p_key jsonb, p_cutoff jsonb'],
  ['get_personal_recurrence_history','p_series_id uuid, p_key jsonb, p_cursor jsonb, p_page_size integer'],
  ['get_personal_recurrence_receipt','p_request_id uuid'],
]));
// Central: exact reviewed signatures. Authorization/ACL, HTTP types, immutable
// manifests, COMMIT and shared-origin races have local regression coverage.
// This classifies only the expected authenticated-definer advisor notice.
const centralRpcSignatures = new Map([
  ['preview_personal_central_command','p_action text, p_obligation_id jsonb, p_data jsonb, p_expected jsonb'],
  ['mutate_personal_payable','p_request_id jsonb, p_action text, p_obligation_id jsonb, p_data jsonb, p_expected jsonb, p_review jsonb'],
  ['set_personal_reminder_preferences','p_request_id jsonb, p_data jsonb, p_expected jsonb, p_review jsonb'],
  ['set_personal_reminder_state','p_request_id jsonb, p_data jsonb, p_expected jsonb, p_review jsonb'],
  ['get_personal_central_context',''],
  ['get_personal_payable','p_obligation_id jsonb, p_cutoff jsonb'],
  ['get_personal_central_reminder','p_target jsonb'],
  ['get_personal_central_receipt','p_request_id jsonb'],
  ['get_personal_payables','p_from jsonb, p_to jsonb, p_cursor jsonb, p_limit integer'],
  ['get_personal_central_history','p_obligation_id jsonb, p_cursor jsonb, p_limit integer'],
  ['get_personal_central_reminders','p_targets jsonb'],
  ['get_personal_central_origins','p_kind text, p_ids jsonb'],
]);
// M3: exact owner-only wrappers, reviewed with real SQL/HTTP A/B/anonymous,
// closed original JSON types, replay and deferred COMMIT tests. This classifies
// the expected Splinter notice only; no wildcard exemptions or privilege grants.
const planningRpcSignatures = new Map([
 ['get_personal_planning_context',''],
 ['preview_personal_planning_command','p_action text, p_resource_id jsonb, p_kind text, p_body jsonb, p_expected jsonb, p_reason jsonb'],
 ['mutate_personal_planning','p_request_id jsonb, p_action text, p_resource_id jsonb, p_kind text, p_body jsonb, p_expected jsonb, p_reason jsonb, p_review jsonb'],
 ['get_personal_financial_projection','p_query jsonb'],
 ['get_personal_planning_resources','p_kind text, p_cursor jsonb, p_limit integer'],
 ['suggest_personal_goal_distribution','p_scenario text'],
 ['get_personal_planning_receipt','p_request_id jsonb'],
 ['get_personal_planning_history','p_resource_id jsonb, p_before jsonb, p_limit integer'],
 ['preview_personal_goal_distribution','p_account_id jsonb, p_suggestion jsonb, p_expected jsonb, p_reason jsonb'],
 ['accept_personal_goal_distribution','p_request_id jsonb, p_account_id jsonb, p_suggestion jsonb, p_expected jsonb, p_reason jsonb, p_review jsonb'],
 ['get_personal_planning_resource','p_resource_id jsonb'],
 ['simulate_personal_planned_purchase','p_purchase_id jsonb, p_from jsonb, p_to jsonb'],
 ['get_personal_planning_children','p_parent_id jsonb, p_kind text, p_cursor jsonb, p_limit integer'],
]);
export function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', ...options });
  if (result.error || result.status !== 0) {
    throw new Error(`${command} failed: ${result.error?.message ?? result.stderr ?? result.stdout}`);
  }
  return result.stdout;
}

// Never accepts DATABASE_URL, a remote host, or a container name from the environment.
export function validateLocalContainer(details) {
  if (details?.Name !== `/${container}` ||
      details.Config?.Labels?.['com.supabase.cli.project'] !== 'financeiro-s0-test') {
    throw new Error('Not the disposable Financeiro S0 container');
  }
  const binding = details.NetworkSettings?.Ports?.['5432/tcp']?.find(p =>
    ['127.0.0.1', '0.0.0.0'].includes(p.HostIp));
  if (binding?.HostPort !== '15422') throw new Error('Unexpected local database port');
}
export async function connect() {
  const details = JSON.parse(run('docker', ['inspect', container]))[0];
  validateLocalContainer(details);
  const client = new pg.Client({ host: '127.0.0.1', port: 15422, database: 'postgres',
    user: 'postgres', password: 'postgres', connectionTimeoutMillis: 10000 });
  await client.connect();
  return client;
}

async function main() {
  const action = process.argv[2];
  const config = readFileSync(new URL('../supabase/config.toml', import.meta.url), 'utf8');
  if (!/^project_id = "financeiro-s0-test"$/m.test(config) ||
      !/\[db\][\s\S]*?\nport = 15422\r?\n/.test(config)) {
    throw new Error('Refusing to operate outside the Financeiro S0 test configuration');
  }
  const binary = fileURLToPath(new URL('../node_modules/supabase/dist/supabase.js', import.meta.url));
  if (action === 'start') {
    run(process.execPath, [binary, 'start', '-x',
      'studio,realtime,storage-api,imgproxy,mailpit,logflare,vector,supavisor,edge-runtime,postgres-meta'], { cwd: root, env: cliEnvironment });
    console.log('Supabase local Financeiro S0 ready (credentials omitted).');
    return;
  }
  const client = await connect();
  await client.end();
  if (action === 'reset' || action === 'lint' || action === 'stop' || action === 'migrate') {
    const args = action === 'migrate' ? ['migration','up','--local'] : action === 'reset' ? ['db', 'reset', '--local', '--yes'] : action === 'stop' ? ['stop'] :
      ['db', 'lint', '--local', '--schema', 'public,private', '--level', 'warning', '--fail-on', 'warning'];
    run(process.execPath, [binary, ...args], { cwd: root, env: cliEnvironment });
    console.log(`Supabase local ${action}: passed.`);
  } else if (action === 'sql') {
    console.log(run('docker', ['exec', '-i', container, 'psql', '-U', 'postgres', '-d',
      'postgres', '-v', 'ON_ERROR_STOP=1'], {
      input: readFileSync(new URL('../supabase/tests/01_s0_integration.sql', import.meta.url), 'utf8'),
    }));
  } else if (action === 'advisors') {
    const db = await connect();
    try {
      const cache = new URL('../.supabase/checks/splinter.sql', import.meta.url);
      if (!existsSync(cache)) {
        const response = await fetch('https://raw.githubusercontent.com/supabase/splinter/fccca4b1c4d8b48b8ccd69bd6b30e84adcb92975/splinter.sql');
        if (!response.ok) throw new Error('Unable to download official Splinter checks');
        mkdirSync(new URL('../.supabase/checks/', import.meta.url), { recursive: true });
        writeFileSync(cache, await response.text());
      }
      const sql = readFileSync(cache, 'utf8');
      if (createHash('sha256').update(sql).digest('hex') !==
        'd8d558baad3e03832e521c527907fa50a9a172fabd899dd0f5c2504a5a0e9349') {
        throw new Error('Splinter checksum mismatch');
      }
      await db.query("set pgrst.db_schemas = 'public,graphql_public'");
      const result = await db.query(sql);
      const rows = (Array.isArray(result) ? result : [result])
        .filter(r => r.fields?.some(f => f.name === 'cache_key')).flatMap(r => r.rows);
      if (!(Array.isArray(result) ? result : [result]).some(r => r.fields?.some(f => f.name === 'cache_key'))) {
        throw new Error('Official advisor query did not return its expected result');
      }
      console.log(JSON.stringify(rows, null, 2));
      // Authenticated execution of explicitly reviewed financial RPCs is intentional.
      const blocking = rows.filter(r => r.level === 'ERROR' ||
        (r.categories?.includes('SECURITY') &&
          !(r.name === 'authenticated_security_definer_function_executable' &&
            r.metadata?.schema === 'public' &&
            ((r.metadata?.name === 'post_financial_event' &&
              r.metadata?.arguments === 'p_space_id uuid, p_kind text, p_debit_account_id uuid, p_credit_account_id uuid, p_amount_minor bigint, p_effective_on date, p_description text, p_idempotency_key text') ||
             // S1-B: self-only atomic bootstrap; clients have no direct write grants.
             (r.metadata?.name === 'complete_personal_onboarding' &&
              r.metadata?.arguments === 'p_request_id uuid, p_space_name text, p_timezone text, p_account_name text, p_opening_amount_minor text, p_opening_on date') ||
             // C1: exact signatures reviewed after SQL/HTTP authorization tests.
             // No direct metadata/journal DML grants; JWT + ready owner context.
             (r.metadata?.name === 'create_personal_category' &&
              r.metadata?.arguments === 'p_request_id uuid, p_kind text, p_name text') ||
             (r.metadata?.name === 'archive_personal_category' &&
              r.metadata?.arguments === 'p_request_id uuid, p_category_id uuid') ||
             (r.metadata?.name === 'create_personal_asset_account' &&
              r.metadata?.arguments === 'p_request_id uuid, p_name text, p_opening_amount_minor text, p_opening_on date') ||
             (r.metadata?.name === 'post_personal_movement' &&
              r.metadata?.arguments === 'p_request_id uuid, p_kind text, p_account_id uuid, p_destination_account_id uuid, p_amount_minor text, p_effective_on date, p_description text, p_category_id uuid') ||
             (r.metadata?.name === 'classify_personal_movement' &&
              r.metadata?.arguments === 'p_request_id uuid, p_entry_id uuid, p_category_id uuid, p_expected_revision text, p_reason text') ||
             // S1-D: ready owner only, immutable original, atomic inverse/substitute.
             // SQL concurrency/rollback and real HTTP A/B/anon are required proofs.
             (r.metadata?.name === 'correct_personal_movement' &&
              r.metadata?.arguments === 'p_request_id uuid, p_entry_id uuid, p_reason text, p_replacement jsonb') ||
             // S2: self-only managed cards; SQL/API A/B/anon + rollback tests.
             // Reads reuse revoked private agenda helpers after ready-owner auth.
             (['mutate_personal_card','preview_personal_card'].includes(r.metadata?.name) &&
              r.metadata?.arguments === 'p_request_id uuid, p_card_id uuid, p_expected_revision text, p_action text, p_data jsonb') ||
             (r.metadata?.name === 'get_personal_cards' &&
              r.metadata?.arguments === 'p_as_of date, p_horizon date, p_card_id uuid, p_before uuid, p_limit integer, p_from date') ||
             // S3 D1-D7: owner context, no client DML, full payload replay.
             // Explicit signatures verified by SQL and real HTTP A/B/anon tests.
             (r.metadata?.name === 'preview_personal_import' && r.metadata?.arguments === 'p_data jsonb') ||
             (r.metadata?.name === 'confirm_personal_import' && r.metadata?.arguments === 'p_request_id uuid, p_data jsonb') ||
             (r.metadata?.name === 'get_personal_import' && r.metadata?.arguments === 'p_batch_id uuid, p_before uuid') ||
             (r.metadata?.name === 'undo_personal_import' && r.metadata?.arguments === 'p_request_id uuid, p_batch_id uuid, p_reason text, p_preview boolean') ||
             (r.metadata?.name === 'personal_import_rules' && r.metadata?.arguments === 'p_request_id uuid, p_rule_id uuid, p_data jsonb') ||
             (recurrenceRpcSignatures.has(r.metadata?.name) && recurrenceRpcSignatures.get(r.metadata.name) === r.metadata?.arguments) ||
             (centralRpcSignatures.has(r.metadata?.name) && centralRpcSignatures.get(r.metadata.name) === r.metadata?.arguments) ||
             (planningRpcSignatures.has(r.metadata?.name) && planningRpcSignatures.get(r.metadata.name) === r.metadata?.arguments) ||
             // M5 exact reviewed endpoints: verified recent actor, owner-only
             // snapshot, sealed invitation and HTTP revocation/pre-request gate.
             // Private tables/helpers remain denied; no category/wildcard bypass.
             (r.metadata?.name === 'request_personal_privacy_package' && r.metadata?.arguments === 'p_request_id uuid, p_kind text, p_space_id uuid') ||
             (['get_personal_privacy_package','revoke_personal_privacy_package'].includes(r.metadata?.name) && r.metadata?.arguments === 'p_request_id uuid') ||
             (r.metadata?.name === 'accept_local_beta_invitation' && r.metadata?.arguments === 'p_token text') ||
             (r.metadata?.name === 'm5_request_gate' && r.metadata?.arguments === '') ||
             (r.metadata?.name === 'confirm_beta_financial_access' && r.metadata?.arguments === '') ||
             // Validates the caller's own live session and confirmed identity.
             // Records rotation only after Auth has changed the credential.
             (r.metadata?.name === 'complete_pilot_initial_password' && r.metadata?.arguments === '') ||
             // Muse keys: owner-only management of the caller's own keys; the raw key is
             // returned once and only its hash is stored. Covered by muse-integration A/B tests.
             // The bridge RPCs stay service_role only and are not classified here.
             (r.metadata?.name === 'create_integration_client' && r.metadata?.arguments === 'p_request_id uuid, p_label text, p_default_account_id uuid') ||
             (r.metadata?.name === 'list_integration_clients' && r.metadata?.arguments === '') ||
             (r.metadata?.name === 'revoke_integration_client' && r.metadata?.arguments === 'p_client_id uuid') ||
             (r.metadata?.name === 'set_integration_client_reading' && r.metadata?.arguments === 'p_client_id uuid, p_enabled boolean, p_terms_version text') ||
             (r.metadata?.name === 'set_integration_client_permissions' && r.metadata?.arguments === 'p_client_id uuid, p_create_categories boolean, p_correct_entries boolean') ||
             // Categories: owner edits of the caller's own space, covered by category SQL A/B tests.
             (r.metadata?.name === 'rename_personal_category' && r.metadata?.arguments === 'p_category_id uuid, p_name text') ||
             (r.metadata?.name === 'restore_personal_category' && r.metadata?.arguments === 'p_category_id uuid') ||
             (r.metadata?.name === 'add_suggested_categories' && r.metadata?.arguments === '') ||
             (r.metadata?.name === 'set_personal_category_icon' && r.metadata?.arguments === 'p_category_id uuid, p_icon text') ||
             // Habits: read-only counts of the caller's own space, covered by habits SQL A/B tests.
             (r.metadata?.name === 'get_personal_habits' && r.metadata?.arguments === '') ||
             // Card bill import: own card only, posts through the S2 writer; covered by card-import SQL A/B/anon tests.
             (r.metadata?.name === 'import_personal_card_statement' && r.metadata?.arguments === 'p_card_id uuid, p_account_id uuid, p_lines jsonb, p_confirm boolean') ||
             // M4: exact self-only presentation RPCs, covered by real SQL/HTTP
             // A/B/anon, private ACL, rollback and concurrent-revision tests.
             (r.metadata?.name === 'get_personal_experience_preferences' && r.metadata?.arguments === '') ||
             (r.metadata?.name === 'set_personal_experience_preferences' && r.metadata?.arguments === 'p_input jsonb')))));
      if (blocking.length) throw new Error(`${blocking.length} unresolved security advisor findings`);
      console.log(`Official Splinter: ${rows.length} findings; no blocking security findings.`);
    } finally { await db.end(); }
  } else throw new Error('Expected start, stop, reset, lint, sql or advisors');
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  await main();
}
