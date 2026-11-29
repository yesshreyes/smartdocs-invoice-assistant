/**
 * src/lib/types.ts
 *
 * Shared TypeScript types for the SmartDocs Invoice Assistant.
 * Populated fully in Sprint 4.
 */

// Placeholder — will be replaced with full invoice types in Sprint 4
export type InvoiceStatus =
  | "ready_for_review"
  | "needs_attention"
  | "possible_duplicate"
  | "reviewed"
  | "flagged";

export interface StoredInvoice {
  id: string;
  uploadedAt: string; // ISO 8601
  fileName: string;
  status: InvoiceStatus;
  // Full extracted data added in Sprint 4
}
