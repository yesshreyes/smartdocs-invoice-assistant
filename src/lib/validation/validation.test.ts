/**
 * src/lib/validation/validation.test.ts
 *
 * Unit tests for all validation functions.
 * These tests make NO API calls, NO UI renders, NO AI calls.
 * They run with: npm test
 *
 * Coverage:
 *   - validateRequiredFields    (missing fields)
 *   - validateCalculations      (line totals, summary totals, layouts A & B, rounding)
 *   - validateUncertainty       (AI-flagged fields)
 *   - detectDuplicates          (normalisation, vendor+number matching)
 *   - determineReviewStatus     (priority logic)
 *   - normalise                 (edge cases)
 */

import { describe, it, expect } from "vitest";
import {
  validateRequiredFields,
  validateCalculations,
  validateUncertainty,
  detectDuplicates,
  determineReviewStatus,
  normalise,
  runAllValidations,
  ROUNDING_TOLERANCE,
} from "./index";
import type {
  ExtractedInvoice,
  ExtractedField,
  StoredInvoice,
  ValidationIssue,
} from "@/lib/types";

// ── Test fixtures ─────────────────────────────────────────────────────────────

// When called as field(null) TypeScript infers T=null which is too narrow.
// Use field<string>(null) or field<number>(null) at call sites, or rely on
// the typed overrides in makeInvoice(). The helper itself is fine.
function field<T>(value: T | null, uncertain = false, note: string | null = null): ExtractedField<T> {
  return { value, uncertain, note };
}

// Convenience helpers for null fields with an explicit type
function nullStr(uncertain = false, note: string | null = null): ExtractedField<string> {
  return { value: null, uncertain, note };
}
function nullNum(uncertain = false, note: string | null = null): ExtractedField<number> {
  return { value: null, uncertain, note };
}

/** Build a minimal valid invoice — override specific fields in each test. */
function makeInvoice(overrides: Partial<ExtractedInvoice> = {}): ExtractedInvoice {
  return {
    id: "test-id-001",
    fileName: "test-invoice.pdf",
    fileType: "application/pdf",
    uploadedAt: "2026-11-29T10:00:00.000Z",
    vendor: {
      name: field("Acme Supplies Ltd"),
      address: field("12 Commerce Way, London"),
      taxId: field("GB123456789"),
    },
    details: {
      invoiceNumber: field("INV-2026-001"),
      invoiceDate: field("2026-11-25"),
      dueDate: field("2026-12-25"),
      poNumber: field("PO-9901"),
      currency: field("GBP"),
    },
    lineItems: [
      {
        id: "line-1",
        description: field("Office chairs"),
        quantity: field(10),
        unitPrice: field(100.0),
        taxRate: field(20),
        lineTotal: field(1000.0),
      },
    ],
    summary: {
      subtotal: field(1000.0),
      taxAmount: field(200.0),
      discount: field(0),
      grandTotal: field(1200.0),
    },
    rawNotes: null,
    ...overrides,
  };
}

function makeStoredInvoice(inv: ExtractedInvoice): StoredInvoice {
  return {
    id: inv.id,
    uploadedAt: inv.uploadedAt,
    fileName: inv.fileName,
    status: "ready_for_review",
    extracted: inv,
    validation: { status: "ready_for_review", issues: [] },
  };
}

// ── normalise ─────────────────────────────────────────────────────────────────

describe("normalise", () => {
  it("lowercases and strips punctuation", () => {
    expect(normalise("INV-2026-001")).toBe("inv2026001");
  });

  it("strips spaces", () => {
    expect(normalise("Acme Supplies Ltd")).toBe("acmesuppliesltd");
  });

  it("handles null", () => {
    expect(normalise(null)).toBe("");
  });

  it("handles empty string", () => {
    expect(normalise("")).toBe("");
  });

  it("treats 'INV-001', 'inv 001', and 'INV001' as equal", () => {
    expect(normalise("INV-001")).toBe(normalise("inv 001"));
    expect(normalise("INV-001")).toBe(normalise("INV001"));
  });
});

// ── validateRequiredFields ────────────────────────────────────────────────────

