-- 77Days Property OS
-- Add deal research history tables without changing existing tables.
--
-- Security posture for this migration:
--   * RLS is enabled and forced on all three new tables.
--   * anon and authenticated receive no table privileges and no policies.
--   * service_role is explicitly granted access for trusted server-side flows.
--   * owner_user_id is captured when auth.uid() exists, but may remain NULL for
--     trusted ChatGPT/admin ingestion until the separate login/ownership
--     migration backfills ownership and adds authenticated policies.

create table public.ingestion_runs (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null
    references public.deals(id) on delete cascade,
  owner_user_id uuid default auth.uid()
    references auth.users(id) on delete set null,
  source_system text not null,
  operation text not null default 'deal_research_import',
  idempotency_key text not null,
  external_run_id text,
  status text not null default 'queued',
  request_payload jsonb not null default '{}'::jsonb,
  result_summary jsonb not null default '{}'::jsonb,
  input_sha256 text,
  records_created integer not null default 0,
  records_updated integer not null default 0,
  error_code text,
  error_message text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  created_at timestamptz not null default now(),

  constraint ingestion_runs_source_system_check
    check (source_system in ('chatgpt', 'property_os', 'manual', 'api', 'system')),
  constraint ingestion_runs_operation_not_blank_check
    check (btrim(operation) <> ''),
  constraint ingestion_runs_idempotency_key_not_blank_check
    check (btrim(idempotency_key) <> ''),
  constraint ingestion_runs_status_check
    check (status in ('queued', 'running', 'succeeded', 'partial', 'failed')),
  constraint ingestion_runs_payload_object_check
    check (jsonb_typeof(request_payload) = 'object'),
  constraint ingestion_runs_result_object_check
    check (jsonb_typeof(result_summary) = 'object'),
  constraint ingestion_runs_input_sha256_check
    check (input_sha256 is null or input_sha256 ~ '^[0-9a-f]{64}$'),
  constraint ingestion_runs_records_created_check
    check (records_created >= 0),
  constraint ingestion_runs_records_updated_check
    check (records_updated >= 0),
  constraint ingestion_runs_lifecycle_check
    check (
      (status in ('queued', 'running') and finished_at is null)
      or
      (status in ('succeeded', 'partial', 'failed') and finished_at is not null)
    ),
  constraint ingestion_runs_finished_after_started_check
    check (finished_at is null or finished_at >= started_at),
  constraint ingestion_runs_failed_has_error_check
    check (status <> 'failed' or nullif(btrim(error_message), '') is not null),
  constraint ingestion_runs_deal_source_idempotency_key
    unique (deal_id, source_system, idempotency_key)
);

create index ingestion_runs_deal_created_at_idx
  on public.ingestion_runs (deal_id, created_at desc);

create index ingestion_runs_owner_created_at_idx
  on public.ingestion_runs (owner_user_id, created_at desc)
  where owner_user_id is not null;

create index ingestion_runs_status_created_at_idx
  on public.ingestion_runs (status, created_at desc);

comment on table public.ingestion_runs is
  'Audit and idempotency log for trusted ChatGPT, Property OS, manual, API, and system ingestion.';

comment on column public.ingestion_runs.owner_user_id is
  'Nullable until login ownership is backfilled; authenticated access remains deny-by-default in this migration.';


create table public.deal_journal_entries (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null
    references public.deals(id) on delete cascade,
  ingestion_run_id uuid
    references public.ingestion_runs(id) on delete set null,
  owner_user_id uuid default auth.uid()
    references auth.users(id) on delete set null,
  entry_type text not null default 'consultation',
  source_channel text not null default 'chatgpt',
  external_ref text,
  title text,
  body_markdown text not null,
  summary text,
  stance text,
  confidence_score numeric(5,4),
  key_points jsonb not null default '[]'::jsonb,
  risks jsonb not null default '[]'::jsonb,
  assumptions jsonb not null default '[]'::jsonb,
  decision_reason text,
  next_action text,
  occurred_at timestamptz not null default now(),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint deal_journal_entries_entry_type_check
    check (entry_type in (
      'consultation', 'analysis', 'decision', 'note',
      'milestone', 'follow_up', 'system'
    )),
  constraint deal_journal_entries_source_channel_check
    check (source_channel in ('chatgpt', 'property_os', 'manual', 'api', 'system')),
  constraint deal_journal_entries_body_not_blank_check
    check (btrim(body_markdown) <> ''),
  constraint deal_journal_entries_stance_check
    check (stance is null or stance in (
      'interested', 'watch', 'hold', 'offer',
      'reject', 'purchased', 'unknown'
    )),
  constraint deal_journal_entries_confidence_check
    check (confidence_score is null or confidence_score between 0 and 1),
  constraint deal_journal_entries_key_points_array_check
    check (jsonb_typeof(key_points) = 'array'),
  constraint deal_journal_entries_risks_array_check
    check (jsonb_typeof(risks) = 'array'),
  constraint deal_journal_entries_assumptions_array_check
    check (jsonb_typeof(assumptions) = 'array'),
  constraint deal_journal_entries_archived_after_created_check
    check (archived_at is null or archived_at >= created_at)
);

create index deal_journal_entries_deal_occurred_at_idx
  on public.deal_journal_entries (deal_id, occurred_at desc);

create index deal_journal_entries_owner_occurred_at_idx
  on public.deal_journal_entries (owner_user_id, occurred_at desc)
  where owner_user_id is not null;

