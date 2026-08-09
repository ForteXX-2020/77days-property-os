"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  registerUploadedDealSourceFile,
  type UploadDealSourceFileActionState
} from "@/app/deals/actions";
import {
  SOURCE_FILE_DOCUMENT_TYPE_LABELS,
  SOURCE_FILE_DOCUMENT_TYPE_OPTIONS
} from "@/lib/dealConstants";
import {
  createDealSourceFileStoragePath,
  SOURCE_FILES_BUCKET,
  SOURCE_FILE_MAX_UPLOAD_BYTES
} from "@/lib/sourceFilePresentation";
import { createSupabaseBrowserClient } from "@/lib/supabaseBrowser";

const initialActionState: UploadDealSourceFileActionState = {
  status: "idle",
  message: ""
};

export function SourceFileUploadForm({ dealId }: { dealId: string }) {
  const router = useRouter();
  const [actionState, setActionState] = useState(initialActionState);
  const [pending, setPending] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [originalFileName, setOriginalFileName] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!file) {
      setActionState({ status: "error", message: "File is required." });
      return;
    }

    if (file.size <= 0) {
      setActionState({ status: "error", message: "File is empty." });
      return;
    }

    if (file.size > SOURCE_FILE_MAX_UPLOAD_BYTES) {
      setActionState({
        status: "error",
        message: "File must be 49 MB or smaller."
      });
      return;
    }

    setPending(true);
    setActionState(initialActionState);
    const formData = new FormData(event.currentTarget);
    const storagePath = createDealSourceFileStoragePath(
      dealId,
      originalFileName || file.name,
      crypto.randomUUID()
    );
    const supabase = createSupabaseBrowserClient();
    let uploaded = false;

    try {
      const { error: uploadError } = await supabase.storage
        .from(SOURCE_FILES_BUCKET)
        .upload(storagePath, file, {
          cacheControl: "3600",
          contentType: file.type || undefined,
          upsert: false
        });

      if (uploadError) {
        throw new Error(`Failed to upload file: ${uploadError.message}`);
      }

      uploaded = true;
      formData.set("original_file_name", originalFileName || file.name);
      formData.set("file_type", file.type);
      formData.set("file_size", String(file.size));
      formData.set("storage_path", storagePath);
      formData.delete("file");

      const result = await registerUploadedDealSourceFile(
        dealId,
        initialActionState,
        formData
      );

      if (result.status === "error") {
        throw new Error(result.message);
      }

      uploaded = false;
      router.push(`/deals/${dealId}`);
      router.refresh();
    } catch (error) {
      if (uploaded) {
        await supabase.storage.from(SOURCE_FILES_BUCKET).remove([storagePath]);
      }

      setActionState({
        status: "error",
        message: error instanceof Error ? error.message : "Upload failed."
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-5">
      <label className="block">
        <span className="text-sm font-medium text-ink/70">File</span>
        <input
          name="file"
          type="file"
          required
          onChange={(event) => {
            const selectedFile = event.target.files?.[0] ?? null;
            setFile(selectedFile);
            setOriginalFileName(
              selectedFile ? selectedFile.name.normalize("NFC") : ""
            );
          }}
          className="mt-1 w-full rounded border border-ink/15 bg-white px-3 py-2 text-sm text-ink file:mr-4 file:rounded file:border-0 file:bg-yellow-400 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-black"
        />
      </label>
      <input
        type="hidden"
        name="original_file_name"
        value={originalFileName}
      />

      <label className="block">
        <span className="text-sm font-medium text-ink/70">Document type</span>
        <select
          name="document_type"
          required
          defaultValue=""
          className="mt-1 w-full rounded border border-ink/15 bg-white px-3 py-2 text-sm text-ink"
        >
          <option value="" disabled>
            Select document type
          </option>
          {SOURCE_FILE_DOCUMENT_TYPE_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {SOURCE_FILE_DOCUMENT_TYPE_LABELS[option]} ({option})
            </option>
          ))}
        </select>
      </label>

      <label className="block">
        <span className="text-sm font-medium text-ink/70">Notes</span>
        <textarea
          name="notes"
          rows={5}
          className="mt-1 w-full rounded border border-ink/15 px-3 py-2 text-sm text-ink"
        />
      </label>

      {actionState.status === "error" ? (
        <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {actionState.message}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg border-2 border-black bg-yellow-400 px-4 py-3 text-sm font-semibold text-black shadow-sm transition hover:bg-yellow-300 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? "Uploading..." : "Upload source file"}
      </button>
    </form>
  );
}
