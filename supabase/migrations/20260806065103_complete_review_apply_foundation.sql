-- Human Review & Apply foundation for DD Intake.
-- Adds only nullable/backward-compatible columns and one authenticated,
-- SECURITY INVOKER RPC. Existing anonymous screens remain functional until
-- the following authenticated workspace migration is deployed.

alter table public.deals
  add column if not exists owner_user_id uuid null
    references auth.users(id) on delete restrict,
  add column if not exists built_year integer null,
  add column if not exists building_age integer null,
  add column if not exists land_area numeric(14, 2) null,
  add column if not exists building_area numeric(14, 2) null,
  add column if not exists nearest_station text null,
  add column if not exists walk_minutes integer null,
  add column if not exists cover_image_url text null,
  add column if not exists dd_stage text not null default 'initial_review';

alter table public.deal_units
  add column if not exists source_file_id uuid null
    references public.source_files(id) on delete set null,
  add column if not exists rent_current numeric(14, 2) null,
  add column if not exists parking_fee numeric(14, 2) null,
  add column if not exists other_fee numeric(14, 2) null,
  add column if not exists total_monthly_rent numeric(14, 2) null,
  add column if not exists tenant_name_masked text null;

alter table public.deal_simulations
  add column if not exists source_file_id uuid null
    references public.source_files(id) on delete set null;

alter table public.source_files
  add column if not exists reviewed_at timestamptz null,
  add column if not exists reviewed_by uuid null
    references auth.users(id) on delete set null,
  add column if not exists applied_at timestamptz null;

do $$
begin
  alter table public.deals
    add constraint deals_built_year_non_negative
    check (built_year is null or built_year >= 0);
exception when duplicate_object then null;
end;
$$;

do $$
begin
  alter table public.deals
    add constraint deals_building_age_non_negative
    check (building_age is null or building_age >= 0);
exception when duplicate_object then null;
end;
$$;

do $$
begin
  alter table public.deals
    add constraint deals_land_area_non_negative
    check (land_area is null or land_area >= 0);
exception when duplicate_object then null;
end;
$$;

do $$
begin
  alter table public.deals
    add constraint deals_building_area_non_negative
    check (building_area is null or building_area >= 0);
exception when duplicate_object then null;
end;
$$;

do $$
begin
  alter table public.deals
    add constraint deals_walk_minutes_non_negative
    check (walk_minutes is null or walk_minutes >= 0);
exception when duplicate_object then null;
end;
$$;

do $$
begin
  alter table public.deals
    add constraint deals_dd_stage_check
    check (
      dd_stage in (
        'initial_review',
        'document_collection',
        'underwriting',
        'site_visit',
        'offer',
        'financing',
        'closing',
        'complete'
      )
    );
exception when duplicate_object then null;
end;
$$;

do $$
begin
  alter table public.deal_units
    add constraint deal_units_rent_current_non_negative
    check (rent_current is null or rent_current >= 0);
exception when duplicate_object then null;
end;
$$;

do $$
begin
  alter table public.deal_units
    add constraint deal_units_parking_fee_non_negative
    check (parking_fee is null or parking_fee >= 0);
exception when duplicate_object then null;
end;
$$;

do $$
begin
  alter table public.deal_units
    add constraint deal_units_other_fee_non_negative
    check (other_fee is null or other_fee >= 0);
exception when duplicate_object then null;
end;
$$;

do $$
begin
  alter table public.deal_units
    add constraint deal_units_total_monthly_rent_non_negative
    check (total_monthly_rent is null or total_monthly_rent >= 0);
exception when duplicate_object then null;
end;
$$;

create index if not exists deals_owner_user_id_idx
  on public.deals(owner_user_id);

create index if not exists deals_dd_stage_updated_at_idx
  on public.deals(dd_stage, updated_at desc)
  where deleted_at is null;

create index if not exists deal_units_source_file_id_idx
  on public.deal_units(source_file_id);

create index if not exists deal_simulations_source_file_id_idx
  on public.deal_simulations(source_file_id);

