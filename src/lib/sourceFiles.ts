import { createSupabaseClient } from "@/lib/supabaseClient";
import type { DealRow, SourceFileRow } from "@/types/supabase";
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

export async function createSourceFileSignedUrlMap(
  sourceFiles: SourceFileRow[]
): Promise<Record<string, string>> {
  if (sourceFiles.length === 0) {
    return {};
  }

  const supabase = createSupabaseClient();
  const objectKeys = sourceFiles.map((sourceFile) =>
    normalizeSourceFileStoragePath(sourceFile.storage_path)
  );
  const { data, error } = await supabase.storage
    .from(SOURCE_FILES_BUCKET)
    .createSignedUrls(objectKeys, SOURCE_FILE_SIGNED_URL_EXPIRES_IN_SECONDS);

  if (error) {
    console.error("Source file signed URL batch creation failed", {
      sourceFileIds: sourceFiles.map((sourceFile) => sourceFile.id),
      error: error.message
    });
    return {};
  }

  return sourceFiles.reduce<Record<string, string>>(
    (signedUrls, sourceFile, index) => {
      const signedUrl = data?.[index]?.signedUrl;

      if (signedUrl) {
        signedUrls[sourceFile.id] = signedUrl;
      }

      return signedUrls;
    },
    {}
  );
}

export async function createDealCoverSignedUrlMap(
  deals: DealRow[]
): Promise<Record<string, string>> {
  const coverSourceFileIds = Array.from(
    new Set(
      deals
        .map((deal) => deal.cover_source_file_id)
        .filter((value): value is string => Boolean(value))
    )
  );

  if (coverSourceFileIds.length === 0) {
    return {};
  }

  const supabase = createSupabaseClient();
  const { data, error } = await supabase
    .from("source_files")
    .select("*")
    .in("id", coverSourceFileIds);

  if (error) {
    console.error("Deal cover source files could not be loaded", {
      coverSourceFileIds,
      error: error.message
    });
    return {};
  }

  const sourceFiles = data ?? [];
  const signedUrls = await createSourceFileSignedUrlMap(sourceFiles);
  const sourceFilesById = new Map(
    sourceFiles.map((sourceFile) => [sourceFile.id, sourceFile])
  );

  return deals.reduce<Record<string, string>>((coverUrls, deal) => {
    if (!deal.cover_source_file_id) {
      return coverUrls;
    }

    const sourceFile = sourceFilesById.get(deal.cover_source_file_id);

    if (sourceFile?.deal_id === deal.id) {
      const signedUrl = signedUrls[sourceFile.id];

      if (signedUrl) {
        coverUrls[deal.id] = signedUrl;
      }
    }

    return coverUrls;
  }, {});
}
