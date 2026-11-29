/**
 * src/lib/ai/index.ts
 *
 * Gemini Vision extraction client.
 *
 * Responsibility:
 *   - Accept a base64-encoded file + MIME type
 *   - Call the Gemini Vision model with the extraction prompt
 *   - Parse the JSON response
 *   - Validate it against the Zod schema
 *   - Return typed data or throw a descriptive error
 *
 * This module runs SERVER-SIDE ONLY (called from the API route).
 * It never touches the browser.
 *
 * Security:
 *   - API key comes from process.env.GEMINI_API_KEY (server env only)
 *   - File bytes are passed in memory; never written to disk
 *
 * Error handling:
 *   - One automatic retry if the JSON is malformed
 *   - Descriptive errors for auth, quota, and network failures
 */

import {
  GoogleGenerativeAI,
  HarmBlockThreshold,
  HarmCategory,
} from "@google/generative-ai";
import { EXTRACTION_PROMPT } from "./prompt";
import { InvoiceExtractionSchema, type InvoiceExtractionResult } from "./schema";

// ── Types ─────────────────────────────────────────────────────────────────────

export type ExtractionSuccess = {
  ok: true;
  data: InvoiceExtractionResult;
};

export type ExtractionFailure = {
  ok: false;
  error: string; // Human-readable, safe to show in the UI
};

export type ExtractionOutcome = ExtractionSuccess | ExtractionFailure;

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Maps common Gemini error patterns to user-friendly messages.
 */
function friendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);

  if (msg.includes("API_KEY_INVALID") || msg.includes("401") || msg.includes("403")) {
    return "Invalid API key or insufficient permissions. Check GEMINI_API_KEY in your environment variables.";
  }
  if (msg.includes("404") || msg.includes("not found")) {
    return "Configured AI model is unavailable. Check GEMINI_MODEL in your environment variables.";
  }
  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
    return "API rate limit reached. Please wait a moment and try again.";
  }
  if (msg.includes("SAFETY")) {
    return "The document was blocked by the AI safety filter. Please check the file contents.";
  }
  if (
    msg.includes("fetch failed") ||
    msg.includes("ECONNREFUSED") ||
    msg.includes("ENOTFOUND") ||
    msg.includes("ETIMEDOUT") ||
    msg.includes("network")
  ) {
    return "Could not reach the AI service. Check your internet connection.";
  }

  return `AI extraction failed: ${msg.slice(0, 200)}`;
}

/**
 * Try to parse JSON from the model response.
 * The model occasionally wraps output in markdown fences — strip them.
 */
function parseJson(raw: string): unknown {
  // Strip markdown code fences if present
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  return JSON.parse(cleaned);
}

// ── Core extraction function ──────────────────────────────────────────────────

/**
 * Extract structured invoice data from a base64-encoded file.
 *
 * @param base64Data - base64 string of the file bytes (no data URI prefix)
 * @param mimeType   - MIME type of the file (e.g. "application/pdf", "image/jpeg")
 * @param attempt    - internal retry counter (1 or 2); do not pass externally
 */
export async function extractInvoice(
  base64Data: string,
  mimeType: string,
  attempt = 1
): Promise<ExtractionOutcome> {
  // ── 1. Initialise client ───────────────────────────────────────────────────
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      ok: false,
      error: "GEMINI_API_KEY is not set. Add it to your .env.local file.",
    };
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const modelName = process.env.GEMINI_MODEL ?? "gemini-3-flash-preview";

  const model = genAI.getGenerativeModel({
    model: modelName,
    // Conservative safety settings — invoices are business documents
    safetySettings: [
      {
        category: HarmCategory.HARM_CATEGORY_HARASSMENT,
        threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH,
      },
      {
        category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
        threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH,
      },
      {
        category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
        threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH,
      },
      {
        category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
        threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH,
      },
    ],
  });

  // ── 2. Build the multimodal request ───────────────────────────────────────
  const imagePart = {
    inlineData: {
      data: base64Data,
      mimeType,
    },
  };

  // ── 3. Call the API ────────────────────────────────────────────────────────
  let rawText: string;
  try {
    const result = await model.generateContent([EXTRACTION_PROMPT, imagePart]);
    rawText = result.response.text();
  } catch (err) {
    return { ok: false, error: friendlyError(err) };
  }

  // ── 4. Parse JSON ──────────────────────────────────────────────────────────
  let parsed: unknown;
  try {
    parsed = parseJson(rawText);
  } catch {
    // One automatic retry with a note to the model
    if (attempt < 2) {
      console.warn("[extractInvoice] JSON parse failed on attempt 1 — retrying");
      return extractInvoice(base64Data, mimeType, 2);
    }
    return {
      ok: false,
      error:
        "The AI returned malformed JSON after two attempts. " +
        "Try re-uploading the file, or contact support if the problem persists.",
    };
  }

  // ── 5. Validate with Zod ───────────────────────────────────────────────────
  const validation = InvoiceExtractionSchema.safeParse(parsed);
  if (!validation.success) {
    // One retry if the schema fails (model may have omitted a required field)
    if (attempt < 2) {
      console.warn("[extractInvoice] Schema validation failed on attempt 1 — retrying");
      return extractInvoice(base64Data, mimeType, 2);
    }

    const issues = validation.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .slice(0, 5)
      .join("; ");

    return {
      ok: false,
      error: `AI response did not match the expected schema: ${issues}`,
    };
  }

  return { ok: true, data: validation.data };
}
