import { NextRequest, NextResponse } from "next/server";
import { extractInvoice } from "@/lib/ai";
import type { ExtractedInvoice, ExtractedLineItem } from "@/lib/types";

/**
 * POST /api/extract
 *
 * Receives a multipart/form-data upload containing a "file" field.
 * Validates the file server-side, converts to base64, calls the
 * Gemini Vision model, and returns a fully typed ExtractedInvoice.
 *
 * Security:
 *  - GEMINI_API_KEY is read from server-side env only. Never sent to client.
 *  - Uploaded bytes are processed in memory and never persisted to disk.
 *  - MIME type and file size are enforced on both client and server.
 *  - No invoice content is logged.
 *
 * Response:
 *  200 { invoice: ExtractedInvoice }
 *  400 / 413 / 415 / 500 / 503  { error: string }
 */

// ── Constants ─────────────────────────────────────────────────────────────────

const ACCEPTED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

// Simple in-memory rate limit: max 10 requests per minute per IP
// (adequate for a free-tier prototype; replace with Redis in production)
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + 60_000 });
    return true; // allowed
  }

  if (entry.count >= 10) return false; // blocked

  entry.count += 1;
  return true;
}

function mbStr(bytes: number) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ── Route handler ─────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  // ── Rate limiting ──────────────────────────────────────────────────────────
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";

  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a minute before trying again." },
      { status: 429 }
    );
  }

  // ── 1. Parse multipart form data ───────────────────────────────────────────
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

  // ── 2. Server-side file validation ─────────────────────────────────────────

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

  // ── 3. Convert file to base64 ──────────────────────────────────────────────
  let base64Data: string;
  try {
    const bytes = await rawFile.arrayBuffer();
    base64Data = Buffer.from(bytes).toString("base64");
  } catch {
    return NextResponse.json(
      { error: "Could not read the uploaded file. Please try again." },
      { status: 500 }
    );
  }

  // ── 4. Call Gemini Vision model ────────────────────────────────────────────
  const outcome = await extractInvoice(base64Data, rawFile.type);

  if (!outcome.ok) {
    // Distinguish between client-fixable errors and server/API errors
    const isClientError =
      outcome.error.includes("API key") ||
      outcome.error.includes("rate limit") ||
      outcome.error.includes("safety filter");

    return NextResponse.json(
      { error: outcome.error },
      { status: isClientError ? 400 : 503 }
    );
  }

  // ── 5. Enrich with server-assigned metadata ────────────────────────────────
  // UUIDs are assigned here so the client can navigate to /review/<id>
  const id = crypto.randomUUID();

  // Add stable IDs to each line item (AI doesn't know about these)
  const lineItemsWithIds: ExtractedLineItem[] = outcome.data.lineItems.map(
    (item) => ({
      ...item,
      id: crypto.randomUUID(),
    })
  );

  const invoice: ExtractedInvoice = {
    id,
    fileName: rawFile.name,
    fileType: rawFile.type,
    uploadedAt: new Date().toISOString(),
    vendor: outcome.data.vendor,
    details: outcome.data.details,
    lineItems: lineItemsWithIds,
    summary: outcome.data.summary,
    rawNotes: outcome.data.rawNotes,
  };

  // ── 6. Return the extracted invoice ───────────────────────────────────────
  return NextResponse.json({ invoice }, { status: 200 });
}
