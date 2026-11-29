/**
 * src/lib/types.ts
 *
 * Shared TypeScript types for the SmartDocs Invoice Assistant.
 *
 * Design note:
 *   Every extracted field uses the ExtractedField<T> wrapper.
 *   This separates the raw value from the AI's self-reported
 *   uncertainty, so the UI can flag uncertain fields without
 *   treating "uncertain" as a data-type concern.
 *
 *   AI-reported uncertainty is a hint, not proof of correctness.
 *   All fields must still be verified against the original invoice.
 */

// ── Extracted field wrapper ───────────────────────────────────────────────────

/**
 * Wraps an extracted value with AI confidence metadata.
 * - value   : the extracted value, or null if not found
 * - uncertain: true when the AI flagged the field as ambiguous / hard to read
 * - note    : optional short explanation from the AI (e.g. "Date is ambiguous: 03/04")
 */
export interface ExtractedField<T> {
  value: T | null;
  uncertain: boolean;
  note: string | null;
}

// ── Core invoice data types ───────────────────────────────────────────────────

export interface ExtractedVendor {
  name: ExtractedField<string>;
  address: ExtractedField<string>;
  taxId: ExtractedField<string>; // VAT / GST / EIN etc.
}

export interface ExtractedInvoiceDetails {
  invoiceNumber: ExtractedField<string>;
  invoiceDate: ExtractedField<string>; // ISO 8601 (YYYY-MM-DD) or null
  dueDate: ExtractedField<string>; // ISO 8601 or null
  poNumber: ExtractedField<string>; // Purchase order ref
  currency: ExtractedField<string>; // ISO 4217 code, e.g. "GBP"
}

export interface ExtractedLineItem {
  id: string; // UUID assigned server-side
  description: ExtractedField<string>;
  quantity: ExtractedField<number>;
  unitPrice: ExtractedField<number>;
  taxRate: ExtractedField<number>; // Percentage, e.g. 20 for 20 %
  lineTotal: ExtractedField<number>;
}

export interface ExtractedSummary {
  subtotal: ExtractedField<number>;
  taxAmount: ExtractedField<number>;
  discount: ExtractedField<number>;
  grandTotal: ExtractedField<number>;
}

/**
 * Full extracted invoice — the shape returned by /api/extract
 * and stored in sessionStorage / IndexedDB.
 */
export interface ExtractedInvoice {
  id: string; // UUID assigned by the API route
  fileName: string;
  fileType: string; // MIME type
  uploadedAt: string; // ISO 8601 timestamp
  vendor: ExtractedVendor;
  details: ExtractedInvoiceDetails;
  lineItems: ExtractedLineItem[];
  summary: ExtractedSummary;
  /** Raw text the AI could not map to any field */
  rawNotes: string | null;
}

// ── Review / status types ─────────────────────────────────────────────────────

/**
 * Overall review status of an invoice.
 * IMPORTANT: none of these statuses authorise payment.
 */
export type InvoiceStatus =
  | "ready_for_review"
  | "needs_attention"
  | "possible_duplicate"
  | "reviewed"
  | "flagged";

/**
 * A single validation issue to display in the UI.
 */
export interface ValidationIssue {
  id: string;
  type: "missing_field" | "calculation_mismatch" | "uncertainty" | "duplicate";
  title: string;
  detail: string;
}

/**
 * Result of running all validation checks on an extracted invoice.
 * Produced by pure functions in lib/validation/ — no UI, no AI.
 */
export interface ValidationResult {
  status: InvoiceStatus;
  issues: ValidationIssue[];
}

// ── Storage record ────────────────────────────────────────────────────────────

/**
 * What is persisted to IndexedDB / localStorage per invoice.
 * Sprint 4: written to sessionStorage for navigation.
 * Sprint 6: moved to IndexedDB with clerk corrections.
 */
export interface StoredInvoice {
  id: string;
  uploadedAt: string;
  fileName: string;
  status: InvoiceStatus;
  extracted: ExtractedInvoice;
  validation: ValidationResult;
}
