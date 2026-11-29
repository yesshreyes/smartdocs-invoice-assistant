/**
 * src/lib/validation/index.ts
 *
 * Pure validation functions — no UI, no AI, no network calls.
 * Every function here must be fully testable with Vitest.
 *
 * Rule: this file must NEVER import from:
 *   - React / Next.js components
 *   - lib/ai/
 *   - lib/storage/
 *   - Any browser API (window, document, sessionStorage…)
 *
 * Functions exported:
 *   validateRequiredFields   — checks mandatory invoice fields exist
 *   validateCalculations     — checks line totals and summary maths
 *   validateUncertainty      — surfaces AI-flagged uncertain fields
 *   detectDuplicates         — compares against previously stored invoices
 *   determineReviewStatus    — combines all issues into one InvoiceStatus
 *   runAllValidations        — convenience wrapper: run all checks at once
 */

import type {
  ExtractedInvoice,
  ExtractedLineItem,
  StoredInvoice,
  ValidationIssue,
  ValidationResult,
  InvoiceStatus,
} from "@/lib/types";

// ── Constants ─────────────────────────────────────────────────────────────────

/**
 * Rounding tolerance for financial comparisons.
 * 0.02 handles typical floating-point and display rounding (e.g. 0.005 → 0.01).
 */
export const ROUNDING_TOLERANCE = 0.02;

// ── Integer arithmetic helpers ────────────────────────────────────────────────
// Avoid floating-point errors by working in minor units (e.g. paise / pence).
// We round to 2 decimal places before comparing so 5.555 → 5.56 consistently.

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function diff(a: number, b: number): number {
  return Math.abs(round2(a) - round2(b));
}

// ── 1. Required field validation ──────────────────────────────────────────────

/**
 * Checks that all mandatory invoice fields have a non-null, non-empty value.
 * Required: vendor name, invoice number, invoice date, currency, grand total.
 *
 * @returns ValidationIssue[] — empty array means all required fields present.
 */
export function validateRequiredFields(inv: ExtractedInvoice): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  const required: Array<{ id: string; label: string; value: unknown }> = [
    {
      id: "missing-vendor-name",
      label: "Vendor name",
      value: inv.vendor.name.value,
    },
    {
      id: "missing-invoice-number",
      label: "Invoice number",
      value: inv.details.invoiceNumber.value,
    },
    {
      id: "missing-invoice-date",
      label: "Invoice date",
      value: inv.details.invoiceDate.value,
    },
    {
      id: "missing-currency",
      label: "Currency",
      value: inv.details.currency.value,
    },
    {
      id: "missing-grand-total",
      label: "Grand total",
      value: inv.summary.grandTotal.value,
    },
  ];

  for (const { id, label, value } of required) {
    if (value === null || value === undefined || value === "") {
      issues.push({
        id,
        type: "missing_field",
        title: `Missing field: ${label}`,
        detail: `${label} could not be extracted from the invoice. Please enter it manually before approving.`,
      });
    }
  }

  return issues;
}

// ── 2. Financial calculation validation ───────────────────────────────────────

/**
 * Checks line item arithmetic and summary totals.
 *
 * Line item check:
 *   qty × unitPrice ≈ lineTotal  (within ROUNDING_TOLERANCE)
 *
 * Summary check — handles two common invoice layouts:
 *   Layout A (discount applied to subtotal):
 *     subtotal + taxAmount ≈ grandTotal       (discount already baked into subtotal)
 *   Layout B (discount shown separately):
 *     subtotal + taxAmount − discount ≈ grandTotal
 *
 * If neither layout reconciles, we flag a mismatch with the best-fit explanation.
 *
 * @returns ValidationIssue[] — empty means no calculation problems found.
 */