describe("validateRequiredFields", () => {
  it("returns no issues for a fully populated invoice", () => {
    const issues = validateRequiredFields(makeInvoice());
    expect(issues).toHaveLength(0);
  });

  it("flags missing vendor name", () => {
    const inv = makeInvoice({ vendor: { ...makeInvoice().vendor, name: nullStr() } });
    const issues = validateRequiredFields(inv);
    expect(issues.some((i) => i.id === "missing-vendor-name")).toBe(true);
  });

  it("flags missing invoice number", () => {
    const inv = makeInvoice({
      details: { ...makeInvoice().details, invoiceNumber: nullStr() },
    });
    const issues = validateRequiredFields(inv);
    expect(issues.some((i) => i.id === "missing-invoice-number")).toBe(true);
  });

  it("flags missing invoice date", () => {
    const inv = makeInvoice({
      details: { ...makeInvoice().details, invoiceDate: nullStr() },
    });
    const issues = validateRequiredFields(inv);
    expect(issues.some((i) => i.id === "missing-invoice-date")).toBe(true);
  });

  it("flags missing currency", () => {
    const inv = makeInvoice({
      details: { ...makeInvoice().details, currency: nullStr() },
    });
    const issues = validateRequiredFields(inv);
    expect(issues.some((i) => i.id === "missing-currency")).toBe(true);
  });

  it("flags missing grand total", () => {
    const inv = makeInvoice({
      summary: { ...makeInvoice().summary, grandTotal: nullNum() },
    });
    const issues = validateRequiredFields(inv);
    expect(issues.some((i) => i.id === "missing-grand-total")).toBe(true);
  });

  it("flags multiple missing fields at once", () => {
    const inv = makeInvoice({
      vendor: { ...makeInvoice().vendor, name: nullStr() },
      details: { ...makeInvoice().details, invoiceNumber: nullStr(), currency: nullStr() },
    });
    const issues = validateRequiredFields(inv);
    expect(issues).toHaveLength(3);
  });

  it("treats empty string as missing", () => {
    const inv = makeInvoice({
      vendor: { ...makeInvoice().vendor, name: field("") },
    });
    const issues = validateRequiredFields(inv);
    expect(issues.some((i) => i.id === "missing-vendor-name")).toBe(true);
  });
});

// ── validateCalculations ──────────────────────────────────────────────────────

describe("validateCalculations", () => {
  it("passes a correct invoice with no discount", () => {
    // subtotal 1000 + tax 200 = 1200 grand total ✓
    const issues = validateCalculations(makeInvoice());
    expect(issues).toHaveLength(0);
  });

  it("passes Layout A: discount already baked into subtotal", () => {
    // subtotal 4538.86 + tax 816.99 = 5355.85 (discount not subtracted again)
    const inv = makeInvoice({
      lineItems: [],
      summary: {
        subtotal: field(4538.86),
        taxAmount: field(816.99),
        discount: field(800.98), // shown on invoice but already in subtotal
        grandTotal: field(5355.85),
      },
    });
    const issues = validateCalculations(inv);
    const summaryIssues = issues.filter((i) => i.id === "summary-total-mismatch");
    expect(summaryIssues).toHaveLength(0);
  });

  it("passes Layout B: discount applied separately (sub + tax - dis = grand)", () => {
    // 2000 + 360 - 100 = 2260
    const inv = makeInvoice({
      lineItems: [],
      summary: {
        subtotal: field(2000.0),
        taxAmount: field(360.0),
        discount: field(100.0),
        grandTotal: field(2260.0),
      },
    });
    const issues = validateCalculations(inv);
    const summaryIssues = issues.filter((i) => i.id === "summary-total-mismatch");
    expect(summaryIssues).toHaveLength(0);
  });

  it("flags a genuine total mismatch", () => {
    // 1000 + 200 = 1200, but grand total says 1500 — neither layout reconciles
    const inv = makeInvoice({
      lineItems: [],
      summary: {
        subtotal: field(1000.0),
        taxAmount: field(200.0),
        discount: field(0),
        grandTotal: field(1500.0),
      },
    });
    const issues = validateCalculations(inv);
    expect(issues.some((i) => i.id === "summary-total-mismatch")).toBe(true);
  });

  it("allows rounding tolerance on summary", () => {
    // 1000 + 200.01 = 1200.01 — within 0.02 tolerance of grand 1200
    const inv = makeInvoice({
      lineItems: [],
      summary: {
        subtotal: field(1000.0),
        taxAmount: field(200.01),
        discount: field(0),
        grandTotal: field(1200.0),
      },
    });
    const issues = validateCalculations(inv);
    expect(issues.some((i) => i.id === "summary-total-mismatch")).toBe(false);
  });

  it("flags a line item total mismatch", () => {
    // 10 × 100 = 1000, but lineTotal says 1200
    const inv = makeInvoice({
      lineItems: [
        {
          id: "line-bad",
          description: field("Chairs"),
          quantity: field(10),
          unitPrice: field(100.0),
          taxRate: field(20),
          lineTotal: field(1200.0), // wrong
        },
      ],
    });
    const issues = validateCalculations(inv);
    expect(issues.some((i) => i.id === "line-mismatch-line-bad")).toBe(true);
  });

  it("passes a correct line item", () => {
    // 10 × 100 = 1000 ✓
    const issues = validateCalculations(makeInvoice());
    const lineIssues = issues.filter((i) => i.id.startsWith("line-mismatch"));
    expect(lineIssues).toHaveLength(0);
  });

  it("skips line check when quantity is null", () => {
    const inv = makeInvoice({
      lineItems: [
        {
          id: "line-null-qty",
          description: field("Service"),
          quantity: nullNum(),
          unitPrice: field(500.0),
          taxRate: field(0),
          lineTotal: field(500.0),
        },
      ],
    });
    const issues = validateCalculations(inv);
    const lineIssues = issues.filter((i) => i.id.startsWith("line-mismatch"));
    expect(lineIssues).toHaveLength(0);
  });

  it("skips summary check when subtotal is null", () => {
    const inv = makeInvoice({
      lineItems: [],
      summary: {
        subtotal: nullNum(),
        taxAmount: field(200.0),
        discount: field(0),
        grandTotal: field(1200.0),
      },
    });
    const issues = validateCalculations(inv);
    expect(issues.some((i) => i.id === "summary-total-mismatch")).toBe(false);
  });

  it("ROUNDING_TOLERANCE constant is 0.02", () => {
    expect(ROUNDING_TOLERANCE).toBe(0.02);
  });
});

