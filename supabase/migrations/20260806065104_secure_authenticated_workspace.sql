-- Secure the existing 77Days workspace behind Supabase Auth.
-- Existing unowned rows are assigned separately, after the intended owner
-- registers, by calling private.assign_initial_owner() from the SQL editor.
-- Do not commit an email, email hash, or user UUID to this migration.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

alter table public.properties alter column user_id set default auth.uid();
alter table public.units alter column user_id set default auth.uid();
alter table public.loans alter column user_id set default auth.uid();
alter table public.rent_payments alter column user_id set default auth.uid();
alter table public.loan_payments alter column user_id set default auth.uid();
alter table public.deals alter column owner_user_id set default auth.uid();

do $$
begin
  alter table public.properties
    add constraint properties_user_id_fkey
    foreign key (user_id) references auth.users(id) on delete restrict;
exception when duplicate_object then null;
end;
$$;

do $$
begin
  alter table public.units
    add constraint units_user_id_fkey
    foreign key (user_id) references auth.users(id) on delete restrict;
exception when duplicate_object then null;
end;
$$;

do $$
begin
  alter table public.loans
    add constraint loans_user_id_fkey
    foreign key (user_id) references auth.users(id) on delete restrict;
exception when duplicate_object then null;
end;
$$;

do $$
begin
  alter table public.rent_payments
    add constraint rent_payments_user_id_fkey
    foreign key (user_id) references auth.users(id) on delete restrict;
exception when duplicate_object then null;
end;
$$;

do $$
begin
  alter table public.loan_payments
    add constraint loan_payments_user_id_fkey
    foreign key (user_id) references auth.users(id) on delete restrict;
exception when duplicate_object then null;
end;
$$;

create or replace function private.assign_initial_owner(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from auth.users u
    where u.id = p_user_id
  ) then
    raise exception 'The requested initial owner does not exist in auth.users';
  end if;

  update public.properties set user_id = p_user_id where user_id is null;
  update public.units set user_id = p_user_id where user_id is null;
  update public.loans set user_id = p_user_id where user_id is null;
  update public.rent_payments set user_id = p_user_id where user_id is null;
  update public.loan_payments set user_id = p_user_id where user_id is null;
  update public.deals set owner_user_id = p_user_id where owner_user_id is null;

  update public.ingestion_runs
  set owner_user_id = p_user_id
  where owner_user_id is null;

  update public.deal_journal_entries
  set owner_user_id = p_user_id
  where owner_user_id is null;

  update public.deal_sources
  set owner_user_id = p_user_id
  where owner_user_id is null;

  update storage.objects
  set owner_id = p_user_id::text
  where bucket_id = 'source-files'
    and owner_id is null;
end;
$$;

revoke all on function private.assign_initial_owner(uuid)
  from public, anon, authenticated, service_role;

-- Abort before changing any policy if the intended owner has not registered
-- or if the one-time owner backfill was missed. Migrations are transactional,
-- so this leaves the existing access model untouched on failure.
do $$
begin
  if not exists (select 1 from auth.users) then
    raise exception
      'RLS activation blocked: register the initial owner before applying this migration.';
  end if;

  if exists (select 1 from public.properties where user_id is null)
    or exists (select 1 from public.units where user_id is null)
    or exists (select 1 from public.loans where user_id is null)
    or exists (select 1 from public.rent_payments where user_id is null)
    or exists (select 1 from public.loan_payments where user_id is null)
    or exists (select 1 from public.deals where owner_user_id is null)
    or exists (select 1 from public.ingestion_runs where owner_user_id is null)
    or exists (select 1 from public.deal_journal_entries where owner_user_id is null)
    or exists (select 1 from public.deal_sources where owner_user_id is null)
    or exists (
      select 1
      from storage.objects
      where bucket_id = 'source-files'
        and owner_id is null
    ) then
    raise exception
      'RLS activation blocked: run private.assign_initial_owner(user_id) and verify that no owner fields are null.';
  end if;
end;
$$;

drop policy if exists "Allow read properties for MVP" on public.properties;
drop policy if exists "Allow read units for MVP" on public.units;
drop policy if exists "Allow read rent payments for MVP" on public.rent_payments;

alter table public.properties enable row level security;
alter table public.properties force row level security;
alter table public.units enable row level security;
alter table public.units force row level security;
alter table public.loans enable row level security;
alter table public.loans force row level security;
alter table public.rent_payments enable row level security;
alter table public.rent_payments force row level security;
alter table public.loan_payments enable row level security;
alter table public.loan_payments force row level security;
alter table public.property_expenses enable row level security;
alter table public.property_expenses force row level security;
alter table public.deals enable row level security;
alter table public.deals force row level security;
alter table public.deal_units enable row level security;
alter table public.deal_units force row level security;
alter table public.deal_simulations enable row level security;
alter table public.deal_simulations force row level security;
alter table public.source_files enable row level security;
alter table public.source_files force row level security;
alter table public.ingestion_runs enable row level security;
alter table public.ingestion_runs force row level security;
alter table public.deal_journal_entries enable row level security;
alter table public.deal_journal_entries force row level security;
alter table public.deal_sources enable row level security;
alter table public.deal_sources force row level security;

