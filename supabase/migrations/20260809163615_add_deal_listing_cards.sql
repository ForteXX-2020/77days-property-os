-- Listing-card presentation and explicit DD pipeline stage.

alter table public.deals
  add column if not exists cover_image_url text null,
  add column if not exists dd_stage text not null default 'initial_review';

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

create index if not exists deals_dd_stage_updated_at_idx
  on public.deals(dd_stage, updated_at desc)
  where deleted_at is null;

comment on column public.deals.source_url is
  'Canonical external listing URL for the Deal.';

comment on column public.deals.cover_image_url is
  'HTTP(S) image URL used as the Deal card and detail cover image.';

comment on column public.deals.dd_stage is
  'Explicit due-diligence stage, separate from lifecycle status and final decision.';
