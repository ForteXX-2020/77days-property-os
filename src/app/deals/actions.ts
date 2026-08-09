"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  normalizeDealMetrics,
  parseDealNumberInput
} from "@/lib/dealMetrics";
import {
  DD_STAGE_OPTIONS,
  MANUAL_DEAL_JOURNAL_ENTRY_TYPE_OPTIONS,
  SOURCE_FILE_DOCUMENT_TYPE_OPTIONS
} from "@/lib/dealConstants";
import { generateDealAiDraft } from "@/lib/sourceFileAiDraft";
import {
  getSourceFileParserKind,
  getSourceFileUnsupportedReason,
  parseSourceFileBytes,
  SourceFileOcrRequiredError
} from "@/lib/sourceFileParser";
import { extractSourceFileWithOpenAiOcr } from "@/lib/sourceFileOcr";
import { SOURCE_FILES_BUCKET } from "@/lib/sourceFiles";
import {
  isDealSourceFileStoragePath,
  normalizeSourceFileStoragePath,
  SOURCE_FILE_MAX_UPLOAD_BYTES
} from "@/lib/sourceFilePresentation";
import { createSupabaseClient } from "@/lib/supabaseClient";
import type {
  DealInsert,
  DealJournalEntryInsert,
  Json,
  SourceFileInsert
} from "@/types/supabase";

export type CreateDealActionState = {
  status: "idle" | "error";
  message: string;
  warnings: string[];
};

export type UploadDealSourceFileActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

export type ApplyDealDraftActionState = {
  status: "idle" | "error";
  message: string;
};

export type UpdateDealOverviewActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

export type CreateDealJournalEntryActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

export const initialApplyDealDraftState: ApplyDealDraftActionState = {
  status: "idle",
  message: ""
};

const APPLY_DEAL_TEXT_FIELDS = new Set([
  "property_name",
  "address",
  "property_type",
  "structure",
  "nearest_station",
  "broker_name",
  "memo"
]);
const APPLY_DEAL_NUMBER_FIELDS = new Set([
  "asking_price",
  "gross_yield_full",
  "current_yield",
  "monthly_rent_full",
  "annual_rent_full",
  "monthly_rent_current",
  "annual_rent_current",
  "built_year",
  "building_age",
  "land_area",
  "building_area",
  "total_units",
  "walk_minutes"
]);
const APPLY_UNIT_NUMBER_FIELDS = [
  "floor_area",
  "rent_current",
  "common_fee",
  "parking_fee",
  "other_fee",
  "total_monthly_rent"
] as const;
const APPLY_SIMULATION_NUMBER_FIELDS = [
  "purchase_price",
  "monthly_rent_full",
  "annual_rent_full",
  "monthly_rent_current",
  "annual_rent_current",
  "occupancy_rate",
  "operating_expense_monthly",
  "repair_reserve_annual",
  "fixed_asset_tax_annual",
  "insurance_annual"
] as const;

