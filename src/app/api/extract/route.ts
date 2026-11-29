import { NextRequest, NextResponse } from "next/server";

/**
 * POST /api/extract
 *
 * Sprint 3: Server-side file validation (type, size, empty-file check).
 * Sprint 4: Will add base64 conversion + vision model call + Zod validation.
 *
 * Security:
 *  - API key is loaded from server-side env only (never sent to the browser).
 *  - Uploaded files are processed in memory and never stored on disk.
 *  - File size enforced on both client and server.
 */

const ACCEPTED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

function mbStr(bytes: number) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function POST(req: NextRequest) {
  // ── 1. Parse multipart form data ──────────────────────────────────────────
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body. Expected multipart/form-data." },
      { status: 400 }
    );
  }

  const rawFile = formData.get("file");

  if (!rawFile || !(rawFile instanceof File)) {
    return NextResponse.json(
      { error: "No file provided. Include a 'file' field in the form data." },
      { status: 400 }
    );
  }

  // ── 2. Server-side validation ─────────────────────────────────────────────

  if (rawFile.size === 0) {
    return NextResponse.json(
      { error: "The file is empty or corrupted. Please re-export or rescan." },
      { status: 400 }
    );
  }

  if (!ACCEPTED_MIME_TYPES.has(rawFile.type)) {
    return NextResponse.json(
      {
        error: `Unsupported file type "${rawFile.type}". Accepted formats: PDF, JPG, PNG.`,
      },
      { status: 415 }
    );
  }

  if (rawFile.size > MAX_SIZE_BYTES) {
    return NextResponse.json(
      {
        error: `File is too large (${mbStr(rawFile.size)}). Maximum allowed size is 10 MB.`,
      },
      { status: 413 }
    );
  }

  // ── 3. File validation passed — AI extraction not yet implemented ─────────
  // TODO (Sprint 4):
  //   const bytes = await rawFile.arrayBuffer();
  //   const base64 = Buffer.from(bytes).toString("base64");
  //   const result = await callVisionModel(base64, rawFile.type);
  //   const validated = InvoiceSchema.parse(result);
  //   return NextResponse.json(validated);

  return NextResponse.json(
    {
      error:
        "AI extraction coming in Sprint 4. File validation passed successfully.",
      _debug: {
        fileName: rawFile.name,
        fileType: rawFile.type,
        fileSize: rawFile.size,
        validationPassed: true,
      },
    },
    { status: 501 }
  );
}