create index deal_journal_entries_ingestion_run_idx
  on public.deal_journal_entries (ingestion_run_id)
  where ingestion_run_id is not null;

create index deal_journal_entries_type_occurred_at_idx
  on public.deal_journal_entries (entry_type, occurred_at desc);

comment on table public.deal_journal_entries is
  'Chronological ChatGPT and Property OS research, analysis, decisions, and next actions for a deal.';

comment on column public.deal_journal_entries.owner_user_id is
  'Nullable until login ownership is backfilled; authenticated access remains deny-by-default in this migration.';


create table public.deal_sources (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null
    references public.deals(id) on delete cascade,
  journal_entry_id uuid
    references public.deal_journal_entries(id) on delete set null,
  ingestion_run_id uuid
    references public.ingestion_runs(id) on delete set null,
  owner_user_id uuid default auth.uid()
    references auth.users(id) on delete set null,
  source_kind text not null,
  source_key text not null,
  source_url text,
  source_file_id uuid
    references public.source_files(id) on delete set null,
  storage_bucket text,
  storage_path text,
  title text,
  publisher text,
  mime_type text,
  source_date date,
  captured_at timestamptz not null default now(),
  fetched_at timestamptz,
  processing_status text not null default 'captured',
  content_sha256 text,
  extracted_text text,
  extracted_json jsonb,
  source_metadata jsonb not null default '{}'::jsonb,
  error_message text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint deal_sources_source_kind_check
    check (source_kind in (
      'web_page', 'listing', 'pdf', 'spreadsheet',
      'image', 'text', 'email', 'storage_file', 'other'
    )),
  constraint deal_sources_source_key_not_blank_check
    check (btrim(source_key) <> ''),
  constraint deal_sources_locator_required_check
    check (
      nullif(btrim(source_url), '') is not null
      or source_file_id is not null
      or nullif(btrim(storage_path), '') is not null
      or nullif(btrim(extracted_text), '') is not null
    ),
  constraint deal_sources_storage_pair_check
    check (
      (storage_bucket is null and storage_path is null)
      or
      (nullif(btrim(storage_bucket), '') is not null
       and nullif(btrim(storage_path), '') is not null)
    ),
  constraint deal_sources_status_check
    check (processing_status in ('captured', 'fetched', 'extracted', 'failed', 'archived')),
  constraint deal_sources_content_sha256_check
    check (content_sha256 is null or content_sha256 ~ '^[0-9a-f]{64}$'),
  constraint deal_sources_extracted_json_shape_check
    check (
      extracted_json is null
      or jsonb_typeof(extracted_json) in ('object', 'array')
    ),
  constraint deal_sources_metadata_object_check
    check (jsonb_typeof(source_metadata) = 'object'),
  constraint deal_sources_failed_has_error_check
    check (processing_status <> 'failed' or nullif(btrim(error_message), '') is not null),
  constraint deal_sources_archived_state_check
    check (
      (processing_status = 'archived' and archived_at is not null)
      or
      (processing_status <> 'archived' and archived_at is null)
    ),
  constraint deal_sources_fetched_after_captured_check
    check (fetched_at is null or fetched_at >= captured_at),
  constraint deal_sources_archived_after_created_check
    check (archived_at is null or archived_at >= created_at),
  constraint deal_sources_deal_source_key
    unique (deal_id, source_key)
);

create index deal_sources_deal_captured_at_idx
  on public.deal_sources (deal_id, captured_at desc);

create index deal_sources_owner_captured_at_idx
  on public.deal_sources (owner_user_id, captured_at desc)
  where owner_user_id is not null;

create index deal_sources_journal_entry_idx
  on public.deal_sources (journal_entry_id)
  where journal_entry_id is not null;

create index deal_sources_ingestion_run_idx
  on public.deal_sources (ingestion_run_id)
  where ingestion_run_id is not null;

create index deal_sources_source_file_idx
  on public.deal_sources (source_file_id)
  where source_file_id is not null;

create index deal_sources_status_captured_at_idx
  on public.deal_sources (processing_status, captured_at desc);

comment on table public.deal_sources is
  'URL, listing, PDF, spreadsheet, image, text, email, and Storage evidence used in deal research.';

comment on column public.deal_sources.owner_user_id is
  'Nullable until login ownership is backfilled; authenticated access remains deny-by-default in this migration.';


-- Defense in depth: deny all browser-facing roles even if this project's
-- existing default privileges automatically granted access at CREATE TABLE.
alter table public.ingestion_runs enable row level security;
alter table public.ingestion_runs force row level security;
alter table public.deal_journal_entries enable row level security;
alter table public.deal_journal_entries force row level security;
alter table public.deal_sources enable row level security;
alter table public.deal_sources force row level security;

revoke all privileges on table public.ingestion_runs
  from public, anon, authenticated;
revoke all privileges on table public.deal_journal_entries
  from public, anon, authenticated;
revoke all privileges on table public.deal_sources
  from public, anon, authenticated;

grant all privileges on table public.ingestion_runs to service_role;
grant all privileges on table public.deal_journal_entries to service_role;
grant all privileges on table public.deal_sources to service_role;

-- Intentionally no anon/authenticated policies in this migration.
-- The later login/ownership migration will backfill owner_user_id and add
-- auth.uid()-scoped policies together with ownership on public.deals.
