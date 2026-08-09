-- Connect Deal cover images to private source files and align DD stages with
-- the five-step product specification approved on 2026-08-07.

alter table public.deals
  add column if not exists cover_source_file_id uuid null
    references public.source_files(id) on delete set null;

create index if not exists deals_cover_source_file_id_idx
  on public.deals(cover_source_file_id)
  where cover_source_file_id is not null;

alter table public.deals
  drop constraint if exists deals_dd_stage_check;

update public.deals
set dd_stage = case dd_stage
  when 'initial_review' then 'inquiry'
  when 'document_collection' then 'additional_documents'
  when 'underwriting' then 'additional_documents'
  when 'site_visit' then 'additional_documents'
  when 'offer' then 'application'
  when 'financing' then 'application'
  when 'closing' then 'contracted'
  when 'complete' then 'settlement'
  else dd_stage
end;

alter table public.deals
  alter column dd_stage set default 'inquiry';

do $$
begin
  alter table public.deals
    add constraint deals_dd_stage_check
    check (
      dd_stage in (
        'inquiry',
        'additional_documents',
        'application',
        'contracted',
        'settlement'
      )
    );
exception when duplicate_object then null;
end;
$$;

create or replace function private.validate_deal_cover_source_file()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.cover_source_file_id is null then
    return new;
  end if;

  if not exists (
    select 1
    from public.source_files sf
    where sf.id = new.cover_source_file_id
      and sf.deal_id = new.id
      and sf.document_type = 'photos'
      and coalesce(sf.file_type, '') like 'image/%'
  ) then
    raise exception
      'Cover source file must be an image photo attached to the same Deal.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function private.validate_deal_cover_source_file()
  from public, anon, authenticated, service_role;

drop trigger if exists validate_deal_cover_source_file_trigger
  on public.deals;

create trigger validate_deal_cover_source_file_trigger
before insert or update of cover_source_file_id on public.deals
for each row execute function private.validate_deal_cover_source_file();

comment on column public.deals.cover_source_file_id is
  'Private Storage-backed photo source selected as the representative Deal image.';
