/**
 * src/lib/ai/schema.ts
 *
 * Zod schema for the AI extraction response.
 *
 * Purpose:
 *   The AI returns JSON that claims to match our invoice structure.
 *   Zod validates it at runtime so TypeScript's static types are
 *   actually upheld — no "any" sneaking through.
 *
 * Shape:
 *   The AI is asked to wrap every field in { value, uncertain, note }.
 *   This schema enforces that contract.
 *
 * Usage:
 *   import { InvoiceExtractionSchema } from "@/lib/ai/schema";
 *   const result = InvoiceExtractionSchema.safeParse(rawJson);
 */

import { z } from "zod";

// ── Field wrapper ─────────────────────────────────────────────────────────────

function extractedField<T extends z.ZodTypeAny>(valueSchema: T) {
  return z.object({
    value: valueSchema.nullable(),
    uncertain: z.boolean(),
    note: z.string().nullable(),
  });
}

const StringField = extractedField(z.string().trim());
const NumberField = extractedField(z.number());

// ── Sub-schemas ───────────────────────────────────────────────────────────────

const VendorSchema = z.object({
  name: StringField,
  address: StringField,
  taxId: StringField,
});

const InvoiceDetailsSchema = z.object({
  invoiceNumber: StringField,
  invoiceDate: StringField,
  dueDate: StringField,
  poNumber: StringField,
  currency: StringField,
});

const LineItemSchema = z.object({
  description: StringField,
  quantity: NumberField,
  unitPrice: NumberField,
  taxRate: NumberField,
  lineTotal: NumberField,
});

const SummarySchema = z.object({
  subtotal: NumberField,
  taxAmount: NumberField,
  discount: NumberField,
  grandTotal: NumberField,
});

// ── Root schema ───────────────────────────────────────────────────────────────

/**
 * The shape the AI must return in its JSON response.
 * Note: `id`, `fileName`, `fileType`, `uploadedAt` are added server-side,
 *       not by the AI — so they are NOT part of this schema.
 */
export const InvoiceExtractionSchema = z.object({
  vendor: VendorSchema,
  details: InvoiceDetailsSchema,
  lineItems: z.array(LineItemSchema),
  summary: SummarySchema,
  rawNotes: z.string().nullable(),
});

export type InvoiceExtractionResult = z.infer<typeof InvoiceExtractionSchema>;