export function validateCalculations(inv: ExtractedInvoice): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const currency = inv.details.currency.value ?? "";

  // ── Line item checks ──────────────────────────────────────────────────────
  for (const item of inv.lineItems) {
    const { quantity, unitPrice, lineTotal } = item;

    if (
      quantity.value === null ||
      unitPrice.value === null ||
      lineTotal.value === null
    ) {
      // Can't check — skip (missing fields handled separately)
      continue;
    }

    const expected = round2(quantity.value * unitPrice.value);
    const actual = round2(lineTotal.value);

    if (diff(expected, actual) > ROUNDING_TOLERANCE) {
      const desc = item.description.value ?? "Line item";
      issues.push({
        id: `line-mismatch-${item.id}`,
        type: "calculation_mismatch",
        title: "Line item total mismatch",
        detail:
          `"${desc}": ${quantity.value} × ${fmt(unitPrice.value, currency)} = ${fmt(expected, currency)}, ` +
          `but extracted total is ${fmt(actual, currency)}. ` +
          `Difference: ${fmt(diff(expected, actual), currency)}. Please verify the original invoice.`,
      });
    }
  }

  // ── Summary total check ───────────────────────────────────────────────────
  const { subtotal, taxAmount, discount, grandTotal } = inv.summary;

  if (
    subtotal.value === null ||
    taxAmount.value === null ||
    grandTotal.value === null
  ) {
    // Can't check — missing fields issue already raised by validateRequiredFields
    return issues;
  }

  const sub = round2(subtotal.value);
  const tax = round2(taxAmount.value);
  const dis = round2(discount.value ?? 0);
  const grand = round2(grandTotal.value);

  // Layout A: discount already baked into subtotal
  const calcA = round2(sub + tax);
  // Layout B: discount shown separately
  const calcB = round2(sub + tax - dis);

  const diffA = diff(calcA, grand);
  const diffB = diff(calcB, grand);

  const reconciles = diffA <= ROUNDING_TOLERANCE || diffB <= ROUNDING_TOLERANCE;

  if (!reconciles) {
    // Report whichever layout was closer to the actual grand total
    const usedCalc = diffA < diffB ? calcA : calcB;
    const layout =
      diffA < diffB
        ? `${fmt(sub, currency)} (subtotal) + ${fmt(tax, currency)} (tax)`
        : `${fmt(sub, currency)} (subtotal) + ${fmt(tax, currency)} (tax) − ${fmt(dis, currency)} (discount)`;

    issues.push({
      id: "summary-total-mismatch",
      type: "calculation_mismatch",
      title: "Total mismatch",
      detail:
        `${layout} = ${fmt(usedCalc, currency)}, ` +
        `but extracted grand total is ${fmt(grand, currency)}. ` +
        `Difference: ${fmt(diff(usedCalc, grand), currency)}. Please verify the original invoice.`,
    });
  }

  return issues;
}

