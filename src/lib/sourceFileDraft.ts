import type { Json } from "@/types/supabase";

export type DraftRecord = Record<string, Json>;

export type DealAiDraft = {
  deal_candidate: DraftRecord;
  deal_units_candidate: DraftRecord[];
  simulation_candidate: DraftRecord;
  warnings: string[];
};

export function isRecord(value: unknown): value is DraftRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function getAiDraftFromExtractedJson(
  extractedJson: Json | null | undefined
): DealAiDraft | null {
  if (!isRecord(extractedJson) || !isRecord(extractedJson.ai_draft)) {
    return null;
  }

  const draft = extractedJson.ai_draft;

  return {
    deal_candidate: isRecord(draft.deal_candidate)
      ? draft.deal_candidate
      : {},
    deal_units_candidate: Array.isArray(draft.deal_units_candidate)
      ? draft.deal_units_candidate.filter(isRecord)
      : [],
    simulation_candidate: isRecord(draft.simulation_candidate)
      ? draft.simulation_candidate
      : {},
    warnings: Array.isArray(draft.warnings)
      ? draft.warnings.filter((value): value is string => typeof value === "string")
      : []
  };
}

export function getParserResultFromExtractedJson(
  extractedJson: Json | null | undefined
) {
  if (isRecord(extractedJson) && "parser_result" in extractedJson) {
    return extractedJson.parser_result as Json;
  }

  return extractedJson ?? null;
}