function getRequiredString(formData: FormData, key: string) {
  const value = formData.get(key);

  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${key} is required.`);
  }

  return value.trim();
}

function getOptionalString(formData: FormData, key: string) {
  const value = formData.get(key);

  if (typeof value !== "string" || value.trim() === "") {
    return null;
  }

  return value.trim();
}

function getOptionalHttpUrl(formData: FormData, key: string) {
  const value = getOptionalString(formData, key);

  if (!value) {
    return null;
  }

  const url = new URL(value);

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`${key} must use http or https.`);
  }

  return url.toString();
}

function getDdStage(formData: FormData) {
  const value = getRequiredString(formData, "dd_stage");

  if (!DD_STAGE_OPTIONS.includes(value as (typeof DD_STAGE_OPTIONS)[number])) {
    throw new Error("dd_stage is invalid.");
  }

  return value;
}

function getManualDealJournalEntryType(formData: FormData) {
  const value = getRequiredString(formData, "entry_type");

  if (
    !MANUAL_DEAL_JOURNAL_ENTRY_TYPE_OPTIONS.includes(
      value as (typeof MANUAL_DEAL_JOURNAL_ENTRY_TYPE_OPTIONS)[number]
    )
  ) {
    throw new Error("entry_type is invalid.");
  }

  return value as (typeof MANUAL_DEAL_JOURNAL_ENTRY_TYPE_OPTIONS)[number];
}

function getJournalOccurredAt(formData: FormData) {
  const occurredOn = getOptionalString(formData, "occurred_on");

  if (!occurredOn) {
    return new Date().toISOString();
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(occurredOn)) {
    throw new Error("occurred_on must be a valid date.");
  }

  const occurredAt = new Date(`${occurredOn}T12:00:00.000Z`);

  if (
    Number.isNaN(occurredAt.getTime()) ||
    occurredAt.toISOString().slice(0, 10) !== occurredOn
  ) {
    throw new Error("occurred_on must be a valid date.");
  }

  return occurredAt.toISOString();
}

function getMetricInput(formData: FormData) {
  const fields = [
    { key: "asking_price", label: "Asking price" },
    { key: "monthly_rent_full", label: "Monthly rent full" },
    { key: "annual_rent_full", label: "Annual rent full" },
    { key: "monthly_rent_current", label: "Monthly rent current" },
    { key: "annual_rent_current", label: "Annual rent current" },
    { key: "gross_yield_full", label: "満室想定利回り" },
    { key: "current_yield", label: "現況利回り" }
  ] as const;

  const errors: string[] = [];
  const values = {
    asking_price: null as number | null,
    monthly_rent_full: null as number | null,
    annual_rent_full: null as number | null,
    monthly_rent_current: null as number | null,
    annual_rent_current: null as number | null,
    gross_yield_full: null as number | null,
    current_yield: null as number | null
  };

  for (const field of fields) {
    const parsed = parseDealNumberInput(formData.get(field.key), field.label);

    if (parsed.error) {
      errors.push(parsed.error);
    }

    values[field.key] = parsed.value;
  }

  return {
    values,
    errors
  };
}

function getDocumentType(formData: FormData) {
  const value = getOptionalString(formData, "document_type");

  if (
    value &&
    SOURCE_FILE_DOCUMENT_TYPE_OPTIONS.includes(
      value as (typeof SOURCE_FILE_DOCUMENT_TYPE_OPTIONS)[number]
    )
  ) {
    return value;
  }

  throw new Error("document_type is required.");
}

export async function createDeal(
  _previousState: CreateDealActionState,
  formData: FormData
): Promise<CreateDealActionState> {
  let dealName: string;
  let sourceUrl: string | null;
  let coverImageUrl: string | null;
  let ddStage: string;

  try {
    dealName = getRequiredString(formData, "deal_name");
    sourceUrl = getOptionalHttpUrl(formData, "source_url");
    coverImageUrl = getOptionalHttpUrl(formData, "cover_image_url");
    ddStage = getDdStage(formData);
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Deal name is required.",
      warnings: []
    };
  }

  const metricInput = getMetricInput(formData);
  const normalizedMetrics = normalizeDealMetrics(metricInput.values);
  const errors = [...metricInput.errors, ...normalizedMetrics.errors];

  if (errors.length > 0) {
    return {
      status: "error",
      message: errors.join(" "),
      warnings: normalizedMetrics.warnings
    };
  }

  const payload: DealInsert = {
    deal_name: dealName,
    property_name: getOptionalString(formData, "property_name"),
    address: getOptionalString(formData, "address"),
    source_url: sourceUrl,
    cover_image_url: coverImageUrl,
    dd_stage: ddStage,
    asking_price: normalizedMetrics.values.asking_price,
    monthly_rent_full: normalizedMetrics.values.monthly_rent_full,
    annual_rent_full: normalizedMetrics.values.annual_rent_full,
    monthly_rent_current: normalizedMetrics.values.monthly_rent_current,
    annual_rent_current: normalizedMetrics.values.annual_rent_current,
    gross_yield: normalizedMetrics.values.gross_yield_full,
    gross_yield_full: normalizedMetrics.values.gross_yield_full,
    current_yield: normalizedMetrics.values.current_yield,
    calculated_gross_yield_full:
      normalizedMetrics.values.calculated_gross_yield_full,
    calculated_current_yield: normalizedMetrics.values.calculated_current_yield,
    property_type: getOptionalString(formData, "property_type"),
    status: getOptionalString(formData, "status") ?? "sourced",
    final_decision: getOptionalString(formData, "final_decision") ?? "undecided",
    memo: getOptionalString(formData, "memo"),
    next_action: getOptionalString(formData, "next_action")
  };

  const supabase = createSupabaseClient();
  const { data, error } = await supabase
    .from("deals")
    .insert(payload)
    .select("id")
    .single();

  if (error) {
    return {
      status: "error",
      message: `Failed to create deal: ${error.message}`,
      warnings: normalizedMetrics.warnings
    };
  }

  redirect(`/deals/${data.id}`);
}

export async function updateDealOverview(
  dealId: string,
  _previousState: UpdateDealOverviewActionState,
  formData: FormData
): Promise<UpdateDealOverviewActionState> {
  let sourceUrl: string | null;
  let coverImageUrl: string | null;
  let ddStage: string;

  try {
    sourceUrl = getOptionalHttpUrl(formData, "source_url");
    coverImageUrl = getOptionalHttpUrl(formData, "cover_image_url");
    ddStage = getDdStage(formData);
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Invalid Deal overview."
    };
  }

  const supabase = createSupabaseClient();
  const {
    data: { user },
    error: userError
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { status: "error", message: "Authentication is required." };
  }

  const { data: updatedDeal, error } = await supabase
    .from("deals")
    .update({
      source_url: sourceUrl,
      cover_image_url: coverImageUrl,
      dd_stage: ddStage
    })
    .eq("id", dealId)
    .eq("owner_user_id", user.id)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();

  if (error) {
    return {
      status: "error",
      message: `Failed to update Deal overview: ${error.message}`
    };
  }

  if (!updatedDeal) {
    return { status: "error", message: "Active owned Deal was not found." };
  }

  revalidatePath("/deals");
  revalidatePath(`/deals/${dealId}`);

  return { status: "success", message: "Deal overview updated." };
}

export async function createDealJournalEntry(
  dealId: string,
  _previousState: CreateDealJournalEntryActionState,
  formData: FormData
): Promise<CreateDealJournalEntryActionState> {
  let entryType: (typeof MANUAL_DEAL_JOURNAL_ENTRY_TYPE_OPTIONS)[number];
  let bodyMarkdown: string;
  let occurredAt: string;

  try {
    entryType = getManualDealJournalEntryType(formData);
    bodyMarkdown = getRequiredString(formData, "body_markdown");
    occurredAt = getJournalOccurredAt(formData);
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Invalid timeline entry."
    };
  }

  const title = getOptionalString(formData, "title");
  const decisionReason = getOptionalString(formData, "decision_reason");
  const nextAction = getOptionalString(formData, "next_action");

  if (title && title.length > 160) {
    return { status: "error", message: "Title must be 160 characters or less." };
  }

  if (bodyMarkdown.length > 10000) {
    return { status: "error", message: "Entry must be 10,000 characters or less." };
  }

  if (decisionReason && decisionReason.length > 5000) {
    return {
      status: "error",
      message: "Decision reason must be 5,000 characters or less."
    };
  }

  if (nextAction && nextAction.length > 2000) {
    return {
      status: "error",
      message: "Next action must be 2,000 characters or less."
    };
  }

  const supabase = createSupabaseClient();
  const {
    data: { user },
    error: userError
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { status: "error", message: "Authentication is required." };
  }

  const { data: deal, error: dealError } = await supabase
    .from("deals")
    .select("id")
    .eq("id", dealId)
    .eq("owner_user_id", user.id)
    .is("deleted_at", null)
    .maybeSingle();

  if (dealError) {
    return {
      status: "error",
      message: `Failed to validate Deal ownership: ${dealError.message}`
    };
  }

  if (!deal) {
    return { status: "error", message: "Active owned Deal was not found." };
  }

  const payload: DealJournalEntryInsert = {
    deal_id: dealId,
    owner_user_id: user.id,
    entry_type: entryType,
    source_channel: "manual",
    title,
    body_markdown: bodyMarkdown,
    decision_reason: decisionReason,
    next_action: nextAction,
    occurred_at: occurredAt
  };

  const { error } = await supabase
    .from("deal_journal_entries")
    .insert(payload);

  if (error) {
    return {
      status: "error",
      message: `Failed to add timeline entry: ${error.message}`
    };
  }

  revalidatePath(`/deals/${dealId}`);

  return { status: "success", message: "Timeline entry added." };
}

export async function setDealCoverPhoto(
  dealId: string,
  sourceFileId: string
) {
  const supabase = createSupabaseClient();
  const {
    data: { user },
    error: userError
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error("Authentication is required.");
  }

  const { data: deal, error: dealError } = await supabase
    .from("deals")
    .select("id, owner_user_id, deleted_at")
    .eq("id", dealId)
    .maybeSingle();

  if (dealError) {
    throw new Error(`Failed to validate Deal ownership: ${dealError.message}`);
  }

  if (!deal || deal.owner_user_id !== user.id || deal.deleted_at) {
    throw new Error("Active owned Deal was not found.");
  }

  const { data: sourceFile, error: sourceFileError } = await supabase
    .from("source_files")
    .select("id, deal_id, document_type, file_type")
    .eq("id", sourceFileId)
    .eq("deal_id", dealId)
    .maybeSingle();

  if (sourceFileError) {
    throw new Error(`Failed to validate photo: ${sourceFileError.message}`);
  }

  if (
    !sourceFile ||
    sourceFile.document_type !== "photos" ||
    !sourceFile.file_type?.startsWith("image/")
  ) {
    throw new Error("Select an image uploaded with document type Photos.");
  }

  const { data: updatedDeal, error: updateError } = await supabase
    .from("deals")
    .update({ cover_source_file_id: sourceFile.id })
    .eq("id", dealId)
    .eq("owner_user_id", user.id)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();

  if (updateError) {
    throw new Error(`Failed to set the cover photo: ${updateError.message}`);
  }

  if (!updatedDeal) {
    throw new Error("Owned Deal was not found.");
  }

  revalidatePath("/deals");
  revalidatePath(`/deals/${dealId}`);
}

export async function clearDealCoverPhoto(dealId: string) {
  const supabase = createSupabaseClient();
  const {
    data: { user },
    error: userError
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error("Authentication is required.");
  }

  const { data: updatedDeal, error } = await supabase
    .from("deals")
    .update({ cover_source_file_id: null })
    .eq("id", dealId)
    .eq("owner_user_id", user.id)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to clear the cover photo: ${error.message}`);
  }

  if (!updatedDeal) {
    throw new Error("Owned Deal was not found.");
  }

  revalidatePath("/deals");
  revalidatePath(`/deals/${dealId}`);
}

