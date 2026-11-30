"use client";

/**
 * src/app/review/[id]/page.tsx
 *
 * Review page — Sprint 6 complete version.
 *
 * Data sources (in priority order):
 *   1. localStorage  (FullStoredInvoice — survives tab close)
 *   2. sessionStorage (ExtractedInvoice  — set by upload page, same tab only)
 *   3. Not found screen
 *
 * Features in this sprint:
 *   - Editable fields (vendor, invoice details, financial summary)
 *   - Corrections tracked separately from AI extraction ("Manually corrected")
 *   - Re-runs full validation after every edit
 *   - Duplicate detection against all stored invoices
 *   - Working "Mark as Reviewed" and "Flag for Investigation" buttons
 *   - Original image preview (restored from localStorage base64)
 *   - "Delete this record" option
 */

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import Card from "@/components/Card";
import StatusBadge from "@/components/StatusBadge";
import { runAllValidations } from "@/lib/validation";
import {
  getInvoice,
  saveInvoice,
  updateInvoiceStatus,
  updateCorrections,
  getPreview,
  getFilePreviewBlob,
  getAllInvoices,
  deleteInvoice,
  type FullStoredInvoice,
  type InvoiceCorrections,
} from "@/lib/storage";
import type {
  ExtractedInvoice,
  ExtractedField,
  ValidationIssue,
  InvoiceStatus,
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

// ── Sub-components ────────────────────────────────────────────────────────────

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

/**
 * An editable field row.
 * Shows AI value; clerk can override it. Tracks correction state.
 */
function EditableField({
  label,
  field,
  corrected,
  onSave,
  type = "text",
}: {
  label: string;
  field: ExtractedField<string | number>;
  corrected?: string | number;
  onSave: (value: string) => void;
  type?: "text" | "number";
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  const hasCorrection = corrected !== undefined && corrected !== null;
  const displayValue = hasCorrection ? String(corrected) : (field.value !== null ? String(field.value) : null);

  function startEdit() {
    setDraft(displayValue ?? "");
    setEditing(true);
  }

  function commit() {
    onSave(draft);
    setEditing(false);
  }

  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-gray-500 font-medium">{label}</dt>
      {editing ? (
        <div className="flex items-center gap-2">
          <input
            type={type}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEditing(false); }}
            className="flex-1 text-sm border border-blue-400 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-200"
            autoFocus
          />
          <button onClick={commit} className="text-xs text-blue-600 font-medium hover:underline">Save</button>
          <button onClick={() => setEditing(false)} className="text-xs text-gray-400 hover:underline">Cancel</button>
        </div>
      ) : (
        <dd className="text-gray-900 flex items-center gap-1.5 flex-wrap group">
          <span>
            {displayValue ?? <span className="text-red-500 italic text-sm">Not found</span>}
          </span>
          {field.uncertain && !hasCorrection && (
            <span className="text-xs bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded" title={field.note ?? undefined}>
              ⚠ Uncertain
            </span>
          )}
          {hasCorrection && (
            <span className="text-xs bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded">
              ✏ Corrected
            </span>
          )}
          <button
            onClick={startEdit}
            className="text-xs text-gray-400 hover:text-blue-600 opacity-0 group-hover:opacity-100 transition-opacity ml-auto"
            title="Edit this field"
          >
            Edit
          </button>
        </dd>
      )}
      {hasCorrection && (
        <p className="text-xs text-gray-400">
          AI extracted: <span className="font-mono">{field.value !== null ? String(field.value) : "—"}</span>
          {field.note && ` · ${field.note}`}
        </p>
      )}
      {!hasCorrection && field.note && (
        <p className="text-xs text-gray-400 italic">{field.note}</p>
      )}
    </div>
  );
}

