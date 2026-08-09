"use client";

import { useFormState, useFormStatus } from "react-dom";
import {
  updateDealOverview,
  type UpdateDealOverviewActionState
} from "@/app/deals/actions";
import {
  DD_STAGE_LABELS,
  DD_STAGE_OPTIONS
} from "@/lib/dealConstants";
import type { DealRow } from "@/types/supabase";

const initialState: UpdateDealOverviewActionState = {
  status: "idle",
  message: ""
};

export function DealOverviewForm({ deal }: { deal: DealRow }) {
  const action = updateDealOverview.bind(null, deal.id);
  const [state, formAction] = useFormState(action, initialState);

  return (
    <form action={formAction} className="mt-4 space-y-4">
      <label className="block">
        <span className="text-sm font-medium text-ink/70">DD stage</span>
        <select
          name="dd_stage"
          defaultValue={deal.dd_stage ?? "initial_review"}
          className="mt-1 w-full rounded border border-ink/15 bg-white px-3 py-2 text-sm text-ink"
        >
          {DD_STAGE_OPTIONS.map((stage) => (
            <option key={stage} value={stage}>
              {DD_STAGE_LABELS[stage]}
            </option>
          ))}
        </select>
      </label>

      <UrlField
        label="Listing URL"
        name="source_url"
        defaultValue={deal.source_url}
      />
      <UrlField
        label="Cover image URL"
        name="cover_image_url"
        defaultValue={deal.cover_image_url}
      />

      {state.status !== "idle" ? (
        <p
          className={`rounded border px-3 py-2 text-sm ${
            state.status === "success"
              ? "border-green-200 bg-green-50 text-green-700"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {state.message}
        </p>
      ) : null}

      <SubmitButton />
    </form>
  );
}

function UrlField({
  label,
  name,
  defaultValue
}: {
  label: string;
  name: string;
  defaultValue?: string | null;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-ink/70">{label}</span>
      <input
        type="url"
        name={name}
        defaultValue={defaultValue ?? ""}
        placeholder="https://..."
        className="mt-1 w-full rounded border border-ink/15 px-3 py-2 text-sm text-ink"
      />
    </label>
  );
}

function SubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full rounded-lg border-2 border-black bg-yellow-400 px-4 py-2 text-sm font-semibold text-black shadow-sm transition hover:bg-yellow-300 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {pending ? "Saving..." : "Save overview"}
    </button>
  );
}