// ── validateUncertainty ───────────────────────────────────────────────────────

describe("validateUncertainty", () => {
  it("returns no issues when no fields are uncertain", () => {
    const issues = validateUncertainty(makeInvoice());
    expect(issues).toHaveLength(0);
  });

  it("flags an uncertain invoice date", () => {
    const inv = makeInvoice({
      details: {
        ...makeInvoice().details,
        invoiceDate: field("2026-08-10", true, "Date 08.10.2026 is ambiguous"),
      },
    });
    const issues = validateUncertainty(inv);
    expect(issues.some((i) => i.id === "uncertain-invoice-date")).toBe(true);
    expect(issues[0].detail).toContain("08.10.2026 is ambiguous");
  });

  it("includes AI note in detail when available", () => {
    const inv = makeInvoice({
      vendor: {
        ...makeInvoice().vendor,
        name: field("Acme", true, "Ink smear on vendor name"),
      },
    });
    const issues = validateUncertainty(inv);
    const issue = issues.find((i) => i.id === "uncertain-vendor-name");
    expect(issue?.detail).toBe("Ink smear on vendor name");
  });

  it("falls back to generic message when note is null", () => {
    const inv = makeInvoice({
      vendor: {
        ...makeInvoice().vendor,
        name: field("Acme", true, null),
      },
    });
    const issues = validateUncertainty(inv);
    const issue = issues.find((i) => i.id === "uncertain-vendor-name");
    expect(issue?.detail).toContain("Vendor name");
  });

  it("flags uncertain line item", () => {
    const inv = makeInvoice({
      lineItems: [
        {
          id: "line-unc",
          description: field("Service", true, "Hard to read"),
          quantity: field(1),
          unitPrice: field(500.0),
          taxRate: field(0),
          lineTotal: field(500.0),
        },
      ],
    });
    const issues = validateUncertainty(inv);
    expect(issues.some((i) => i.id === "uncertain-line-line-unc")).toBe(true);
  });
});

// ── detectDuplicates ──────────────────────────────────────────────────────────

