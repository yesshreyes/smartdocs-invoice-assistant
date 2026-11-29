"use client";

/**
 * src/app/review/[id]/page.tsx
 *
 * Review page — shows the extracted invoice data alongside the original preview.
 *
 * Data flow (Sprint 4):
 *   Upload page → /api/extract → stores ExtractedInvoice in sessionStorage
 *                             → navigates to /review/<id>
 *   This page reads sessionStorage["invoice:<id>"] and renders it.
 *
 * Sprint 6 upgrade path:
 *   Replace sessionStorage reads with IndexedDB so data survives tab close.
 *   Add editable fields and re-validation on change.
 *
 * Note: validation logic (Sprint 5) will be wired in next sprint.
 *       For now a lightweight inline check surfaces obvious issues.
 */

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import Card from "@/components/Card";
import StatusBadge from "@/components/StatusBadge";
import type {
  ExtractedInvoice,
  ExtractedField,
  InvoiceStatus,
  ValidationIssue,
} from "@/lib/types";

// ── Formatting helpers ────────────────────────────────────────────────────────

function fmtCurrency(value: number | null, currency: string | null): string {
  if (value === null) return "—";
  try {
    return new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency: currency ?? "GBP",
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency ?? ""}`;
  }
}

function fmtNumber(value: number | null): string {
  if (value === null) return "—";
  return value.toString();
}

// ── Lightweight validation (Sprint 5 will replace with full validation) ───────

const ROUNDING_TOLERANCE = 0.02;

function runBasicValidation(inv: ExtractedInvoice): {
  status: InvoiceStatus;
  issues: ValidationIssue[];
} {
  const issues: ValidationIssue[] = [];

  // Required field checks
  const required: Array<[string, ExtractedField<unknown>]> = [
    ["Vendor name", inv.vendor.name],
    ["Invoice number", inv.details.invoiceNumber],
    ["Invoice date", inv.details.invoiceDate],
    ["Currency", inv.details.currency],
    ["Grand total", inv.summary.grandTotal],
  ];

  for (const [label, field] of required) {
    if (field.value === null || field.value === "") {
      issues.push({
        id: `missing-${label.toLowerCase().replace(/\s+/g, "-")}`,
        type: "missing_field",
        title: `Missing field: ${label}`,
        detail: `${label} could not be extracted from the invoice. Please enter it manually.`,
      });
    }
  }

  // Uncertainty checks
  const allFields: Array<[string, ExtractedField<unknown>]> = [
    ["Vendor name", inv.vendor.name],
    ["Vendor address", inv.vendor.address],
    ["Tax ID", inv.vendor.taxId],
    ["Invoice number", inv.details.invoiceNumber],
    ["Invoice date", inv.details.invoiceDate],
    ["Due date", inv.details.dueDate],
    ["Currency", inv.details.currency],
    ["Grand total", inv.summary.grandTotal],
    ["Subtotal", inv.summary.subtotal],
  ];

  for (const [label, field] of allFields) {
    if (field.uncertain) {
      issues.push({
        id: `uncertain-${label.toLowerCase().replace(/\s+/g, "-")}`,
        type: "uncertainty",
        title: `Uncertain field: ${label}`,
        detail:
          field.note ??
          `The AI flagged "${label}" as difficult to read or ambiguous. Verify against the original.`,
      });
    }
  }

  // Financial calculation check
  const { subtotal, taxAmount, discount, grandTotal } = inv.summary;
  if (
    subtotal.value !== null &&
    taxAmount.value !== null &&
    discount.value !== null &&
    grandTotal.value !== null
  ) {
    const calculated = subtotal.value + taxAmount.value - discount.value;
    const diff = Math.abs(calculated - grandTotal.value);

    if (diff > ROUNDING_TOLERANCE) {
      issues.push({
        id: "total-mismatch",
        type: "calculation_mismatch",
        title: "Total mismatch",
        detail:
          `Extracted subtotal ${fmtCurrency(subtotal.value, inv.details.currency.value)} ` +
          `+ tax ${fmtCurrency(taxAmount.value, inv.details.currency.value)} ` +
          `− discount ${fmtCurrency(discount.value, inv.details.currency.value)} ` +
          `= ${fmtCurrency(calculated, inv.details.currency.value)}, ` +
          `but extracted grand total is ${fmtCurrency(grandTotal.value, inv.details.currency.value)}. ` +
          `Difference: ${fmtCurrency(diff, inv.details.currency.value)}. ` +
          `Please verify the original invoice.`,
      });
    }
  }

  // Line item checks
  for (const item of inv.lineItems) {
    if (
      item.quantity.value !== null &&
      item.unitPrice.value !== null &&
      item.lineTotal.value !== null
    ) {
      const expected = item.quantity.value * item.unitPrice.value;
      const diff = Math.abs(expected - item.lineTotal.value);
      if (diff > ROUNDING_TOLERANCE) {
        issues.push({
          id: `line-mismatch-${item.id}`,
          type: "calculation_mismatch",
          title: "Line item total mismatch",
          detail:
            `"${item.description.value ?? "Line item"}": ` +
            `${fmtNumber(item.quantity.value)} × ${fmtCurrency(item.unitPrice.value, inv.details.currency.value)} ` +
            `= ${fmtCurrency(expected, inv.details.currency.value)}, ` +
            `but extracted total is ${fmtCurrency(item.lineTotal.value, inv.details.currency.value)}.`,
        });
      }
    }
  }

  // Determine status
  const hasMismatch = issues.some((i) => i.type === "calculation_mismatch");
  const hasMissing = issues.some((i) => i.type === "missing_field");
  const hasUncertainty = issues.some((i) => i.type === "uncertainty");

  let status: InvoiceStatus = "ready_for_review";
  if (hasMismatch || hasMissing || hasUncertainty) {
    status = "needs_attention";
  }

  return { status, issues };
}

// ── Sub-components ────────────────────────────────────────────────────────────

function FieldRow({
  label,
  field,
}: {
  label: string;
  field: ExtractedField<unknown>;
}) {
  const displayValue =
    field.value !== null && field.value !== undefined
      ? String(field.value)
      : null;

  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-gray-500 font-medium">{label}</dt>
      <dd className="text-gray-900 flex items-center gap-1.5 flex-wrap">
        {displayValue ?? (
          <span className="text-red-500 italic text-sm">Not found</span>
        )}
        {field.uncertain && (
          <span
            className="text-xs bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded"
            title={field.note ?? "AI flagged this field as uncertain"}
          >
            ⚠ Uncertain
          </span>
        )}
      </dd>
      {field.note && (
        <p className="text-xs text-gray-400 italic">{field.note}</p>
      )}
    </div>
  );
}

function SummaryRow({
  label,
  value,
  bold = false,
}: {
  label: string;
  value: string;
  bold?: boolean;
}) {
  return (
    <div
      className={`flex justify-between ${bold ? "font-semibold text-gray-900" : "text-gray-700"}`}
    >
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function IssueCard({ issue }: { issue: ValidationIssue }) {
  const styles: Record<ValidationIssue["type"], string> = {
    missing_field: "bg-red-50 border border-red-200 text-red-800",
    calculation_mismatch: "bg-red-50 border border-red-200 text-red-800",
    uncertainty: "bg-amber-50 border border-amber-200 text-amber-800",
    duplicate: "bg-orange-50 border border-orange-200 text-orange-800",
  };

  return (
    <div className={`rounded-md px-4 py-3 text-sm ${styles[issue.type]}`}>
      <p className="font-semibold">{issue.title}</p>
      <p className="mt-0.5 text-xs">{issue.detail}</p>
    </div>
  );
}

// ── Page component ────────────────────────────────────────────────────────────

type PageState =
  | { phase: "loading" }
  | { phase: "not_found" }
  | { phase: "ready"; invoice: ExtractedInvoice };

export default function ReviewPage() {
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : params.id?.[0] ?? "";

  const [state, setState] = useState<PageState>({ phase: "loading" });

  useEffect(() => {
    if (!id) {
      setState({ phase: "not_found" });
      return;
    }

    const raw = sessionStorage.getItem(`invoice:${id}`);
    if (!raw) {
      setState({ phase: "not_found" });
      return;
    }

    try {
      const invoice = JSON.parse(raw) as ExtractedInvoice;
      setState({ phase: "ready", invoice });
    } catch {
      setState({ phase: "not_found" });
    }
  }, [id]);

  // ── Loading ──────────────────────────────────────────────────────────────
  if (state.phase === "loading") {
    return (
      <div className="flex items-center justify-center py-24 text-gray-400">
        <span className="inline-block w-6 h-6 border-2 border-blue-400 border-t-transparent rounded-full animate-spin mr-3" />
        Loading invoice…
      </div>
    );
  }

  // ── Not found ────────────────────────────────────────────────────────────
  if (state.phase === "not_found") {
    return (
      <div className="max-w-md mx-auto py-24 text-center space-y-4">
        <div className="text-5xl">🔍</div>
        <h1 className="text-xl font-semibold text-gray-900">Invoice not found</h1>
        <p className="text-sm text-gray-500">
          This invoice may have expired from session storage, or the link is
          incorrect. Session data is cleared when you close the tab.
        </p>
        <Link
          href="/upload"
          className="inline-flex items-center px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
        >
          Upload a new invoice
        </Link>
      </div>
    );
  }

  // ── Ready ────────────────────────────────────────────────────────────────
  const { invoice } = state;
  const { status, issues } = runBasicValidation(invoice);
  const currency = invoice.details.currency.value;
  const isPdf = invoice.fileType === "application/pdf";

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Review Invoice</h1>
          <p className="mt-0.5 text-sm text-gray-500">
            {invoice.fileName} &mdash; Uploaded{" "}
            {new Date(invoice.uploadedAt).toLocaleString()} &mdash; ID:{" "}
            <span className="font-mono text-xs">{invoice.id}</span>
          </p>
        </div>
        <StatusBadge status={status} />
      </div>

      {/* Safety banner */}
      <div className="rounded-md bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800">
        <strong>Reminder:</strong> This status does <strong>not</strong> authorise
        payment. The clerk must verify all fields against the original invoice.
      </div>

      {/* Two-column layout: original preview | extracted data */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* ── Left: original invoice ── */}
        <div className="space-y-4">
          <Card title="Original Invoice">
            <div className="rounded-md overflow-hidden border border-gray-100 bg-gray-50">
              <p className="px-3 py-2 text-xs text-gray-400 italic border-b border-gray-100">
                {invoice.fileName}
              </p>
              {isPdf ? (
                // PDF preview — note: requires the browser to have a PDF plugin
                // For scanned PDFs the AI processes the image rendition
                <div className="h-[500px] flex flex-col items-center justify-center gap-3 text-gray-400 text-sm p-4 text-center">
                  <div className="text-4xl">📄</div>
                  <p className="font-medium text-gray-600">PDF document</p>
                  <p className="text-xs text-gray-400">
                    PDF preview is not available inline after extraction.
                    <br />
                    Re-upload the file or open it from your downloads folder
                    to verify fields against the original.
                  </p>
                </div>
              ) : (
                // For image files the preview URL is gone (session), show notice
                <div className="h-[500px] flex flex-col items-center justify-center gap-3 text-gray-400 text-sm p-4 text-center">
                  <div className="text-4xl">🖼️</div>
                  <p className="font-medium text-gray-600">Image invoice</p>
                  <p className="text-xs text-gray-400">
                    The original image is no longer in memory.
                    <br />
                    Open the original file from your computer to verify the
                    extracted data.
                  </p>
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* ── Right: extracted data ── */}
        <div className="space-y-4">
          {/* Validation issues */}
          {issues.length > 0 && (
            <Card title={`Validation Issues (${issues.length})`}>
              <div className="space-y-3">
                {issues.map((issue) => (
                  <IssueCard key={issue.id} issue={issue} />
                ))}
              </div>
            </Card>
          )}

          {/* Vendor info */}
          <Card title="Vendor Information">
            <dl className="grid grid-cols-1 gap-y-4 text-sm">
              <FieldRow label="Vendor name" field={invoice.vendor.name} />
              <FieldRow label="Address" field={invoice.vendor.address} />
              <FieldRow label="Tax / VAT ID" field={invoice.vendor.taxId} />
            </dl>
          </Card>

          {/* Invoice details */}
          <Card title="Invoice Details">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
              <FieldRow
                label="Invoice number"
                field={invoice.details.invoiceNumber}
              />
              <FieldRow
                label="Invoice date"
                field={invoice.details.invoiceDate}
              />
              <FieldRow label="Due date" field={invoice.details.dueDate} />
              <FieldRow label="PO number" field={invoice.details.poNumber} />
              <FieldRow label="Currency" field={invoice.details.currency} />
            </dl>
          </Card>

          {/* Line items */}
          {invoice.lineItems.length > 0 && (
            <Card title={`Line Items (${invoice.lineItems.length})`}>
              <div className="overflow-x-auto -mx-5">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-y border-gray-100">
                    <tr>
                      <th className="text-left px-4 py-2 text-xs font-medium text-gray-500">
                        Description
                      </th>
                      <th className="text-right px-4 py-2 text-xs font-medium text-gray-500">
                        Qty
                      </th>
                      <th className="text-right px-4 py-2 text-xs font-medium text-gray-500">
                        Unit price
                      </th>
                      <th className="text-right px-4 py-2 text-xs font-medium text-gray-500">
                        Tax %
                      </th>
                      <th className="text-right px-4 py-2 text-xs font-medium text-gray-500">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {invoice.lineItems.map((item) => (
                      <tr
                        key={item.id}
                        className={
                          item.description.uncertain ||
                          item.quantity.uncertain ||
                          item.unitPrice.uncertain ||
                          item.lineTotal.uncertain
                            ? "bg-amber-50"
                            : ""
                        }
                      >
                        <td className="px-4 py-2 text-gray-700">
                          {item.description.value ?? (
                            <span className="text-red-400 italic">
                              Not found
                            </span>
                          )}
                          {item.description.uncertain && (
                            <span className="ml-1 text-xs text-amber-600">
                              ⚠
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-right text-gray-600">
                          {fmtNumber(item.quantity.value)}
                        </td>
                        <td className="px-4 py-2 text-right text-gray-600">
                          {fmtCurrency(item.unitPrice.value, currency)}
                        </td>
                        <td className="px-4 py-2 text-right text-gray-500">
                          {item.taxRate.value !== null
                            ? `${item.taxRate.value}%`
                            : "—"}
                        </td>
                        <td className="px-4 py-2 text-right font-medium text-gray-900">
                          {fmtCurrency(item.lineTotal.value, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* Financial summary */}
          <Card title="Financial Summary">
            <dl className="space-y-2 text-sm">
              <SummaryRow
                label="Subtotal"
                value={fmtCurrency(invoice.summary.subtotal.value, currency)}
              />
              <SummaryRow
                label="Tax"
                value={fmtCurrency(invoice.summary.taxAmount.value, currency)}
              />
              {(invoice.summary.discount.value ?? 0) > 0 && (
                <SummaryRow
                  label="Discount"
                  value={`−${fmtCurrency(invoice.summary.discount.value, currency)}`}
                />
              )}
              <div className="border-t border-gray-200 pt-2">
                <SummaryRow
                  label="Grand total"
                  value={fmtCurrency(invoice.summary.grandTotal.value, currency)}
                  bold
                />
              </div>
            </dl>
            {invoice.summary.grandTotal.uncertain && (
              <p className="mt-2 text-xs text-amber-600">
                ⚠ Grand total flagged as uncertain.{" "}
                {invoice.summary.grandTotal.note}
              </p>
            )}
          </Card>

          {/* Raw AI notes */}
          {invoice.rawNotes && (
            <Card title="AI Notes">
              <p className="text-sm text-gray-600 italic">{invoice.rawNotes}</p>
            </Card>
          )}

          {/* Review actions */}
          <Card title="Review Action">
            <p className="text-xs text-gray-500 mb-4">
              Confirm you have checked the extracted data against the original
              invoice. These actions do <strong>not</strong> approve or trigger
              payment.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <button className="flex-1 py-2.5 rounded-md bg-green-600 text-white text-sm font-medium hover:bg-green-700 transition-colors">
                Mark as Reviewed
              </button>
              <button className="flex-1 py-2.5 rounded-md border border-red-300 text-red-700 text-sm font-medium hover:bg-red-50 transition-colors">
                Flag for Investigation
              </button>
            </div>
            <p className="mt-3 text-xs text-gray-400">
              Sprint 6 will enable persistent saving and editable fields.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
