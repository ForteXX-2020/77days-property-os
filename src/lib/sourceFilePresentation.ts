import { SOURCE_FILE_DOCUMENT_TYPE_LABELS } from "@/lib/dealConstants";
import type { SourceFileDocumentType } from "@/lib/dealConstants";

export const SOURCE_FILES_BUCKET = "source-files";
export const SOURCE_FILE_SIGNED_URL_EXPIRES_IN_SECONDS = 300;
export const SOURCE_FILE_MAX_UPLOAD_BYTES = 49 * 1024 * 1024;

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

export function sanitizeSourceFileName(fileName: string) {
  const normalized = fileName.normalize("NFC").trim();
  const fallback = "source-file";
  const lastDotIndex = normalized.lastIndexOf(".");
  const baseName =
    lastDotIndex > 0
      ? normalized.slice(0, lastDotIndex)
      : normalized || fallback;
  const extension = lastDotIndex > 0 ? normalized.slice(lastDotIndex) : "";
  const safeBaseName =
    baseName
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || fallback;
  const safeExtension = extension
    .replace(/[^a-zA-Z0-9.]/g, "")
    .slice(0, 16);

  return `${safeBaseName}${safeExtension}`;
}

export function createDealSourceFileStoragePath(
  dealId: string,
  fileName: string,
  nonce: string
) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const safeNonce = nonce.replace(/[^a-zA-Z0-9-]/g, "").slice(0, 48);

  return `deals/${dealId}/${timestamp}-${safeNonce}-${sanitizeSourceFileName(fileName)}`;
}

export function isDealSourceFileStoragePath(
  dealId: string,
  storagePath: string
) {
  const normalized = normalizeSourceFileStoragePath(storagePath);
  const prefix = `deals/${dealId}/`;
  const fileName = normalized.slice(prefix.length);

  return (
    normalized.startsWith(prefix) &&
    fileName.length > 0 &&
    !fileName.includes("/") &&
    fileName !== "." &&
    fileName !== ".."
  );
}