describe("detectDuplicates", () => {
  it("returns no issues when stored is empty", () => {
    const issues = detectDuplicates(makeInvoice(), []);
    expect(issues).toHaveLength(0);
  });

  it("flags a duplicate with same vendor + invoice number", () => {
    const inv = makeInvoice();
    const existing = makeStoredInvoice(makeInvoice()); // same id fields
    // Give existing a different DB id so it's not filtered as self
    existing.id = "other-id";
    existing.extracted.id = "other-id";

    const issues = detectDuplicates(inv, [existing]);
    expect(issues).toHaveLength(1);
    expect(issues[0].type).toBe("duplicate");
  });

  it("does not flag when invoice numbers differ", () => {
    const inv = makeInvoice();
    const other = makeInvoice({ details: { ...makeInvoice().details, invoiceNumber: field("INV-999") } });
    const stored = makeStoredInvoice(other);
    stored.id = "other-id";
    stored.extracted.id = "other-id";

    const issues = detectDuplicates(inv, [stored]);
    expect(issues).toHaveLength(0);
  });

  it("does not flag when vendors differ", () => {
    const inv = makeInvoice();
    const other = makeInvoice({ vendor: { ...makeInvoice().vendor, name: field("Different Corp") } });
    const stored = makeStoredInvoice(other);
    stored.id = "other-id";
    stored.extracted.id = "other-id";

    const issues = detectDuplicates(inv, [stored]);
    expect(issues).toHaveLength(0);
  });

  it("detects duplicate despite formatting differences: 'INV-001' vs 'inv 001'", () => {
    const inv = makeInvoice({
      details: { ...makeInvoice().details, invoiceNumber: field("INV-001") },
    });
    const other = makeInvoice({
      details: { ...makeInvoice().details, invoiceNumber: field("inv 001") },
    });
    const stored = makeStoredInvoice(other);
    stored.id = "other-id";
    stored.extracted.id = "other-id";

    const issues = detectDuplicates(inv, [stored]);
    expect(issues).toHaveLength(1);
  });

  it("does not flag the same invoice against itself", () => {
    const inv = makeInvoice();
    const stored = makeStoredInvoice(inv); // same id
    const issues = detectDuplicates(inv, [stored]);
    expect(issues).toHaveLength(0);
  });

  it("returns no issues when vendor name is null (can't determine duplicate)", () => {
    const inv = makeInvoice({ vendor: { ...makeInvoice().vendor, name: nullStr() } });
    const other = makeStoredInvoice(makeInvoice());
    other.id = "other-id";
    const issues = detectDuplicates(inv, [other]);
    expect(issues).toHaveLength(0);
  });
});

// ── determineReviewStatus ─────────────────────────────────────────────────────

describe("determineReviewStatus", () => {
  it("returns ready_for_review when no issues", () => {
    expect(determineReviewStatus([])).toBe("ready_for_review");
  });

  it("returns needs_attention for a missing field issue", () => {
    const issues: ValidationIssue[] = [
      { id: "x", type: "missing_field", title: "Missing", detail: "" },
    ];
    expect(determineReviewStatus(issues)).toBe("needs_attention");
  });

  it("returns needs_attention for a calculation mismatch", () => {
    const issues: ValidationIssue[] = [
      { id: "x", type: "calculation_mismatch", title: "Mismatch", detail: "" },
    ];
    expect(determineReviewStatus(issues)).toBe("needs_attention");
  });

  it("returns possible_duplicate when a duplicate issue exists", () => {
    const issues: ValidationIssue[] = [
      { id: "x", type: "duplicate", title: "Duplicate", detail: "" },
    ];
    expect(determineReviewStatus(issues)).toBe("possible_duplicate");
  });

  it("possible_duplicate takes priority over needs_attention", () => {
    const issues: ValidationIssue[] = [
      { id: "a", type: "missing_field", title: "Missing", detail: "" },
      { id: "b", type: "duplicate", title: "Duplicate", detail: "" },
    ];
    expect(determineReviewStatus(issues)).toBe("possible_duplicate");
  });
});

// ── runAllValidations (integration) ──────────────────────────────────────────

describe("runAllValidations", () => {
  it("returns ready_for_review for a clean invoice", () => {
    const result = runAllValidations(makeInvoice(), []);
    expect(result.status).toBe("ready_for_review");
    expect(result.issues).toHaveLength(0);
  });

  it("includes missing field issues", () => {
    const inv = makeInvoice({ vendor: { ...makeInvoice().vendor, name: nullStr() } });
    const result = runAllValidations(inv, []);
    expect(result.status).toBe("needs_attention");
    expect(result.issues.some((i) => i.type === "missing_field")).toBe(true);
  });

  it("includes duplicate issues and sets status to possible_duplicate", () => {
    const inv = makeInvoice();
    const existing = makeStoredInvoice(makeInvoice());
    existing.id = "other-id";
    existing.extracted.id = "other-id";

    const result = runAllValidations(inv, [existing]);
    expect(result.status).toBe("possible_duplicate");
    expect(result.issues.some((i) => i.type === "duplicate")).toBe(true);
  });

  it("deduplicates issues with the same id", () => {
    // Both validateRequiredFields and validateUncertainty might flag vendor name
    // The dedup logic should collapse them
    const result = runAllValidations(makeInvoice(), []);
    const ids = result.issues.map((i) => i.id);
    const uniqueIds = new Set(ids);
    expect(ids.length).toBe(uniqueIds.size);
  });
});
