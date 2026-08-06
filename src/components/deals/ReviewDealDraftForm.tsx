"use client";

import { useFormState, useFormStatus } from "react-dom";
import {
  applyDealDraftFromSourceFile,
  initialApplyDealDraftState
} from "@/app/deals/actions";
import type { DealAiDraft, DraftRecord } from "@/lib/sourceFileDraft";

const DEAL_FIELDS = [
  ["property_name", "物件名", "text"],
  ["address", "所在地", "text"],
  ["asking_price", "売出価格", "number"],
  ["gross_yield_full", "満室想定利回り", "number"],
  ["current_yield", "現況利回り", "number"],
  ["monthly_rent_full", "満室月額賃料", "number"],
  ["annual_rent_full", "満室年額賃料", "number"],
  ["monthly_rent_current", "現況月額賃料", "number"],
  ["annual_rent_current", "現況年額賃料", "number"],
  ["property_type", "物件種別", "text"],
  ["structure", "構造", "text"],
  ["built_year", "築年", "number"],
  ["building_age", "築年数", "number"],
  ["land_area", "土地面積", "number"],
  ["building_area", "建物面積", "number"],
  ["total_units", "総戸数", "number"],
  ["nearest_station", "最寄駅", "text"],
  ["walk_minutes", "徒歩分数", "number"],
  ["broker_name", "仲介会社", "text"],
  ["memo", "メモ", "text"]
] as const;

const UNIT_FIELDS = [
  ["unit_name", "部屋", "text"],
  ["floor_area", "面積", "number"],
  ["layout", "間取り", "text"],
  ["rent_current", "現況賃料", "number"],
  ["common_fee", "共益費", "number"],
  ["parking_fee", "駐車場", "number"],
  ["other_fee", "その他", "number"],
  ["total_monthly_rent", "月額合計", "number"],
  ["occupancy_status", "入居状況", "text"],
  ["tenant_name_masked", "入居者（マスク済）", "text"],
  ["notes", "備考", "text"]
] as const;

const SIMULATION_FIELDS = [
  ["purchase_price", "購入価格"],
  ["monthly_rent_full", "満室月額賃料"],
  ["annual_rent_full", "満室年額賃料"],
  ["monthly_rent_current", "現況月額賃料"],
  ["annual_rent_current", "現況年額賃料"],
  ["occupancy_rate", "稼働率"],
  ["operating_expense_monthly", "月額運営費"],
  ["repair_reserve_annual", "年間修繕積立"],
  ["fixed_asset_tax_annual", "年間固定資産税"],
  ["insurance_annual", "年間保険料"],
  ["notes", "前提メモ"]
] as const;

export function ReviewDealDraftForm({
  dealId,
  sourceFileId,
  draft
}: {
  dealId: string;
  sourceFileId: string;
  draft: DealAiDraft;
}) {
  const action = applyDealDraftFromSourceFile.bind(null, dealId, sourceFileId);
  const [state, formAction] = useFormState(action, initialApplyDealDraftState);

  return (
    <form action={formAction} className="space-y-6">
      {state.status === "error" ? (
        <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {state.message}
        </p>
      ) : null}

      <section className="rounded border border-ink/10 bg-white p-5 shadow-panel">
        <h2 className="text-xl font-bold text-ink">Dealへ反映する項目</h2>
        <p className="mt-2 text-sm text-ink/60">
          チェックした項目だけを更新します。値は反映前に修正できます。
        </p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {DEAL_FIELDS.map(([key, label, type]) => (
            <DraftField
              key={key}
              checkboxName="deal_field"
              checkboxValue={key}
              inputName={`deal_${key}`}
              label={label}
              type={type}
              value={draft.deal_candidate[key]}
            />
          ))}
        </div>
      </section>

      <section className="rounded border border-ink/10 bg-white p-5 shadow-panel">
        <h2 className="text-xl font-bold text-ink">Rent Rollへ反映</h2>
        <p className="mt-2 text-sm text-ink/60">
          同じ資料から再適用した場合、この資料由来の行だけを置き換えます。
        </p>
        <div className="mt-4 space-y-4">
          {draft.deal_units_candidate.length === 0 ? (
            <p className="text-sm text-ink/60">候補行はありません。</p>
          ) : (
            draft.deal_units_candidate.map((unit, index) => (
              <fieldset key={index} className="rounded border border-ink/10 p-4">
                <label className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <input
                    type="checkbox"
                    name="unit_selected"
                    value={index}
                    defaultChecked
                  />
                  行 {index + 1} を反映
                </label>
                <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {UNIT_FIELDS.map(([key, label, type]) => (
                    <ValueInput
                      key={key}
                      name={`unit_${index}_${key}`}
                      label={label}
                      type={type}
                      value={unit[key]}
                    />
                  ))}
                </div>
              </fieldset>
            ))
          )}
        </div>
      </section>

      <section className="rounded border border-ink/10 bg-white p-5 shadow-panel">
        <label className="flex items-center gap-2 text-xl font-bold text-ink">
          <input
            type="checkbox"
            name="apply_simulation"
            value="true"
            defaultChecked={hasAnyValue(draft.simulation_candidate)}
          />
          Simulationへ反映
        </label>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {SIMULATION_FIELDS.map(([key, label]) => (
            <ValueInput
              key={key}
              name={`simulation_${key}`}
              label={label}
              type={key === "notes" ? "text" : "number"}
              value={draft.simulation_candidate[key]}
            />
          ))}
        </div>
      </section>

      {draft.warnings.length > 0 ? (
        <section className="rounded border border-yellow-300 bg-yellow-50 p-4">
          <h2 className="font-bold text-yellow-900">抽出時の警告</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-yellow-900">
            {draft.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="flex justify-end">
        <SubmitButton />
      </div>
    </form>
  );
}

function DraftField({
  checkboxName,
  checkboxValue,
  inputName,
  label,
  type,
  value
}: {
  checkboxName: string;
  checkboxValue: string;
  inputName: string;
  label: string;
  type: "text" | "number";
  value: unknown;
}) {
  const hasValue = value !== null && value !== undefined && value !== "";

  return (
    <div className="rounded border border-ink/10 p-3">
      <label className="flex items-center gap-2 text-sm font-semibold text-ink">
        <input
          type="checkbox"
          name={checkboxName}
          value={checkboxValue}
          defaultChecked={hasValue}
        />
        {label}
      </label>
      <input
        name={inputName}
        type={type}
        step={type === "number" ? "any" : undefined}
        defaultValue={formatInputValue(value)}
        className="mt-2 w-full rounded border border-ink/20 px-3 py-2 text-sm"
      />
    </div>
  );
}

function ValueInput({
  name,
  label,
  type,
  value
}: {
  name: string;
  label: string;
  type: "text" | "number";
  value: unknown;
}) {
  return (
    <label className="block text-xs font-semibold text-ink/70">
      {label}
      <input
        name={name}
        type={type}
        step={type === "number" ? "any" : undefined}
        defaultValue={formatInputValue(value)}
        className="mt-1 w-full rounded border border-ink/20 px-3 py-2 text-sm font-normal text-ink"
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
      className="rounded-lg border-2 border-black bg-yellow-400 px-6 py-3 text-sm font-bold text-black shadow-sm transition hover:bg-yellow-300 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {pending ? "反映中..." : "Review済みとしてApply"}
    </button>
  );
}

function formatInputValue(value: unknown) {
  if (value === null || value === undefined) {
    return "";
  }

  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : "";
}

function hasAnyValue(record: DraftRecord) {
  return Object.values(record).some(
    (value) => value !== null && value !== undefined && value !== ""
  );
}