export async function softDeleteDeal(dealId: string) {
  const supabase = createSupabaseClient();
  const { error } = await supabase
    .from("deals")
    .update({
      deleted_at: new Date().toISOString(),
      deleted_reason: null
    })
    .eq("id", dealId);

  if (error) {
    throw new Error(`Failed to delete deal: ${error.message}`);
  }

  revalidatePath("/deals");
  revalidatePath(`/deals/${dealId}`);
  redirect("/deals");
}

export async function restoreDeal(dealId: string) {
  const supabase = createSupabaseClient();
  const { error } = await supabase
    .from("deals")
    .update({
      deleted_at: null,
      deleted_reason: null,
      restored_at: new Date().toISOString()
    })
    .eq("id", dealId);

  if (error) {
    throw new Error(`Failed to restore deal: ${error.message}`);
  }

  revalidatePath("/deals");
  revalidatePath(`/deals/${dealId}`);
}

export async function registerUploadedDealSourceFile(
  dealId: string,
  _previousState: UploadDealSourceFileActionState,
  formData: FormData
): Promise<UploadDealSourceFileActionState> {
  const supabase = createSupabaseClient();
  const {
    data: { user },
    error: userError
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return {
      status: "error",
      message: "Authentication is required."
    };
  }

  const { data: deal, error: dealError } = await supabase
    .from("deals")
    .select("id, owner_user_id")
    .eq("id", dealId)
    .maybeSingle();

  if (dealError) {
    return {
      status: "error",
      message: `Failed to validate deal: ${dealError.message}`
    };
  }

  if (!deal) {
    return {
      status: "error",
      message: "Deal was not found."
    };
  }

  let documentType: string;
  let originalFileName: string;
  let storagePath: string;
  let fileSize: number;

  try {
    documentType = getDocumentType(formData);
    originalFileName = getRequiredString(formData, "original_file_name").normalize(
      "NFC"
    );
    storagePath = getRequiredString(formData, "storage_path");
    fileSize = Number(getRequiredString(formData, "file_size"));

    if (!Number.isSafeInteger(fileSize) || fileSize <= 0) {
      throw new Error("File size is invalid.");
    }

    if (fileSize > SOURCE_FILE_MAX_UPLOAD_BYTES) {
      throw new Error("File must be 49 MB or smaller.");
    }

    if (!isDealSourceFileStoragePath(dealId, storagePath)) {
      throw new Error("Storage path does not belong to this Deal.");
    }
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Invalid upload form."
    };
  }

  if (deal.owner_user_id !== user.id) {
    return {
      status: "error",
      message: "You do not own this Deal."
    };
  }

  const notes = getOptionalString(formData, "notes");
  const fileType = getOptionalString(formData, "file_type");

  const payload: SourceFileInsert = {
    deal_id: dealId,
    property_id: null,
    file_name: originalFileName,
    file_type: fileType,
    document_type: documentType,
    storage_path: storagePath,
    processing_status: "uploaded",
    review_status: "unchecked",
    extracted_text: null,
    extracted_json: null,
    page_count: null,
    estimated_cost: null,
    processed_at: null,
    notes
  };

  const { data: insertedSourceFile, error: insertError } = await supabase
    .from("source_files")
    .insert(payload)
    .select("id, file_name, storage_path")
    .single();

  if (insertError) {
    await supabase.storage.from(SOURCE_FILES_BUCKET).remove([storagePath]);

    console.error("Source file metadata insert failed", {
      bucket: SOURCE_FILES_BUCKET,
      originalFileName,
      storagePath,
      error: insertError.message
    });

    return {
      status: "error",
      message: `File uploaded, but metadata insert failed: ${insertError.message}`
    };
  }

  if (insertedSourceFile?.storage_path !== storagePath) {
    console.warn("Source file metadata storage path mismatch", {
      sourceFileId: insertedSourceFile?.id,
      expectedStoragePath: storagePath,
      insertedStoragePath: insertedSourceFile?.storage_path
    });
  }

  revalidatePath(`/deals/${dealId}`);
  revalidatePath(`/deals/${dealId}/sources`);

  return {
    status: "success",
    message: "Source file uploaded."
  };
}

