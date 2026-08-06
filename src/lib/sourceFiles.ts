import { createSupabaseClient } from "@/lib/supabaseClient";
import type { SourceFileRow } from "@/types/supabase";
import {
  normalizeSourceFileStoragePath,
  SOURCE_FILES_BUCKET,
  SOURCE_FILE_SIGNED_URL_EXPIRES_IN_SECONDS
} from "@/lib/sourceFilePresentation";

export {
  formatSourceFileDocumentType,
  normalizeSourceFileStoragePath,
  SOURCE_FILES_BUCKET,
  SOURCE_FILE_SIGNED_URL_EXPIRES_IN_SECONDS,
  supportsSourceFilePreview
} from "@/lib/sourceFilePresentation";

export async function getDealSourceFile(
  dealId: string,
  sourceFileId: string
): Promise<SourceFileRow | null> {
  const supabase = createSupabaseClient();
  const { data, error } = await supabase
    .from("source_files")
    .select("*")
    .eq("id", sourceFileId)
    .eq("deal_id", dealId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load source file: ${error.message}`);
  }

  return data;
}

export async function createSourceFileSignedUrl(sourceFile: SourceFileRow) {
  const supabase = createSupabaseClient();
  const objectKey = normalizeSourceFileStoragePath(sourceFile.storage_path);
  const { data, error } = await supabase.storage
    .from(SOURCE_FILES_BUCKET)
    .createSignedUrl(
      objectKey,
      SOURCE_FILE_SIGNED_URL_EXPIRES_IN_SECONDS
    );

  if (error) {
    console.error("Source file signed URL creation failed", {
      sourceFileId: sourceFile.id,
      bucket: SOURCE_FILES_BUCKET,
      storedStoragePath: sourceFile.storage_path,
      createSignedUrlPath: objectKey,
      error: error.message
    });

    throw new Error(`Failed to create signed URL: ${error.message}`);
  }

  return data.signedUrl;
}