drop policy if exists properties_owner_access on public.properties;
create policy properties_owner_access on public.properties
for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists units_owner_access on public.units;
create policy units_owner_access on public.units
for all to authenticated
using (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.properties p
    where p.property_id = units.property_id
      and p.user_id = (select auth.uid())
  )
)
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.properties p
    where p.property_id = units.property_id
      and p.user_id = (select auth.uid())
  )
);

drop policy if exists loans_owner_access on public.loans;
create policy loans_owner_access on public.loans
for all to authenticated
using (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.properties p
    where p.property_id = loans.property_id
      and p.user_id = (select auth.uid())
  )
)
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.properties p
    where p.property_id = loans.property_id
      and p.user_id = (select auth.uid())
  )
);

drop policy if exists rent_payments_owner_access on public.rent_payments;
create policy rent_payments_owner_access on public.rent_payments
for all to authenticated
using (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.properties p
    where p.property_id = rent_payments.property_id
      and p.user_id = (select auth.uid())
  )
)
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.properties p
    where p.property_id = rent_payments.property_id
      and p.user_id = (select auth.uid())
  )
);

drop policy if exists loan_payments_owner_access on public.loan_payments;
create policy loan_payments_owner_access on public.loan_payments
for all to authenticated
using (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.properties p
    where p.property_id = loan_payments.property_id
      and p.user_id = (select auth.uid())
  )
  and exists (
    select 1 from public.loans l
    where l.loan_id = loan_payments.loan_id
      and l.user_id = (select auth.uid())
  )
)
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.properties p
    where p.property_id = loan_payments.property_id
      and p.user_id = (select auth.uid())
  )
  and exists (
    select 1 from public.loans l
    where l.loan_id = loan_payments.loan_id
      and l.user_id = (select auth.uid())
  )
);

drop policy if exists property_expenses_owner_access on public.property_expenses;
create policy property_expenses_owner_access on public.property_expenses
for all to authenticated
using (
  exists (
    select 1 from public.properties p
    where p.property_id = property_expenses.property_id
      and p.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1 from public.properties p
    where p.property_id = property_expenses.property_id
      and p.user_id = (select auth.uid())
  )
);

drop policy if exists deals_owner_access on public.deals;
create policy deals_owner_access on public.deals
for all to authenticated
using ((select auth.uid()) = owner_user_id)
with check ((select auth.uid()) = owner_user_id);

drop policy if exists deal_units_owner_access on public.deal_units;
create policy deal_units_owner_access on public.deal_units
for all to authenticated
using (
  exists (
    select 1 from public.deals d
    where d.id = deal_units.deal_id
      and d.owner_user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1 from public.deals d
    where d.id = deal_units.deal_id
      and d.owner_user_id = (select auth.uid())
  )
);

drop policy if exists deal_simulations_owner_access on public.deal_simulations;
create policy deal_simulations_owner_access on public.deal_simulations
for all to authenticated
using (
  exists (
    select 1 from public.deals d
    where d.id = deal_simulations.deal_id
      and d.owner_user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1 from public.deals d
    where d.id = deal_simulations.deal_id
      and d.owner_user_id = (select auth.uid())
  )
);

drop policy if exists source_files_owner_access on public.source_files;
create policy source_files_owner_access on public.source_files
for all to authenticated
using (
  (
    deal_id is not null and exists (
      select 1 from public.deals d
      where d.id = source_files.deal_id
        and d.owner_user_id = (select auth.uid())
    )
  )
  or
  (
    property_id is not null and exists (
      select 1 from public.properties p
      where p.property_id = source_files.property_id
        and p.user_id = (select auth.uid())
    )
  )
)
with check (
  (
    deal_id is not null and exists (
      select 1 from public.deals d
      where d.id = source_files.deal_id
        and d.owner_user_id = (select auth.uid())
    )
  )
  or
  (
    property_id is not null and exists (
      select 1 from public.properties p
      where p.property_id = source_files.property_id
        and p.user_id = (select auth.uid())
    )
  )
);

drop policy if exists ingestion_runs_owner_access on public.ingestion_runs;
create policy ingestion_runs_owner_access on public.ingestion_runs
for all to authenticated
using (
  owner_user_id = (select auth.uid())
  and exists (
    select 1 from public.deals d
    where d.id = ingestion_runs.deal_id
      and d.owner_user_id = (select auth.uid())
  )
)
with check (
  owner_user_id = (select auth.uid())
  and exists (
    select 1 from public.deals d
    where d.id = ingestion_runs.deal_id
      and d.owner_user_id = (select auth.uid())
  )
);

drop policy if exists deal_journal_entries_owner_access on public.deal_journal_entries;
create policy deal_journal_entries_owner_access on public.deal_journal_entries
for all to authenticated
using (
  owner_user_id = (select auth.uid())
  and exists (
    select 1 from public.deals d
    where d.id = deal_journal_entries.deal_id
      and d.owner_user_id = (select auth.uid())
  )
)
with check (
  owner_user_id = (select auth.uid())
  and exists (
    select 1 from public.deals d
    where d.id = deal_journal_entries.deal_id
      and d.owner_user_id = (select auth.uid())
  )
);

