import Card from "@/components/Card";
import StatusBadge from "@/components/StatusBadge";
import type { InvoiceStatus } from "@/lib/types";

interface ReviewPageProps {
  params: Promise<{ id: string }>;
}

// PLACEHOLDER DATA — replaced with live extracted data in Sprint 4–6
const PLACEHOLDER_INVOICE = {
  vendor: {
    name: "Acme Supplies Ltd",
    address: "12 Commerce Way, London, EC1A 1AA",
    taxId: "GB 123 456 789",
  },
  details: {
    invoiceNumber: "INV-2026-104",
    invoiceDate: "2026-11-25",
    dueDate: "2026-12-25",
    poNumber: "PO-9901",
    currency: "GBP",
  },
  lineItems: [
    {
      id: "1",
      description: "Office chairs (ergonomic)",
      qty: 10,
      unitPrice: 180.0,
      taxRate: 20,
      lineTotal: 1800.0,
    },
    {
      id: "2",
      description: "Delivery and installation",
      qty: 1,
      unitPrice: 150.0,
      taxRate: 20,
      lineTotal: 150.0,
    },
  ],
  summary: {
    subtotal: 1950.0,
    tax: 390.0,
    discount: 0,
    grandTotal: 2340.0,
  },
  status: "needs_attention" as InvoiceStatus,
};

const PLACEHOLDER_WARNINGS = [
  {
    id: "w1",
    type: "mismatch" as const,
    title: "Total mismatch",
    detail:
      "Extracted subtotal: £1,950.00 + tax £390.00 = £2,340.00. Extracted grand total: £2,340.00. ✓ Totals reconcile. (Flagged due to low-confidence vendor address.)",
  },
  {
    id: "w2",
    type: "uncertainty" as const,
    title: "Uncertain field — Vendor address",
    detail:
      'AI flagged the vendor address as difficult to read. Please verify against the original invoice: "12 Commerce Way, London, EC1A 1AA".',
  },
];

function fmt(n: number, currency = "GBP") {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency,
  }).format(n);
}

export default async function ReviewPage({ params }: ReviewPageProps) {
  const { id } = await params;
  const inv = PLACEHOLDER_INVOICE;

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Review Invoice</h1>
          <p className="mt-0.5 text-sm text-gray-500">
            ID: <span className="font-mono">{id}</span> &mdash; Verify the
            extracted data against the original before taking action.
          </p>
        </div>
        <StatusBadge status={inv.status} />
      </div>

      {/* Safety banner */}
      <div className="rounded-md bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800">
        <strong>Reminder:</strong> This status does <strong>not</strong>{" "}
        authorise payment. The clerk must verify all fields against the original
        invoice.
      </div>

      {/* Two-column layout: preview | extracted data */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* ── Left: Original invoice preview ── */}
        <div className="space-y-4">
          <Card title="Original Invoice">
            <div className="rounded-md border border-gray-100 bg-gray-50 h-[480px] flex items-center justify-center text-gray-400 text-sm">
              {/* Sprint 3 / 4: replace with <embed> for PDF or <img> for images */}
              <div className="text-center space-y-2">
                <div className="text-4xl">📄</div>
                <p>Invoice preview</p>
                <p className="text-xs">(populated after file upload in Sprint 3)</p>
              </div>
            </div>
          </Card>
        </div>

        {/* ── Right: Extracted data ── */}
        <div className="space-y-4">
          {/* Validation warnings */}
          {PLACEHOLDER_WARNINGS.length > 0 && (
            <Card title="Validation Warnings">
              <div className="space-y-3">
                {PLACEHOLDER_WARNINGS.map((w) => (
                  <div
                    key={w.id}
                    className={`rounded-md px-4 py-3 text-sm ${
                      w.type === "mismatch"
                        ? "bg-red-50 border border-red-200 text-red-800"
                        : "bg-amber-50 border border-amber-200 text-amber-800"
                    }`}
                  >
                    <p className="font-semibold">{w.title}</p>
                    <p className="mt-0.5 text-xs">{w.detail}</p>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Vendor info */}
          <Card title="Vendor Information">
            <dl className="grid grid-cols-1 gap-y-3 text-sm">
              <FieldRow label="Vendor name" value={inv.vendor.name} uncertain />
              <FieldRow label="Address" value={inv.vendor.address} uncertain />
              <FieldRow label="Tax / VAT ID" value={inv.vendor.taxId} />
            </dl>
          </Card>

          {/* Invoice details */}
          <Card title="Invoice Details">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
              <FieldRow
                label="Invoice number"
                value={inv.details.invoiceNumber}
              />
              <FieldRow
                label="Invoice date"
                value={inv.details.invoiceDate}
              />
              <FieldRow label="Due date" value={inv.details.dueDate} />
              <FieldRow label="PO number" value={inv.details.poNumber} />
              <FieldRow label="Currency" value={inv.details.currency} />
            </dl>
          </Card>

          {/* Line items */}
          <Card title="Line Items">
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
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {inv.lineItems.map((li) => (
                    <tr key={li.id}>
                      <td className="px-4 py-2 text-gray-700">
                        {li.description}
                      </td>
                      <td className="px-4 py-2 text-right text-gray-600">
                        {li.qty}
                      </td>
                      <td className="px-4 py-2 text-right text-gray-600">
                        {fmt(li.unitPrice)}
                      </td>
                      <td className="px-4 py-2 text-right font-medium text-gray-900">
                        {fmt(li.lineTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Financial summary */}
          <Card title="Financial Summary">
            <dl className="space-y-2 text-sm">
              <SummaryRow
                label="Subtotal"
                value={fmt(inv.summary.subtotal)}
              />
              <SummaryRow label="Tax (20%)" value={fmt(inv.summary.tax)} />
              {inv.summary.discount > 0 && (
                <SummaryRow
                  label="Discount"
                  value={`−${fmt(inv.summary.discount)}`}
                />
              )}
              <div className="border-t border-gray-200 pt-2">
                <SummaryRow
                  label="Grand total"
                  value={fmt(inv.summary.grandTotal)}
                  bold
                />
              </div>
            </dl>
          </Card>

          {/* Review actions */}
          <Card title="Review Action">
            <p className="text-xs text-gray-500 mb-4">
              Confirm you have checked the extracted data against the original
              invoice. These actions do not approve or trigger payment.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <button className="flex-1 py-2.5 rounded-md bg-green-600 text-white text-sm font-medium hover:bg-green-700 transition-colors">
                Mark as Reviewed
              </button>
              <button className="flex-1 py-2.5 rounded-md border border-red-300 text-red-700 text-sm font-medium hover:bg-red-50 transition-colors">
                Flag for Investigation
              </button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

// ── Helper sub-components ─────────────────────────────────────────────────────

function FieldRow({
  label,
  value,
  uncertain = false,
}: {
  label: string;
  value: string;
  uncertain?: boolean;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-gray-500 font-medium">{label}</dt>
      <dd className="text-gray-900 flex items-center gap-1.5">
        {value}
        {uncertain && (
          <span
            className="text-xs bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded"
            title="AI flagged this field as uncertain — verify against original"
          >
            ⚠ Uncertain
          </span>
        )}
      </dd>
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
    <div className={`flex justify-between ${bold ? "font-semibold text-gray-900" : "text-gray-700"}`}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
