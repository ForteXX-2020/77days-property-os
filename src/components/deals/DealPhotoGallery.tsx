"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  clearDealCoverPhoto,
  setDealCoverPhoto
} from "@/app/deals/actions";

export type DealPhotoItem = {
  id: string;
  fileName: string;
  signedUrl?: string;
  isCover: boolean;
};

export function DealPhotoGallery({
  dealId,
  photos,
  readOnly = false
}: {
  dealId: string;
  photos: DealPhotoItem[];
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");

  async function updateCover(sourceFileId: string | null) {
    setPendingAction(sourceFileId ?? "clear");
    setErrorMessage("");

    try {
      if (sourceFileId) {
        await setDealCoverPhoto(dealId, sourceFileId);
      } else {
        await clearDealCoverPhoto(dealId);
      }

      router.refresh();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Cover photo update failed."
      );
    } finally {
      setPendingAction(null);
    }
  }

  return (
    <div className="mt-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink/60">
          {readOnly
            ? "Restore this Deal to upload photos or change the representative image."
            : "Upload an image as document type Photos, then select the representative image used on Deal cards."}
        </p>
        {!readOnly ? (
          <Link
            href={`/deals/${dealId}/sources`}
            className="shrink-0 rounded-lg border-2 border-black bg-yellow-400 px-4 py-2 text-sm font-semibold text-black shadow-sm transition hover:bg-yellow-300"
          >
            Upload photo
          </Link>
        ) : null}
      </div>

      {errorMessage ? (
        <p className="mt-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {errorMessage}
        </p>
      ) : null}

      {photos.length === 0 ? (
        <div className="mt-4 rounded border border-dashed border-ink/20 bg-paper/40 p-8 text-center text-sm text-ink/50">
          No uploaded property photos yet.
        </div>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {photos.map((photo) => (
            <article
              key={photo.id}
              className={`overflow-hidden rounded-lg border bg-white ${
                photo.isCover ? "border-yellow-400 ring-2 ring-yellow-200" : "border-ink/10"
              }`}
            >
              <div
                role="img"
                aria-label={photo.fileName}
                className="aspect-video bg-gradient-to-br from-stone-200 to-yellow-100 bg-cover bg-center"
                style={
                  photo.signedUrl
                    ? { backgroundImage: `url(${JSON.stringify(photo.signedUrl)})` }
                    : undefined
                }
              >
                {!photo.signedUrl ? (
                  <div className="flex h-full items-center justify-center text-sm text-ink/40">
                    Preview unavailable
                  </div>
                ) : null}
              </div>

              <div className="space-y-3 p-3">
                <p className="truncate text-sm font-medium text-ink" title={photo.fileName}>
                  {photo.fileName}
                </p>
                {readOnly ? (
                  photo.isCover ? (
                    <p className="rounded bg-yellow-50 px-3 py-2 text-center text-sm font-semibold text-ink">
                      Current cover
                    </p>
                  ) : null
                ) : photo.isCover ? (
                  <button
                    type="button"
                    disabled={pendingAction !== null}
                    onClick={() => updateCover(null)}
                    className="w-full rounded border border-ink/20 px-3 py-2 text-sm font-semibold text-ink transition hover:bg-stone-50 disabled:opacity-50"
                  >
                    {pendingAction === "clear" ? "Clearing..." : "Clear cover"}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={pendingAction !== null}
                    onClick={() => updateCover(photo.id)}
                    className="w-full rounded bg-black px-3 py-2 text-sm font-semibold text-white transition hover:bg-black/80 disabled:opacity-50"
                  >
                    {pendingAction === photo.id ? "Setting..." : "Set as cover"}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