function SummaryRow({ label, value, bold = false }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? "font-semibold text-gray-900" : "text-gray-700"}`}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

// ── Page state types ──────────────────────────────────────────────────────────

type PageState =
  | { phase: "loading" }
  | { phase: "not_found" }
  | { phase: "ready"; record: FullStoredInvoice; previewUrl: string | null };

// ── Page component ────────────────────────────────────────────────────────────

export default function ReviewPage() {
  const params = useParams();
  const router = useRouter();
  const id = typeof params.id === "string" ? params.id : params.id?.[0] ?? "";

  const [pageState, setPageState] = useState<PageState>({ phase: "loading" });
  const [actionMsg, setActionMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // ── Load invoice ──────────────────────────────────────────────────────────
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    async function load() {
      if (!id) {
        setPageState({ phase: "not_found" });
        return;
      }

      // 1. Try localStorage (persistent)
      let record = getInvoice(id);

      // 2. Fall back to sessionStorage (same-tab, freshly extracted)
      if (!record) {
        const raw = sessionStorage.getItem(`invoice:${id}`);
        if (raw) {
          try {
            const extracted = JSON.parse(raw) as ExtractedInvoice;
            const allStored = getAllInvoices();
            const { status, issues } = runAllValidations(extracted, allStored);
            saveInvoice(extracted, status, issues);
            record = getInvoice(id);
          } catch {
            // Fall through
          }
        }
      }

      if (!record) {
        if (active) setPageState({ phase: "not_found" });
        return;
      }

      // 3. Load preview from IndexedDB (PDF or image) or legacy localStorage
      let preview: string | null = getPreview(id);
      if (!preview) {
        const blob = await getFilePreviewBlob(id);
        if (blob && active) {
          objectUrl = URL.createObjectURL(blob);
          preview = objectUrl;
        }
      }

      if (active) {
        setPageState({ phase: "ready", record, previewUrl: preview });
      }
    }

    void load();

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id]);

  // ── Re-validate after a correction ───────────────────────────────────────
  const revalidate = useCallback((record: FullStoredInvoice) => {
    // Build a corrected view of the invoice for validation
    const corrected = applyCorrections(record.extracted, record.corrections);
    const allStored = getAllInvoices().filter((i) => i.id !== record.id);
    const { status, issues } = runAllValidations(corrected, allStored);

    updateInvoiceStatus(id, status);
    // Reload from storage
    const updated = getInvoice(id);
    if (updated) {
      setPageState((prev) =>
        prev.phase === "ready"
          ? { ...prev, record: { ...updated, status, validation: { status, issues } } }
          : prev
      );
    }
  }, [id]);

  // ── Correction handler ────────────────────────────────────────────────────
  function handleCorrection(field: keyof InvoiceCorrections, raw: string) {
    if (pageState.phase !== "ready") return;
    const numericFields: (keyof InvoiceCorrections)[] = ["subtotal", "taxAmount", "discount", "grandTotal"];
    const value = numericFields.includes(field) ? parseFloat(raw) : raw;
    if (numericFields.includes(field) && isNaN(value as number)) return;

    const patch: InvoiceCorrections = { [field]: value };
    updateCorrections(id, patch);
    const updated = getInvoice(id);
    if (updated) {
      setPageState((prev) => prev.phase === "ready" ? { ...prev, record: updated } : prev);
      revalidate(updated);
    }
  }

  // ── Review actions ────────────────────────────────────────────────────────
  function handleReviewAction(status: InvoiceStatus) {
    updateInvoiceStatus(id, status);
    const updated = getInvoice(id);
    if (updated) {
      setPageState((prev) => prev.phase === "ready" ? { ...prev, record: updated } : prev);
      setActionMsg({
        type: "success",
        text: status === "reviewed"
          ? "Invoice marked as reviewed. This does not authorise payment."
          : "Invoice flagged for investigation.",
      });
      setTimeout(() => setActionMsg(null), 5000);
    }
  }

  function handleDelete() {
    if (!confirm("Delete this invoice record from your local history? This cannot be undone.")) return;
    setDeleting(true);
    deleteInvoice(id);
    router.push("/history");
  }

  // ── Render: loading ───────────────────────────────────────────────────────
  if (pageState.phase === "loading") {
    return (
      <div className="flex items-center justify-center py-24 text-gray-400">
        <span className="inline-block w-6 h-6 border-2 border-blue-400 border-t-transparent rounded-full animate-spin mr-3" />
        Loading invoice…
      </div>
    );
  }

  // ── Render: not found ─────────────────────────────────────────────────────
  if (pageState.phase === "not_found") {
    return (
      <div className="max-w-md mx-auto py-24 text-center space-y-4">
        <div className="text-5xl">🔍</div>
        <h1 className="text-xl font-semibold text-gray-900">Invoice not found</h1>
        <p className="text-sm text-gray-500">
          This invoice record does not exist in your local history. It may
          have been cleared, or the link is incorrect.
        </p>
        <Link href="/upload" className="inline-flex items-center px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors">
          Upload a new invoice
        </Link>
      </div>
    );
  }

  // ── Render: ready ─────────────────────────────────────────────────────────
  const { record, previewUrl } = pageState;
  const { extracted, corrections, status } = record;

  // Build corrected invoice for display
  const correctedInvoice = applyCorrections(extracted, corrections);
  const allStored = getAllInvoices().filter((i) => i.id !== id);
  const { issues } = runAllValidations(correctedInvoice, allStored);

  const currency = corrections.currency ?? extracted.details.currency.value;
  const isPdf = extracted.fileType === "application/pdf";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Review Invoice</h1>
          <p className="mt-0.5 text-sm text-gray-500">
            {extracted.fileName} &mdash; Uploaded{" "}
            {new Date(extracted.uploadedAt).toLocaleString()} &mdash; ID:{" "}
            <span className="font-mono text-xs">{extracted.id}</span>
          </p>
        </div>
        <StatusBadge status={status} />
      </div>

      {/* Safety banner */}
      <div className="rounded-md bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800">
        <strong>Reminder:</strong> This status does <strong>not</strong> authorise
        payment. The clerk must verify all fields against the original invoice.
      </div>

      {/* Action feedback */}
      {actionMsg && (
        <div className={`rounded-md px-4 py-3 text-sm ${actionMsg.type === "success" ? "bg-green-50 border border-green-200 text-green-800" : "bg-red-50 border border-red-200 text-red-800"}`}>
          {actionMsg.text}
        </div>
      )}

      {/* Two-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* ── Left: Original invoice preview ── */}
        <div className="space-y-4">
          <Card title="Original Invoice">
            <div className="rounded-md overflow-hidden border border-gray-100 bg-gray-50">
              <p className="px-3 py-2 text-xs text-gray-400 italic border-b border-gray-100">
                {extracted.fileName}
              </p>
              {previewUrl && !isPdf ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewUrl}
                  alt="Original invoice"
                  className="w-full max-h-[600px] object-contain p-2"
                />
              ) : previewUrl && isPdf ? (
                <embed
                  src={previewUrl}
                  type="application/pdf"
                  className="w-full h-[600px]"
                  title="Original invoice PDF preview"
                />
              ) : isPdf ? (
                <div className="h-[500px] flex flex-col items-center justify-center gap-3 text-gray-400 text-sm p-4 text-center">
                  <div className="text-4xl">📄</div>
                  <p className="font-medium text-gray-600">PDF document</p>
                  <p className="text-xs text-gray-400">
                    Preview not available for this earlier upload. Re-upload to view inline.
                  </p>
                </div>
              ) : (
                <div className="h-[500px] flex flex-col items-center justify-center gap-3 text-gray-400 text-sm p-4 text-center">
                  <div className="text-4xl">🖼️</div>
                  <p className="text-xs text-gray-400">
                    Preview not available. Open the original file to verify.
                  </p>
                </div>
              )}
            </div>
          </Card>

          {/* Review status banner if already actioned */}
          {(status === "reviewed" || status === "flagged") && record.reviewedAt && (
            <div className={`rounded-md px-4 py-3 text-sm ${status === "reviewed" ? "bg-green-50 border border-green-200 text-green-700" : "bg-red-50 border border-red-200 text-red-700"}`}>
              <strong>{status === "reviewed" ? "✓ Marked as reviewed" : "⚑ Flagged for investigation"}</strong>
              {" "}on {new Date(record.reviewedAt).toLocaleString()}
            </div>
          )}

          {/* Delete */}
          <div className="text-right">
            <button
              onClick={handleDelete}
              disabled={deleting}
              className="text-xs text-gray-400 hover:text-red-600 hover:underline disabled:opacity-40"
            >
              Delete this record
            </button>
          </div>
        </div>

        {/* ── Right: Extracted data ── */}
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

          {/* Vendor */}
          <Card title="Vendor Information">
            <dl className="grid grid-cols-1 gap-y-4 text-sm">
              <EditableField
                label="Vendor name"
                field={extracted.vendor.name as ExtractedField<string | number>}
                corrected={corrections.vendorName}
                onSave={(v) => handleCorrection("vendorName", v)}
              />
              <EditableField
                label="Address"
                field={extracted.vendor.address as ExtractedField<string | number>}
                corrected={corrections.vendorAddress}
                onSave={(v) => handleCorrection("vendorAddress", v)}
              />
              <EditableField
                label="Tax / VAT ID"
                field={extracted.vendor.taxId as ExtractedField<string | number>}
                corrected={corrections.vendorTaxId}
                onSave={(v) => handleCorrection("vendorTaxId", v)}
              />
            </dl>
          </Card>

          {/* Invoice details */}
          <Card title="Invoice Details">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
              <EditableField
                label="Invoice number"
                field={extracted.details.invoiceNumber as ExtractedField<string | number>}
                corrected={corrections.invoiceNumber}
                onSave={(v) => handleCorrection("invoiceNumber", v)}
              />
              <EditableField
                label="Invoice date"
                field={extracted.details.invoiceDate as ExtractedField<string | number>}
                corrected={corrections.invoiceDate}
                onSave={(v) => handleCorrection("invoiceDate", v)}
              />
              <EditableField
                label="Due date"
                field={extracted.details.dueDate as ExtractedField<string | number>}
                corrected={corrections.dueDate}
                onSave={(v) => handleCorrection("dueDate", v)}
              />
              <div className="flex flex-col gap-0.5">
                <dt className="text-xs text-gray-500 font-medium">PO number</dt>
                <dd className="text-gray-900 text-sm">
                  {extracted.details.poNumber.value ?? <span className="text-gray-400 italic">Not found</span>}
                </dd>
              </div>
              <EditableField
                label="Currency"
                field={extracted.details.currency as ExtractedField<string | number>}
                corrected={corrections.currency}
                onSave={(v) => handleCorrection("currency", v)}
              />
            </dl>
          </Card>

          {/* Line items — read-only (editable line items in future sprint) */}
          {extracted.lineItems.length > 0 && (
            <Card title={`Line Items (${extracted.lineItems.length})`}>
              <div className="overflow-x-auto -mx-5">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-y border-gray-100">
                    <tr>
                      <th className="text-left px-4 py-2 text-xs font-medium text-gray-500">Description</th>
                      <th className="text-right px-4 py-2 text-xs font-medium text-gray-500">Qty</th>
                      <th className="text-right px-4 py-2 text-xs font-medium text-gray-500">Unit price</th>
                      <th className="text-right px-4 py-2 text-xs font-medium text-gray-500">Tax %</th>
                      <th className="text-right px-4 py-2 text-xs font-medium text-gray-500">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {extracted.lineItems.map((item) => (
                      <tr key={item.id} className={item.description.uncertain || item.lineTotal.uncertain ? "bg-amber-50" : ""}>
                        <td className="px-4 py-2 text-gray-700">
                          {item.description.value ?? <span className="text-red-400 italic">Not found</span>}
                          {item.description.uncertain && <span className="ml-1 text-xs text-amber-600">⚠</span>}
                        </td>
                        <td className="px-4 py-2 text-right text-gray-600">
                          {item.quantity.value ?? "—"}
                        </td>
                        <td className="px-4 py-2 text-right text-gray-600">
                          {fmtCurrency(item.unitPrice.value, currency)}
                        </td>
                        <td className="px-4 py-2 text-right text-gray-500">
                          {item.taxRate.value !== null ? `${item.taxRate.value}%` : "—"}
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
              <EditableField
                label="Subtotal"
                field={extracted.summary.subtotal as ExtractedField<string | number>}
                corrected={corrections.subtotal}
                onSave={(v) => handleCorrection("subtotal", v)}
                type="number"
              />
              <EditableField
                label="Tax"
                field={extracted.summary.taxAmount as ExtractedField<string | number>}
                corrected={corrections.taxAmount}
                onSave={(v) => handleCorrection("taxAmount", v)}
                type="number"
              />
              {((corrections.discount ?? extracted.summary.discount.value ?? 0) > 0) && (
                <EditableField
                  label="Discount"
                  field={extracted.summary.discount as ExtractedField<string | number>}
                  corrected={corrections.discount}
                  onSave={(v) => handleCorrection("discount", v)}
                  type="number"
                />
              )}
              <div className="border-t border-gray-200 pt-2">
                <EditableField
                  label="Grand total"
                  field={extracted.summary.grandTotal as ExtractedField<string | number>}
                  corrected={corrections.grandTotal}
                  onSave={(v) => handleCorrection("grandTotal", v)}
                  type="number"
                />
              </div>
            </dl>
            <p className="mt-3 text-xs text-gray-400">
              Hover a field and click <strong>Edit</strong> to correct it. Corrections are saved to your browser and re-validated automatically.
            </p>
          </Card>

          {/* AI Notes */}
          {extracted.rawNotes && (
            <Card title="AI Notes">
              <p className="text-sm text-gray-600 italic">{extracted.rawNotes}</p>
            </Card>
          )}

          {/* Review actions */}
          <Card title="Review Action">
            <p className="text-xs text-gray-500 mb-4">
              Confirm you have checked the extracted data against the original invoice.
              These actions do <strong>not</strong> approve or trigger payment.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={() => handleReviewAction("reviewed")}
                disabled={status === "reviewed"}
                className="flex-1 py-2.5 rounded-md bg-green-600 text-white text-sm font-medium hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {status === "reviewed" ? "✓ Marked as Reviewed" : "Mark as Reviewed"}
              </button>
              <button
                onClick={() => handleReviewAction("flagged")}
                disabled={status === "flagged"}
                className="flex-1 py-2.5 rounded-md border border-red-300 text-red-700 text-sm font-medium hover:bg-red-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {status === "flagged" ? "⚑ Flagged" : "Flag for Investigation"}
              </button>
            </div>
          </Card>

        </div>
      </div>
    </div>
  );
}

// ── Helper: apply corrections to extracted invoice ────────────────────────────

/**
 * Returns a new ExtractedInvoice with clerk corrections applied.
 * The original `extracted` object is never mutated.
 * Used for re-running validation against corrected values.
 */
function applyCorrections(
  extracted: ExtractedInvoice,
  corrections: InvoiceCorrections
): ExtractedInvoice {
  return {
    ...extracted,
    vendor: {
      ...extracted.vendor,
      name: corrections.vendorName !== undefined
        ? { ...extracted.vendor.name, value: corrections.vendorName, uncertain: false }
        : extracted.vendor.name,
      address: corrections.vendorAddress !== undefined
        ? { ...extracted.vendor.address, value: corrections.vendorAddress, uncertain: false }
        : extracted.vendor.address,
      taxId: corrections.vendorTaxId !== undefined
        ? { ...extracted.vendor.taxId, value: corrections.vendorTaxId, uncertain: false }
        : extracted.vendor.taxId,
    },
    details: {
      ...extracted.details,
      invoiceNumber: corrections.invoiceNumber !== undefined
        ? { ...extracted.details.invoiceNumber, value: corrections.invoiceNumber, uncertain: false }
        : extracted.details.invoiceNumber,
      invoiceDate: corrections.invoiceDate !== undefined
        ? { ...extracted.details.invoiceDate, value: corrections.invoiceDate, uncertain: false }
        : extracted.details.invoiceDate,
      dueDate: corrections.dueDate !== undefined
        ? { ...extracted.details.dueDate, value: corrections.dueDate, uncertain: false }
        : extracted.details.dueDate,
      currency: corrections.currency !== undefined
        ? { ...extracted.details.currency, value: corrections.currency, uncertain: false }
        : extracted.details.currency,
    },
    summary: {
      ...extracted.summary,
      subtotal: corrections.subtotal !== undefined
        ? { ...extracted.summary.subtotal, value: corrections.subtotal, uncertain: false }
        : extracted.summary.subtotal,
      taxAmount: corrections.taxAmount !== undefined
        ? { ...extracted.summary.taxAmount, value: corrections.taxAmount, uncertain: false }
        : extracted.summary.taxAmount,
      discount: corrections.discount !== undefined
        ? { ...extracted.summary.discount, value: corrections.discount, uncertain: false }
        : extracted.summary.discount,
      grandTotal: corrections.grandTotal !== undefined
        ? { ...extracted.summary.grandTotal, value: corrections.grandTotal, uncertain: false }
        : extracted.summary.grandTotal,
    },
  };
}
