import type { Json, SourceFileRow } from "@/types/supabase";
import type { ParsedSourceFileResult } from "@/lib/sourceFileParser";

const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";
const MAX_OCR_FILE_BYTES = 49_000_000;

type OcrDocument = {
  text: string;
  pages: Array<{
    page_number: number;
    text: string;
  }>;
  warnings: string[];
};

type OpenAiResponse = {
  status?: string;
  incomplete_details?: { reason?: string };
  output?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      text?: string;
      refusal?: string;
    }>;
  }>;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    total_tokens?: number;
  };
};

export async function extractSourceFileWithOpenAiOcr(
  sourceFile: SourceFileRow,
  bytes: Uint8Array
): Promise<ParsedSourceFileResult> {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured on the server for OCR.");
  }

  if (bytes.byteLength > MAX_OCR_FILE_BYTES) {
    throw new Error("OCR files must be smaller than 49 MB.");
  }

  const mimeType = normalizeOcrMimeType(sourceFile);
  const model =
    process.env.OPENAI_OCR_MODEL ||
    process.env.OPENAI_MODEL ||
    "gpt-4o-mini";
  const fileData = `data:${mimeType};base64,${Buffer.from(bytes).toString("base64")}`;
  const content = [
    {
      type: "input_text",
      text: [
        "Transcribe this Japanese real-estate document faithfully.",
        "Preserve page order, headings, tables as readable plain text, numbers, units, and punctuation.",
        "Do not infer missing text. Add a warning for illegible or uncertain regions.",
        "Return all visible document text, not a summary."
      ].join("\n")
    },
    mimeType === "application/pdf"
      ? {
          type: "input_file",
          filename: sourceFile.file_name,
          file_data: fileData,
          detail: "high"
        }
      : {
          type: "input_image",
          image_url: fileData,
          detail: "high"
        }
  ];
  const response = await fetch(OPENAI_RESPONSES_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      store: false,
      input: [{ role: "user", content }],
      text: {
        format: {
          type: "json_schema",
          name: "ocr_document",
          strict: true,
          schema: {
            type: "object",
            properties: {
              text: { type: "string" },
              pages: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    page_number: { type: "integer" },
                    text: { type: "string" }
                  },
                  required: ["page_number", "text"],
                  additionalProperties: false
                }
              },
              warnings: {
                type: "array",
                items: { type: "string" }
              }
            },
            required: ["text", "pages", "warnings"],
            additionalProperties: false
          }
        }
      }
    })
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`OpenAI OCR failed: ${response.status} ${errorText}`);
  }

  const payload = (await response.json()) as OpenAiResponse;
  const refusal = payload.output
    ?.flatMap((item) => item.content ?? [])
    .find((item) => item.type === "refusal")?.refusal;

  if (refusal) {
    throw new Error(`OpenAI OCR refused the document: ${refusal}`);
  }

  if (payload.status && payload.status !== "completed") {
    throw new Error(
      `OpenAI OCR did not complete: ${payload.incomplete_details?.reason ?? payload.status}`
    );
  }

  const outputText = payload.output
    ?.flatMap((item) => item.content ?? [])
    .filter((item) => item.type === "output_text" && item.text)
    .map((item) => item.text)
    .join("");

  if (!outputText) {
    throw new Error("OpenAI OCR returned no text output.");
  }

  let document: OcrDocument;

  try {
    document = JSON.parse(outputText) as OcrDocument;
  } catch {
    throw new Error("OpenAI OCR returned invalid structured output.");
  }

  if (!document.text.trim()) {
    throw new Error("OCR completed, but no readable document text was found.");
  }

  const extractedAt = new Date().toISOString();

  return {
    extractedText: document.text.trim(),
    pageCount: document.pages.length || null,
    usedOcr: true,
    extractedJson: {
      parser: {
        type: "openai_ocr",
        version: "0.1",
        generated_at: extractedAt,
        ocr: true,
        model,
        mime_type: mimeType,
        usage: (payload.usage ?? {}) as Json
      },
      text: document.text.trim(),
      pages: document.pages as Json,
      warnings: document.warnings,
      page_count: document.pages.length || null,
      file_name: sourceFile.file_name
    }
  };
}

function normalizeOcrMimeType(sourceFile: SourceFileRow) {
  const fileType = sourceFile.file_type?.toLowerCase();
  const fileName = sourceFile.file_name.toLowerCase();

  if (fileType === "application/pdf" || fileName.endsWith(".pdf")) {
    return "application/pdf";
  }

  if (fileType === "image/jpg") {
    return "image/jpeg";
  }

  if (
    fileType &&
    ["image/png", "image/jpeg", "image/webp", "image/gif"].includes(fileType)
  ) {
    return fileType;
  }

  const extensionMimeTypes: Record<string, string> = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif"
  };
  const extension = Object.keys(extensionMimeTypes).find((value) =>
    fileName.endsWith(value)
  );

  if (extension) {
    return extensionMimeTypes[extension];
  }

  throw new Error("This image type is not supported by OCR.");
}
