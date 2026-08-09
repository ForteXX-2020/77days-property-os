"use client";

import { useEffect, useRef } from "react";
import { useFormState, useFormStatus } from "react-dom";
import {
  createDealJournalEntry,
  type CreateDealJournalEntryActionState
} from "@/app/deals/actions";
import {
  DEAL_JOURNAL_ENTRY_TYPE_LABELS,
  MANUAL_DEAL_JOURNAL_ENTRY_TYPE_OPTIONS
} from "@/lib/dealConstants";

const initialState: CreateDealJournalEntryActionState = {
  status: "idle",
  message: ""
};

export function DealJournalForm({ dealId }: { dealId: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const action = createDealJournalEntry.bind(null, dealId);
  const [state, formAction] = useFormState(action, initialState);

  useEffect(() => {
    if (state.status === "success") {
      formRef.current?.reset();
    }
  }, [state]);

  return (
    <form
      ref={formRef}
      action={formAction}
      className="mt-5 rounded-lg border border-ink/10 bg-paper/40 p-4"
    >
      <div className="grid gap-4 md:grid-cols-3">
        <label className="block">
          <span className="text-sm font-medium text-ink/70">Entry type</span>
          <select
            name="entry_type"
            defaultValue="note"
            className="mt-1 w-full rounded border border-ink/15 bg-white px-3 py-2 text-sm text-ink"
          >
            {MANUAL_DEAL_JOURNAL_ENTRY_TYPE_OPTIONS.map((entryType) => (
              <option key={entryType} value={entryType}>
                {DEAL_JOURNAL_ENTRY_TYPE_LABELS[entryType]}
              </option>
            ))}
          </select>
        </label>

        <label className="block md:col-span-2">
          <span className="text-sm font-medium text-ink/70">Title</span>
          <input
            name="title"
            maxLength={160}
            placeholder="Optional short summary"
            className="mt-1 w-full rounded border border-ink/15 bg-white px-3 py-2 text-sm text-ink"
          />
        </label>
      </div>

      <label className="mt-4 block">
        <span className="text-sm font-medium text-ink/70">Entry</span>
        <textarea
          name="body_markdown"
          required
          maxLength={10000}
          rows={4}
          placeholder="Record the broker update, finding, decision, or follow-up."
          className="mt-1 w-full rounded border border-ink/15 bg-white px-3 py-2 text-sm text-ink"
        />
      </label>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <label className="block">
          <span className="text-sm font-medium text-ink/70">Occurred on</span>
          <input
            type="date"
            name="occurred_on"
            className="mt-1 w-full rounded border border-ink/15 bg-white px-3 py-2 text-sm text-ink"
          />
          <span className="mt-1 block text-xs text-ink/45">
            Leave blank to use the current time.
          </span>
        </label>

        <label className="block">
          <span className="text-sm font-medium text-ink/70">Decision reason</span>
          <textarea
            name="decision_reason"
            maxLength={5000}
            rows={3}
            placeholder="Optional rationale"
            className="mt-1 w-full rounded border border-ink/15 bg-white px-3 py-2 text-sm text-ink"
          />
        </label>

        <label className="block">
          <span className="text-sm font-medium text-ink/70">Next action</span>
          <textarea
            name="next_action"
            maxLength={2000}
            rows={3}
            placeholder="Optional follow-up"
            className="mt-1 w-full rounded border border-ink/15 bg-white px-3 py-2 text-sm text-ink"
          />
        </label>
      </div>

      {state.status !== "idle" ? (
        <p
          className={`mt-4 rounded border px-3 py-2 text-sm ${
            state.status === "success"
              ? "border-green-200 bg-green-50 text-green-700"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {state.message}
        </p>
      ) : null}

      <div className="mt-4 flex justify-end">
        <SubmitButton />
      </div>
    </form>
  );
}

function SubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-lg border-2 border-black bg-yellow-400 px-5 py-2 text-sm font-semibold text-black shadow-sm transition hover:bg-yellow-300 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {pending ? "Adding..." : "Add to timeline"}
    </button>
  );
}
