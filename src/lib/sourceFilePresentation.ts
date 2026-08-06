import { SOURCE_FILE_DOCUMENT_TYPE_LABELS } from "@/lib/dealConstants";
import type { SourceFileDocumentType } from "@/lib/dealConstants";

export const SOURCE_FILES_BUCKET = "source-files";
export const SOURCE_FILE_SIGNED_URL_EXPIRES_IN_SECONDS = 300;

export function formatSourceFileDocumentType(value: string | null | undefined) {
  if (!value) {
    return "-";
  }

  return (
    SOURCE_FILE_DOCUMENT_TYPE_LABELS[value as SourceFileDocumentType] ?? value
  );
}

export function supportsSourceFilePreview(fileType: string | null | undefined) {
  if (!fileType) {
    return false;
  }

  return fileType === "application/pdf" || fileType.startsWith("image/");
}

export function normalizeSourceFileStoragePath(storagePath: string) {
  const trimmed = storagePath.trim();

  try {
    const url = new URL(trimmed);
    const marker = `/object/${SOURCE_FILES_BUCKET}/`;
    const signedMarker = `/object/sign/${SOURCE_FILES_BUCKET}/`;
    const objectIndex = url.pathname.indexOf(marker);
    const signedIndex = url.pathname.indexOf(signedMarker);

    if (objectIndex >= 0) {
      return decodeURIComponent(url.pathname.slice(objectIndex + marker.length));
    }

    if (signedIndex >= 0) {
      return decodeURIComponent(
        url.pathname.slice(signedIndex + signedMarker.length)
      );
    }
  } catch {
    // Plain object keys are expected for new rows.
  }

  return trimmed
    .replace(/^\/+/, "")
    .replace(new RegExp(`^${SOURCE_FILES_BUCKET}/`), "");
}
