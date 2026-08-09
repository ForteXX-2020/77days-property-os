import Link from "next/link";
import { DataError } from "@/components/data-error";
import { RestoreDealButton } from "@/components/deals/DealActions";
import { EmptyState } from "@/components/empty-state";
import { EnvError } from "@/components/env-error";
import { PageHeading } from "@/components/page-heading";
import { getDeals, getDeletedDeals } from "@/lib/data";
import { MissingEnvError } from "@/lib/env";
import { formatJpy, formatPercent } from "@/lib/format";
import { DD_STAGE_LABELS, type DdStage } from "@/lib/dealConstants";
import { createDealCoverSignedUrlMap } from "@/lib/sourceFiles";
import type { DealRow } from "@/types/supabase";

export const dynamic = "force-dynamic";

function formatText(value: string | null | undefined) {
  return value ?? "-";
}

function formatDateTime(value: string | null | undefined) {
  if (!value) {
    return "-";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("ja-JP", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

function getManualFullYield(deal: DealRow) {
  return deal.gross_yield_full ?? deal.gross_yield;
}

function formatYield(value: number | null | undefined) {
  if (value === null || value === undefined) {
    return "—";
  }

  return formatPercent(value);
}

export default async function DealsPage() {
  try {
    const [deals, deletedDeals] = await Promise.all([
      getDeals(),
      getDeletedDeals()
    ]);
    const coverSignedUrls = await createDealCoverSignedUrlMap(deals);

    return (
      <div>
        <PageHeading
          eyebrow="DD Intake"
          title="Deals"
          description="Photo-first diligence pipeline with listing links and explicit DD stages."
        />

        <section className="rounded border border-ink/10 bg-white p-5 shadow-panel">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-clay">Deal List</p>
              <h2 className="text-xl font-bold text-ink">Intake Pipeline</h2>
            </div>
            <div className="flex flex-col gap-2 sm:items-end">
              <Link
                href="/deals/new"
                className="rounded-lg border-2 border-black bg-yellow-400 px-4 py-2 text-sm font-semibold text-black shadow-sm transition hover:bg-yellow-300"
              >
                New Deal
              </Link>
              <p className="text-sm text-ink/60">{deals.length} rows</p>
            </div>
          </div>

          <div className="mt-5">
            {deals.length === 0 ? (
              <EmptyState message="No deals were returned." />
            ) : (
              <DealCards deals={deals} coverSignedUrls={coverSignedUrls} />
            )}
          </div>
        </section>

        <section className="mt-6 rounded border border-ink/10 bg-white p-5 shadow-panel">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-clay">Deleted Deals</p>
              <h2 className="text-xl font-bold text-ink">Recoverable Archive</h2>
            </div>
            <p className="text-sm text-ink/60">{deletedDeals.length} rows</p>
          </div>

          <div className="mt-5">
            {deletedDeals.length === 0 ? (
              <EmptyState message="No deleted deals." />
            ) : (
              <DealsTable deals={deletedDeals} showRestore />
            )}
          </div>
        </section>
      </div>
    );
  } catch (error) {
    if (error instanceof MissingEnvError) {
      return <EnvError error={error} />;
    }

    return (
      <DataError
        message={error instanceof Error ? error.message : "An unknown error occurred."}
      />
    );
  }
}

function DealCards({
  deals,
  coverSignedUrls
}: {
  deals: DealRow[];
  coverSignedUrls: Record<string, string>;
}) {
  return (
    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      {deals.map((deal) => {
        const stage = (deal.dd_stage ?? "inquiry") as DdStage;
        const stageLabel = DD_STAGE_LABELS[stage] ?? stage;
        const coverImageUrl = coverSignedUrls[deal.id] ?? deal.cover_image_url;

        return (
          <article
            key={deal.id}
            className="overflow-hidden rounded-xl border border-ink/10 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-panel"
          >
            <div
              role="img"
              aria-label={
                coverImageUrl
                  ? `${deal.property_name ?? deal.deal_name} cover`
                  : "No property photo"
              }
              className="aspect-video bg-gradient-to-br from-stone-200 via-stone-100 to-yellow-100 bg-cover bg-center"
              style={
                coverImageUrl
                  ? { backgroundImage: `url(${JSON.stringify(coverImageUrl)})` }
                  : undefined
              }
            >
              {!coverImageUrl ? (
                <div className="flex h-full items-center justify-center text-sm font-semibold text-ink/40">
                  No property photo
                </div>
              ) : null}
            </div>

            <div className="space-y-4 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Link
                    href={`/deals/${deal.id}`}
                    className="text-lg font-bold text-ink underline-offset-4 hover:underline"
                  >
                    {deal.deal_name}
                  </Link>
                  <p className="mt-1 text-sm text-ink/60">
                    {formatText(deal.property_name)}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-yellow-100 px-3 py-1 text-xs font-semibold text-yellow-900">
                  {stageLabel}
                </span>
              </div>

              <p className="text-sm text-ink/60">{formatText(deal.address)}</p>

              <div className="grid grid-cols-3 gap-2 border-y border-ink/10 py-3 text-sm">
                <CardMetric label="Price" value={formatJpy(deal.asking_price)} />
                <CardMetric
                  label="Full yield"
                  value={formatYield(getManualFullYield(deal))}
                />
                <CardMetric label="Current" value={formatYield(deal.current_yield)} />
              </div>

              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="text-ink/50">{deal.status}</span>
                {deal.source_url ? (
                  <a
                    href={deal.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-black underline-offset-4 hover:underline"
                  >
                    Open listing
                  </a>
                ) : (
                  <span className="text-ink/35">No listing URL</span>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function CardMetric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase text-ink/40">{label}</p>
      <p className="mt-1 truncate font-semibold text-ink">{value}</p>
    </div>
  );
}

function DealsTable({
  deals,
  showRestore = false
}: {
  deals: DealRow[];
  showRestore?: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full border-separate border-spacing-0 text-left text-sm">
        <thead>
          <tr className="text-xs uppercase text-ink/50">
            <TableHeader>Deal</TableHeader>
            <TableHeader>Property</TableHeader>
            <TableHeader>Address</TableHeader>
            <TableHeader>Asking Price</TableHeader>
            <TableHeader>満室想定利回り</TableHeader>
            <TableHeader>現況利回り</TableHeader>
            <TableHeader>Status</TableHeader>
            <TableHeader>Decision</TableHeader>
            <TableHeader>Updated</TableHeader>
            {showRestore ? <TableHeader>Action</TableHeader> : null}
          </tr>
        </thead>
        <tbody>
          {deals.map((deal) => (
            <tr key={deal.id}>
              <TableCell strong>
                <Link
                  href={`/deals/${deal.id}`}
                  className="font-semibold text-black underline-offset-4 hover:underline"
                >
                  {deal.deal_name}
                </Link>
              </TableCell>
              <TableCell>{formatText(deal.property_name)}</TableCell>
              <TableCell>{formatText(deal.address)}</TableCell>
              <TableCell>{formatJpy(deal.asking_price)}</TableCell>
              <TableCell>{formatYield(getManualFullYield(deal))}</TableCell>
              <TableCell>{formatYield(deal.current_yield)}</TableCell>
              <TableCell>{deal.status}</TableCell>
              <TableCell>{formatText(deal.final_decision)}</TableCell>
              <TableCell>{formatDateTime(deal.updated_at)}</TableCell>
              {showRestore ? (
                <TableCell>
                  <RestoreDealButton dealId={deal.id} />
                </TableCell>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TableHeader({ children }: { children: React.ReactNode }) {
  return (
    <th className="border-b border-ink/10 px-3 py-3 font-semibold">
      {children}
    </th>
  );
}

function TableCell({
  children,
  strong = false
}: {
  children: React.ReactNode;
  strong?: boolean;
}) {
  return (
    <td
      className={`border-b border-ink/10 px-3 py-4 align-top ${
        strong ? "font-medium text-ink" : "text-ink/70"
      }`}
    >
      {children}
    </td>
  );
}