export async function processDealSourceFile(dealId: string, sourceFileId: string) {
  const supabase = createSupabaseClient();
  const { data: sourceFile, error: sourceFileError } = await supabase
    .from("source_files")
    .select("*")
    .eq("id", sourceFileId)
    .eq("deal_id", dealId)
    .maybeSingle();

  if (sourceFileError) {
    throw new Error(`Failed to load source file: ${sourceFileError.message}`);
  }

  if (!sourceFile) {
    throw new Error("Source file was not found.");
  }

  const parserKind = getSourceFileParserKind(sourceFile);

  if (!parserKind) {
    throw new Error(getSourceFileUnsupportedReason(sourceFile));
  }

  const objectKey = normalizeSourceFileStoragePath(sourceFile.storage_path);
  const { data: fileBlob, error: downloadError } = await supabase.storage
    .from(SOURCE_FILES_BUCKET)
    .download(objectKey);

  if (downloadError || !fileBlob) {
    await markSourceFileParsingFailed(
      sourceFile.id,
      `Storage download failed: ${downloadError?.message ?? "No file returned."}`
    );
    throw new Error(
      `Failed to download source file: ${downloadError?.message ?? "No file returned."}`
    );
  }

  try {
    const bytes = new Uint8Array(await fileBlob.arrayBuffer());
    let parsed;

    if (parserKind === "image_ocr") {
      parsed = await extractSourceFileWithOpenAiOcr(sourceFile, bytes);
    } else {
      try {
        parsed = parseSourceFileBytes(sourceFile, bytes);
      } catch (error) {
        if (!(error instanceof SourceFileOcrRequiredError)) {
          throw error;
        }

        parsed = await extractSourceFileWithOpenAiOcr(sourceFile, bytes);
      }
    }
    const { error: updateError } = await supabase
      .from("source_files")
      .update({
        extracted_text: parsed.extractedText,
        extracted_json: parsed.extractedJson,
        page_count: parsed.pageCount ?? sourceFile.page_count ?? null,
        estimated_cost: parsed.usedOcr ? null : 0,
        processing_status: "parsed",
        processed_at: new Date().toISOString()
      })
      .eq("id", sourceFile.id);

    if (updateError) {
      throw new Error(`Failed to save parser output: ${updateError.message}`);
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Parser failed with an unknown error.";
    await markSourceFileParsingFailed(sourceFile.id, message);
    throw error;
  }

  revalidatePath(`/deals/${dealId}`);
  revalidatePath(`/deals/${dealId}/sources`);
  revalidatePath(`/deals/${dealId}/source-files`);
  revalidatePath(`/deals/${dealId}/sources/${sourceFileId}`);
}

async function markSourceFileParsingFailed(sourceFileId: string, message: string) {
  const supabase = createSupabaseClient();
  const timestamp = new Date().toISOString();
  const { data: sourceFile } = await supabase
    .from("source_files")
    .select("notes")
    .eq("id", sourceFileId)
    .maybeSingle();
  const notes = [sourceFile?.notes, `[parser ${timestamp}] ${message}`]
    .filter(Boolean)
    .join("\n");

  await supabase
    .from("source_files")
    .update({
      processing_status: "failed",
      processed_at: timestamp,
      estimated_cost: null,
      notes
    })
    .eq("id", sourceFileId);
}

export async function extractDealDraftFromSourceFile(
  dealId: string,
  sourceFileId: string
) {
  const supabase = createSupabaseClient();
  const { data: sourceFile, error: sourceFileError } = await supabase
    .from("source_files")
    .select("*")
    .eq("id", sourceFileId)
    .eq("deal_id", dealId)
    .maybeSingle();

  if (sourceFileError) {
    throw new Error(`Failed to load source file: ${sourceFileError.message}`);
  }

  if (!sourceFile) {
    throw new Error("Source file was not found.");
  }

  if (!["parsed", "extracted"].includes(sourceFile.processing_status)) {
    throw new Error("Process this file first before generating an AI draft.");
  }

  if (!sourceFile.extracted_text && !sourceFile.extracted_json) {
    throw new Error("Parser output is required before generating an AI draft.");
  }

  const extractedJson = await generateDealAiDraft(sourceFile);
  const { error: updateError } = await supabase
    .from("source_files")
    .update({
      extracted_json: extractedJson,
      processing_status: "extracted",
      processed_at: new Date().toISOString()
    })
    .eq("id", sourceFile.id);

  if (updateError) {
    throw new Error(`Failed to save AI draft: ${updateError.message}`);
  }

  revalidatePath(`/deals/${dealId}`);
  revalidatePath(`/deals/${dealId}/sources`);
  revalidatePath(`/deals/${dealId}/sources/${sourceFileId}`);
}

export async function applyDealDraftFromSourceFile(
  dealId: string,
  sourceFileId: string,
  _previousState: ApplyDealDraftActionState,
  formData: FormData
): Promise<ApplyDealDraftActionState> {
  try {
    const dealPatch: Record<string, string | number | null> = {};
    const selectedDealFields = formData
      .getAll("deal_field")
      .filter((value): value is string => typeof value === "string");

    for (const field of selectedDealFields) {
      if (APPLY_DEAL_TEXT_FIELDS.has(field)) {
        dealPatch[field] = getOptionalString(formData, `deal_${field}`);
      } else if (APPLY_DEAL_NUMBER_FIELDS.has(field)) {
        dealPatch[field] = getOptionalNonNegativeNumber(
          formData,
          `deal_${field}`,
          field,
          ["built_year", "building_age", "total_units", "walk_minutes"].includes(
            field
          )
        );
      }
    }

    const selectedUnitIndexes = formData
      .getAll("unit_selected")
      .map((value) => Number(value))
      .filter((value) => Number.isInteger(value) && value >= 0);
    const units = selectedUnitIndexes.map((index) => {
      const prefix = `unit_${index}_`;
      const unitName = getOptionalString(formData, `${prefix}unit_name`);

      if (!unitName) {
        throw new Error(`Rent Rollの行${index + 1}は部屋名が必要です。`);
      }

      const unit: Record<string, string | number | null> = {
        unit_name: unitName,
        layout: getOptionalString(formData, `${prefix}layout`),
        occupancy_status: getOptionalString(
          formData,
          `${prefix}occupancy_status`
        ),
        tenant_name_masked: getOptionalString(
          formData,
          `${prefix}tenant_name_masked`
        ),
        notes: getOptionalString(formData, `${prefix}notes`)
      };

      APPLY_UNIT_NUMBER_FIELDS.forEach((field) => {
        unit[field] = getOptionalNonNegativeNumber(
          formData,
          `${prefix}${field}`,
          `Rent Roll ${index + 1} / ${field}`
        );
      });

      return unit;
    });

    let simulation: Record<string, string | number | null> | null = null;

    if (formData.get("apply_simulation") === "true") {
      simulation = {
        notes: getOptionalString(formData, "simulation_notes")
      };
      APPLY_SIMULATION_NUMBER_FIELDS.forEach((field) => {
        simulation![field] = getOptionalNonNegativeNumber(
          formData,
          `simulation_${field}`,
          `Simulation / ${field}`
        );
      });
    }

    if (
      Object.keys(dealPatch).length === 0 &&
      units.length === 0 &&
      simulation === null
    ) {
      throw new Error("反映する項目を1つ以上選択してください。");
    }

    const supabase = createSupabaseClient();
    const {
      data: { user },
      error: userError
    } = await supabase.auth.getUser();

    if (userError || !user) {
      throw new Error("ログインセッションを確認できません。再ログインしてください。");
    }

    const { error } = await supabase.rpc("apply_deal_source_draft", {
      p_deal_id: dealId,
      p_source_file_id: sourceFileId,
      p_deal_patch: dealPatch as Json,
      p_units: units as Json,
      p_simulation: simulation as Json
    });

    if (error) {
      throw new Error(`Applyに失敗しました: ${error.message}`);
    }

    revalidatePath("/deals");
    revalidatePath(`/deals/${dealId}`);
    revalidatePath(`/deals/${dealId}/sources`);
    revalidatePath(`/deals/${dealId}/sources/${sourceFileId}`);
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Applyに失敗しました。"
    };
  }

  redirect(`/deals/${dealId}/sources/${sourceFileId}?applied=1`);
}

function getOptionalNonNegativeNumber(
  formData: FormData,
  key: string,
  label: string,
  integer = false
) {
  const value = formData.get(key);

  if (typeof value !== "string" || value.trim() === "") {
    return null;
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed) || parsed < 0 || (integer && !Number.isInteger(parsed))) {
    throw new Error(`${label}は0以上の${integer ? "整数" : "数値"}で入力してください。`);
  }

  return parsed;
}