create index if not exists property_expenses_source_file_id_idx
  on public.property_expenses(source_file_id);

-- Install owner defaults and the one-time backfill helper before the RLS
-- migration. This lets the auth-aware app create owned rows while the initial
-- owner is registered and existing data is backfilled.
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

create or replace function public.apply_deal_source_draft(
  p_deal_id uuid,
  p_source_file_id uuid,
  p_deal_patch jsonb,
  p_units jsonb,
  p_simulation jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_unit_count integer := 0;
  v_simulation_count integer := 0;
begin
  if v_user_id is null then
    raise exception 'Authentication is required.' using errcode = '42501';
  end if;

  if jsonb_typeof(coalesce(p_deal_patch, '{}'::jsonb)) <> 'object' then
    raise exception 'p_deal_patch must be a JSON object.';
  end if;

  if jsonb_typeof(coalesce(p_units, '[]'::jsonb)) <> 'array' then
    raise exception 'p_units must be a JSON array.';
  end if;

  if not exists (
    select 1
    from public.deals d
    join public.source_files sf on sf.deal_id = d.id
    where d.id = p_deal_id
      and sf.id = p_source_file_id
      and d.owner_user_id = v_user_id
  ) then
    raise exception 'Owned deal/source file pair was not found.' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      p_deal_id::text || ':' || p_source_file_id::text,
      0
    )
  );

  update public.deals
  set
    property_name = case when p_deal_patch ? 'property_name' then nullif(p_deal_patch ->> 'property_name', '') else property_name end,
    address = case when p_deal_patch ? 'address' then nullif(p_deal_patch ->> 'address', '') else address end,
    asking_price = case when p_deal_patch ? 'asking_price' then nullif(p_deal_patch ->> 'asking_price', '')::numeric else asking_price end,
    gross_yield = case when p_deal_patch ? 'gross_yield_full' then nullif(p_deal_patch ->> 'gross_yield_full', '')::numeric else gross_yield end,
    gross_yield_full = case when p_deal_patch ? 'gross_yield_full' then nullif(p_deal_patch ->> 'gross_yield_full', '')::numeric else gross_yield_full end,
    current_yield = case when p_deal_patch ? 'current_yield' then nullif(p_deal_patch ->> 'current_yield', '')::numeric else current_yield end,
    monthly_rent_full = case when p_deal_patch ? 'monthly_rent_full' then nullif(p_deal_patch ->> 'monthly_rent_full', '')::numeric else monthly_rent_full end,
    annual_rent_full = case when p_deal_patch ? 'annual_rent_full' then nullif(p_deal_patch ->> 'annual_rent_full', '')::numeric else annual_rent_full end,
    monthly_rent_current = case when p_deal_patch ? 'monthly_rent_current' then nullif(p_deal_patch ->> 'monthly_rent_current', '')::numeric else monthly_rent_current end,
    annual_rent_current = case when p_deal_patch ? 'annual_rent_current' then nullif(p_deal_patch ->> 'annual_rent_current', '')::numeric else annual_rent_current end,
    property_type = case when p_deal_patch ? 'property_type' then nullif(p_deal_patch ->> 'property_type', '') else property_type end,
    structure = case when p_deal_patch ? 'structure' then nullif(p_deal_patch ->> 'structure', '') else structure end,
    built_year = case when p_deal_patch ? 'built_year' then nullif(p_deal_patch ->> 'built_year', '')::integer else built_year end,
    building_age = case when p_deal_patch ? 'building_age' then nullif(p_deal_patch ->> 'building_age', '')::integer else building_age end,
    land_area = case when p_deal_patch ? 'land_area' then nullif(p_deal_patch ->> 'land_area', '')::numeric else land_area end,
    building_area = case when p_deal_patch ? 'building_area' then nullif(p_deal_patch ->> 'building_area', '')::numeric else building_area end,
    total_units = case when p_deal_patch ? 'total_units' then nullif(p_deal_patch ->> 'total_units', '')::integer else total_units end,
    nearest_station = case when p_deal_patch ? 'nearest_station' then nullif(p_deal_patch ->> 'nearest_station', '') else nearest_station end,
    walk_minutes = case when p_deal_patch ? 'walk_minutes' then nullif(p_deal_patch ->> 'walk_minutes', '')::integer else walk_minutes end,
    broker_name = case when p_deal_patch ? 'broker_name' then nullif(p_deal_patch ->> 'broker_name', '') else broker_name end,
    memo = case when p_deal_patch ? 'memo' then nullif(p_deal_patch ->> 'memo', '') else memo end
  where id = p_deal_id;

  update public.deals
  set
    calculated_gross_yield_full = case
      when asking_price is null or asking_price <= 0 or annual_rent_full is null then null
      else round((annual_rent_full / asking_price * 100)::numeric, 2)
    end,
    calculated_current_yield = case
      when asking_price is null or asking_price <= 0 or annual_rent_current is null then null
      else round((annual_rent_current / asking_price * 100)::numeric, 2)
    end
  where id = p_deal_id;

  -- An empty array means that no unit rows were selected for Apply. Preserve
  -- previously applied source rows instead of treating it as delete-all.
  if jsonb_array_length(coalesce(p_units, '[]'::jsonb)) > 0 then
    delete from public.deal_units
    where deal_id = p_deal_id and source_file_id = p_source_file_id;

    insert into public.deal_units (
      deal_id,
      source_file_id,
      unit_name,
      floor_area,
      layout,
      rent_amount,
      rent_current,
      common_fee,
      parking_fee,
      other_fee,
      total_monthly_rent,
      occupancy_status,
      tenant_name_masked,
      notes
    )
    select
      p_deal_id,
      p_source_file_id,
      nullif(row_data ->> 'unit_name', ''),
      nullif(row_data ->> 'floor_area', '')::numeric,
      nullif(row_data ->> 'layout', ''),
      nullif(row_data ->> 'rent_current', '')::numeric,
      nullif(row_data ->> 'rent_current', '')::numeric,
      nullif(row_data ->> 'common_fee', '')::numeric,
      nullif(row_data ->> 'parking_fee', '')::numeric,
      nullif(row_data ->> 'other_fee', '')::numeric,
      nullif(row_data ->> 'total_monthly_rent', '')::numeric,
      nullif(row_data ->> 'occupancy_status', ''),
      nullif(row_data ->> 'tenant_name_masked', ''),
      nullif(row_data ->> 'notes', '')
    from jsonb_array_elements(coalesce(p_units, '[]'::jsonb)) as rows(row_data)
    where nullif(row_data ->> 'unit_name', '') is not null;

    get diagnostics v_unit_count = row_count;
  end if;

  if p_simulation is not null then
    if jsonb_typeof(p_simulation) <> 'object' then
      raise exception 'p_simulation must be a JSON object or null.';
    end if;

    delete from public.deal_simulations
    where deal_id = p_deal_id and source_file_id = p_source_file_id;

    insert into public.deal_simulations (
      deal_id,
      source_file_id,
      scenario_name,
      purchase_price,
      assumptions_json
    )
    values (
      p_deal_id,
      p_source_file_id,
      'Reviewed source draft',
      nullif(p_simulation ->> 'purchase_price', '')::numeric,
      p_simulation
    );
    v_simulation_count := 1;
  end if;

  update public.source_files
  set
    review_status = 'reviewed',
    reviewed_at = now(),
    reviewed_by = v_user_id,
    applied_at = now()
  where id = p_source_file_id and deal_id = p_deal_id;

  return jsonb_build_object(
    'deal_id', p_deal_id,
    'source_file_id', p_source_file_id,
    'deal_fields_updated', (
      select count(*) from jsonb_object_keys(coalesce(p_deal_patch, '{}'::jsonb))
    ),
    'units_applied', v_unit_count,
    'simulations_applied', v_simulation_count
  );
end;
$$;

revoke all on function public.apply_deal_source_draft(uuid, uuid, jsonb, jsonb, jsonb)
  from public, anon;
grant execute on function public.apply_deal_source_draft(uuid, uuid, jsonb, jsonb, jsonb)
  to authenticated;