drop policy if exists deal_sources_owner_access on public.deal_sources;
create policy deal_sources_owner_access on public.deal_sources
for all to authenticated
using (
  owner_user_id = (select auth.uid())
  and exists (
    select 1 from public.deals d
    where d.id = deal_sources.deal_id
      and d.owner_user_id = (select auth.uid())
  )
)
with check (
  owner_user_id = (select auth.uid())
  and exists (
    select 1 from public.deals d
    where d.id = deal_sources.deal_id
      and d.owner_user_id = (select auth.uid())
  )
);

revoke all on table
  public.properties,
  public.units,
  public.loans,
  public.rent_payments,
  public.loan_payments,
  public.property_expenses,
  public.deals,
  public.deal_units,
  public.deal_simulations,
  public.source_files,
  public.ingestion_runs,
  public.deal_journal_entries,
  public.deal_sources
from public, anon;

grant select, insert, update, delete on table
  public.properties,
  public.units,
  public.loans,
  public.rent_payments,
  public.loan_payments,
  public.property_expenses,
  public.deals,
  public.deal_units,
  public.deal_simulations,
  public.source_files,
  public.ingestion_runs,
  public.deal_journal_entries,
  public.deal_sources
to authenticated;

alter view public.alerts_view set (security_invoker = true);
alter view public.monthly_loan_rollup_view set (security_invoker = true);
alter view public.monthly_pl_property_view set (security_invoker = true);
alter view public.monthly_pl_unit_view set (security_invoker = true);
alter view public.monthly_rent_rollup_view set (security_invoker = true);
alter view public.portfolio_kpi_view set (security_invoker = true);
alter view public.property_loan_rollup_view set (security_invoker = true);
alter view public.property_noi_draft_view set (security_invoker = true);
alter view public.property_summary_view set (security_invoker = true);
alter view public.property_summary_with_proxies_view set (security_invoker = true);
alter view public.property_unit_rollup_view set (security_invoker = true);

revoke all on table
  public.alerts_view,
  public.monthly_loan_rollup_view,
  public.monthly_pl_property_view,
  public.monthly_pl_unit_view,
  public.monthly_rent_rollup_view,
  public.portfolio_kpi_view,
  public.property_loan_rollup_view,
  public.property_noi_draft_view,
  public.property_summary_view,
  public.property_summary_with_proxies_view,
  public.property_unit_rollup_view
from public, anon;

grant select on table
  public.alerts_view,
  public.monthly_loan_rollup_view,
  public.monthly_pl_property_view,
  public.monthly_pl_unit_view,
  public.monthly_rent_rollup_view,
  public.portfolio_kpi_view,
  public.property_loan_rollup_view,
  public.property_noi_draft_view,
  public.property_summary_view,
  public.property_summary_with_proxies_view,
  public.property_unit_rollup_view
to authenticated;

drop policy if exists "Allow anon read source files for signed urls" on storage.objects;
drop policy if exists source_files_select_anon on storage.objects;
drop policy if exists source_files_insert_anon on storage.objects;
drop policy if exists source_files_delete_anon on storage.objects;

create policy source_files_select_owner
on storage.objects for select to authenticated
using (
  bucket_id = 'source-files'
  and (
    (
      (storage.foldername(name))[1] = 'deals'
      and exists (
        select 1 from public.deals d
        where d.id::text = (storage.foldername(name))[2]
          and d.owner_user_id = (select auth.uid())
      )
    )
    or
    (
      (storage.foldername(name))[1] = 'properties'
      and exists (
        select 1 from public.properties p
        where p.property_id::text = (storage.foldername(name))[2]
          and p.user_id = (select auth.uid())
      )
    )
  )
);

create policy source_files_insert_owner
on storage.objects for insert to authenticated
with check (
  bucket_id = 'source-files'
  and (
    (
      (storage.foldername(name))[1] = 'deals'
      and exists (
        select 1 from public.deals d
        where d.id::text = (storage.foldername(name))[2]
          and d.owner_user_id = (select auth.uid())
      )
    )
    or
    (
      (storage.foldername(name))[1] = 'properties'
      and exists (
        select 1 from public.properties p
        where p.property_id::text = (storage.foldername(name))[2]
          and p.user_id = (select auth.uid())
      )
    )
  )
);

create policy source_files_update_owner
on storage.objects for update to authenticated
using (
  bucket_id = 'source-files'
  and owner_id = (select auth.uid())::text
)
with check (
  bucket_id = 'source-files'
  and owner_id = (select auth.uid())::text
);

create policy source_files_delete_owner
on storage.objects for delete to authenticated
using (
  bucket_id = 'source-files'
  and owner_id = (select auth.uid())::text
);

alter function public.set_updated_at() set search_path = '';
alter function public.set_property_expenses_updated_at() set search_path = '';
alter function public.set_dd_intake_updated_at() set search_path = '';
