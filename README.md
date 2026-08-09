# 77Days Property OS MVP

Next.js App Router, TypeScript, Tailwind CSS, and Supabase JS client MVP for a property portfolio dashboard.

## Setup

Create `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=your-supabase-url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
OPENAI_API_KEY=your-server-only-openai-key
# Optional overrides
OPENAI_MODEL=gpt-4o-mini
OPENAI_OCR_MODEL=gpt-4o-mini
```

`NEXT_PUBLIC_SUPABASE_ANON_KEY` remains supported as a legacy fallback. Never
prefix `OPENAI_API_KEY` with `NEXT_PUBLIC_`.

Install dependencies and start the app:

```bash
npm install
npm run dev
```

## Pages

- `/dashboard`
- `/property-summary`
- `/deals`
- `/login`

## Supabase views

- `portfolio_kpi_view`
- `property_summary_view`
- `alerts_view`

## DD Intake workflow

1. Create a Deal and upload a CSV, XLSX, PDF, or supported image.
2. Process the file. Text PDFs are parsed locally; scanned PDFs and images use
   server-side OpenAI OCR.
3. Generate the semantic AI Draft.
4. Use Review & Apply to edit and explicitly apply selected Deal, Rent Roll,
   and Simulation candidates.
5. Upload property images with document type `photos`, then select a private
   Storage-backed representative image on the Deal detail page.
6. Add notes, decisions, and follow-ups to the DD timeline. DD stage changes
   append milestone entries automatically.

Supabase Auth and ownership-scoped RLS protect portfolio, DD, research-history,
Storage, and view access. Use this rollout order for an existing workspace:

1. Apply `20260806065103_complete_review_apply_foundation.sql`.
2. Deploy the auth-aware app and register the intended initial owner.
3. Copy that user's UUID from Supabase Authentication and run this once in the
   SQL editor:

```sql
select private.assign_initial_owner('<AUTH_USER_UUID>'::uuid);
```

4. Verify that the workspace owner columns and `storage.objects.owner_id` for
   `source-files` contain no null values.
5. Apply `20260806065104_secure_authenticated_workspace.sql`, then
   `20260809163615_add_deal_listing_cards.sql`, then
   `20260809165550_add_deal_cover_source_and_five_stage_dd.sql`, then
   `20260809175818_add_deal_dd_timeline_trigger.sql`.
6. Smoke-test the dashboard, Deal cards/detail, listing links, source-file
   upload/download, DD timeline, stage history, and Review & Apply.

The RLS migration aborts before changing policies if no Auth user exists or any
owner field is still null. The helper assigns only existing unowned rows. Do not
commit the real user UUID, email address, or an email-derived hash. Subsequent
users receive isolated empty workspaces.
