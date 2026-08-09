-- Keep the DD timeline complete even when a stage is changed outside the UI.
-- Existing Deals are intentionally not backfilled with artificial events.

create or replace function private.record_deal_dd_stage_timeline()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  previous_stage text;
  event_body text;
begin
  if tg_op = 'UPDATE' and old.dd_stage is not distinct from new.dd_stage then
    return new;
  end if;

  previous_stage := case when tg_op = 'UPDATE' then old.dd_stage else null end;
  event_body := case
    when tg_op = 'INSERT' then
      format('DD stage set to `%s`.', new.dd_stage)
    else
      format('DD stage changed from `%s` to `%s`.', previous_stage, new.dd_stage)
  end;

  insert into public.deal_journal_entries (
    deal_id,
    owner_user_id,
    entry_type,
    source_channel,
    title,
    body_markdown,
    key_points,
    occurred_at
  )
  values (
    new.id,
    new.owner_user_id,
    'milestone',
    'property_os',
    'DD stage updated',
    event_body,
    jsonb_build_array(
      jsonb_build_object(
        'kind', 'dd_stage_change',
        'from', previous_stage,
        'to', new.dd_stage
      )
    ),
    now()
  );

  return new;
end;
$$;

revoke all on function private.record_deal_dd_stage_timeline()
  from public, anon, authenticated, service_role;

drop trigger if exists record_deal_dd_stage_timeline_trigger
  on public.deals;

create trigger record_deal_dd_stage_timeline_trigger
after insert or update of dd_stage on public.deals
for each row execute function private.record_deal_dd_stage_timeline();

comment on function private.record_deal_dd_stage_timeline() is
  'Appends an owner-scoped Deal journal milestone for each initial or changed DD stage.';