/** Minimal currency-aware formatter for validation messages (no Intl dependency issues). */
function fmt(value: number, currency: string): string {
  const sym: Record<string, string> = {
    GBP: "£",
    USD: "$",
    EUR: "€",
    INR: "₹",
  };
  const prefix = sym[currency.toUpperCase()] ?? `${currency} `;
  return `${prefix}${value.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// ── 3. Uncertainty validation ─────────────────────────────────────────────────

/**
 * Surfaces all fields that the AI flagged as uncertain.
 * These are strong hints for manual review — the AI may have read a field
 * incorrectly even if it looks plausible.
 *
 * @returns ValidationIssue[] — one issue per uncertain field.
 */
export function validateUncertainty(inv: ExtractedInvoice): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  const watched: Array<{ id: string; label: string; uncertain: boolean; note: string | null }> = [
    { id: "uncertain-vendor-name",    label: "Vendor name",    ...pick(inv.vendor.name) },
    { id: "uncertain-vendor-address", label: "Vendor address", ...pick(inv.vendor.address) },
    { id: "uncertain-tax-id",         label: "Tax / VAT ID",   ...pick(inv.vendor.taxId) },
    { id: "uncertain-invoice-number", label: "Invoice number", ...pick(inv.details.invoiceNumber) },
    { id: "uncertain-invoice-date",   label: "Invoice date",   ...pick(inv.details.invoiceDate) },
    { id: "uncertain-due-date",       label: "Due date",       ...pick(inv.details.dueDate) },
    { id: "uncertain-currency",       label: "Currency",       ...pick(inv.details.currency) },
    { id: "uncertain-subtotal",       label: "Subtotal",       ...pick(inv.summary.subtotal) },
    { id: "uncertain-tax-amount",     label: "Tax amount",     ...pick(inv.summary.taxAmount) },
    { id: "uncertain-grand-total",    label: "Grand total",    ...pick(inv.summary.grandTotal) },
  ];

  for (const item of inv.lineItems) {
    if (item.description.uncertain || item.quantity.uncertain || item.unitPrice.uncertain || item.lineTotal.uncertain) {
      watched.push({
        id: `uncertain-line-${item.id}`,
        label: `Line item: "${item.description.value ?? "unknown"}"`,
        uncertain: true,
        note: item.description.note ?? item.quantity.note ?? item.unitPrice.note ?? item.lineTotal.note,
      });
    }
  }

  for (const { id, label, uncertain, note } of watched) {
    if (uncertain) {
      issues.push({
        id,
        type: "uncertainty",
        title: `Uncertain field: ${label}`,
        detail:
          note ??
          `The AI flagged "${label}" as difficult to read or ambiguous. Please verify against the original invoice.`,
      });
    }
  }

  return issues;
}

function pick<T>(field: { uncertain: boolean; note: string | null; value: T | null }) {
  return { uncertain: field.uncertain, note: field.note };
}

// ── 4. Duplicate detection ────────────────────────────────────────────────────

/**
 * Compares the candidate invoice against previously stored invoices.
 *
 * A "possible duplicate" is defined as:
 *   normalised(vendorName) matches AND normalised(invoiceNumber) matches
 *
 * Amount and date are used as supporting signals in the detail message,
 * but do NOT change whether a duplicate is flagged.
 *
 * Normalisation: trim, lowercase, remove all non-alphanumeric characters.
 * This catches "INV-001" vs "inv 001" vs "INV001".
 *
 * @param candidate  - the invoice being processed
 * @param stored     - all invoices already in the store
 * @returns ValidationIssue[] — one issue per probable duplicate found.
 */
export function detectDuplicates(
  candidate: ExtractedInvoice,
  stored: StoredInvoice[]
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  const candidateVendor = normalise(candidate.vendor.name.value);
  const candidateNumber = normalise(candidate.details.invoiceNumber.value);

  // Can't detect duplicates without both key fields
  if (!candidateVendor || !candidateNumber) return issues;

  for (const existing of stored) {
    // Skip comparing against itself (same id)
    if (existing.id === candidate.id) continue;

    const existingVendor = normalise(existing.extracted.vendor.name.value);
    const existingNumber = normalise(existing.extracted.details.invoiceNumber.value);

    if (existingVendor === candidateVendor && existingNumber === candidateNumber) {
      const existingTotal = existing.extracted.summary.grandTotal.value;
      const candidateTotal = candidate.summary.grandTotal.value;
      const currency = candidate.details.currency.value ?? "";

      const amountMatch =
        existingTotal !== null &&
        candidateTotal !== null &&
        diff(existingTotal, candidateTotal) <= ROUNDING_TOLERANCE;

      issues.push({
        id: `duplicate-${existing.id}`,
        type: "duplicate",
        title: "Possible duplicate invoice",
        detail:
          `An invoice from "${existing.extracted.vendor.name.value ?? "this vendor"}" ` +
          `with number "${existing.extracted.details.invoiceNumber.value}" ` +
          `was already processed on ${existing.uploadedAt.slice(0, 10)}. ` +
          (amountMatch
            ? `The grand total ${fmt(candidateTotal!, currency)} also matches. `
            : "") +
          `This may be a duplicate submission. Please verify before approving.`,
      });
    }
  }

  return issues;
}

/** Normalise a string for duplicate-key comparison. */
export function normalise(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "") // strip punctuation, spaces, hyphens
    .trim();
}

// ── 5. Review status engine ───────────────────────────────────────────────────

/**
 * Determines the overall InvoiceStatus from a list of issues.
 *
 * Priority (highest wins):
 *   possible_duplicate  — always escalates, regardless of other issues
 *   needs_attention     — any missing field, calculation mismatch, or uncertainty
 *   ready_for_review    — no issues found
 *
 * Note: "ready_for_review" does NOT mean the invoice is approved for payment.
 *       It means no automated problems were found; human review is still required.
 *
 * @param issues - combined list from all validation functions
 * @returns InvoiceStatus
 */
export function determineReviewStatus(issues: ValidationIssue[]): InvoiceStatus {
  if (issues.some((i) => i.type === "duplicate")) return "possible_duplicate";
  if (issues.length > 0) return "needs_attention";
  return "ready_for_review";
}

// ── 6. Convenience wrapper ────────────────────────────────────────────────────

/**
 * Run all validation checks and return a combined ValidationResult.
 * This is the main entry point called by the Review page and storage layer.
 *
 * @param invoice   - the extracted invoice to validate
 * @param allStored - all previously stored invoices (for duplicate detection)
 */
export function runAllValidations(
  invoice: ExtractedInvoice,
  allStored: StoredInvoice[] = []
): ValidationResult {
  const issues: ValidationIssue[] = [
    ...validateRequiredFields(invoice),
    ...validateCalculations(invoice),
    ...validateUncertainty(invoice),
    ...detectDuplicates(invoice, allStored),
  ];

  // Deduplicate by issue id (defensive — shouldn't normally happen)
  const seen = new Set<string>();
  const deduped = issues.filter((i) => {
    if (seen.has(i.id)) return false;
    seen.add(i.id);
    return true;
  });

  return {
    status: determineReviewStatus(deduped),
    issues: deduped,
  };
}

// ── Re-export line item type for test convenience ─────────────────────────────
export type { ExtractedLineItem };
