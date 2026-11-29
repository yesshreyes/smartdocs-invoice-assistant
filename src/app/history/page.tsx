import Link from "next/link";
import StatusBadge from "@/components/StatusBadge";
import Card from "@/components/Card";
import type { InvoiceStatus } from "@/lib/types";

// PLACEHOLDER DATA — replaced with live storage data in Sprint 6
type HistoryRecord = {
  id: string;
  vendor: string;
  invoiceNumber: string;
  date: string;
  amount: string;
  status: InvoiceStatus;
  uploadedAt: string;
};

const PLACEHOLDER_HISTORY: HistoryRecord[] = [
  {
    id: "1",
    vendor: "Acme Supplies Ltd",
    invoiceNumber: "INV-2026-104",
    date: "2026-11-25",
    amount: "£2,340.00",
    status: "needs_attention",
    uploadedAt: "2026-11-25",
  },
  {
    id: "2",
    vendor: "City Printers",
    invoiceNumber: "INV-00892",
    date: "2026-11-24",
    amount: "£540.00",
    status: "possible_duplicate",
    uploadedAt: "2026-11-24",
  },
  {
    id: "3",
    vendor: "Office Essentials",
    invoiceNumber: "PO-7721",
    date: "2026-11-23",
    amount: "£1,890.00",
    status: "ready_for_review",
    uploadedAt: "2026-11-23",
  },
  {
    id: "4",
    vendor: "Green Energy Co.",
    invoiceNumber: "GE-2026-55",
    date: "2026-11-20",
    amount: "£6,120.00",
    status: "reviewed",
    uploadedAt: "2026-11-21",
  },
  {
    id: "5",
    vendor: "TechServ UK",
    invoiceNumber: "TS-10044",
    date: "2026-11-18",
    amount: "£3,200.00",
    status: "reviewed",
    uploadedAt: "2026-11-19",
  },
  {
    id: "6",
    vendor: "BuildRight Ltd",
    invoiceNumber: "BR-9922",
    date: "2026-11-15",
    amount: "£14,500.00",
    status: "flagged",
    uploadedAt: "2026-11-16",
  },
  {
    id: "7",
    vendor: "Metro Catering",
    invoiceNumber: "MC-0441",
    date: "2026-11-10",
    amount: "£780.00",
    status: "reviewed",
    uploadedAt: "2026-11-11",
  },
];

const STATUS_COUNTS = PLACEHOLDER_HISTORY.reduce<
  Record<string, number>
>((acc, r) => {
  acc[r.status] = (acc[r.status] ?? 0) + 1;
  return acc;
}, {});

export default function HistoryPage() {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Invoice History</h1>
          <p className="mt-1 text-sm text-gray-500">
            {PLACEHOLDER_HISTORY.length} invoices processed &mdash; stored
            locally in your browser.
          </p>
        </div>
        <Link
          href="/upload"
          className="inline-flex items-center justify-center px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors whitespace-nowrap"
        >
          + Upload Invoice
        </Link>
      </div>

      {/* Quick filter counts */}
      <div className="flex flex-wrap gap-2 text-sm">
        {Object.entries(STATUS_COUNTS).map(([status, count]) => (
          <span
            key={status}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-gray-200 text-gray-600 text-xs"
          >
            <StatusBadge status={status as InvoiceStatus} />
            <span className="font-medium">{count}</span>
          </span>
        ))}
      </div>

      {/* Table */}
      <Card>
        <div className="overflow-x-auto -mx-5 -mb-5">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-y border-gray-100">
              <tr>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">
                  Vendor
                </th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">
                  Invoice No.
                </th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide hidden sm:table-cell">
                  Invoice Date
                </th>
                <th className="text-right px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide hidden md:table-cell">
                  Amount
                </th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide hidden lg:table-cell">
                  Uploaded
                </th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">
                  Status
                </th>
                <th className="px-5 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {PLACEHOLDER_HISTORY.map((rec) => (
                <tr key={rec.id} className="hover:bg-gray-50">
                  <td className="px-5 py-3 font-medium text-gray-900 max-w-[140px] truncate">
                    {rec.vendor}
                  </td>
                  <td className="px-5 py-3 text-gray-600 font-mono text-xs">
                    {rec.invoiceNumber}
                  </td>
                  <td className="px-5 py-3 text-gray-600 hidden sm:table-cell">
                    {rec.date}
                  </td>
                  <td className="px-5 py-3 text-right font-medium text-gray-700 hidden md:table-cell">
                    {rec.amount}
                  </td>
                  <td className="px-5 py-3 text-gray-500 hidden lg:table-cell">
                    {rec.uploadedAt}
                  </td>
                  <td className="px-5 py-3">
                    <StatusBadge status={rec.status} />
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Link
                      href={`/review/${rec.id}`}
                      className="text-blue-600 hover:underline text-xs font-medium"
                    >
                      Review →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Notice */}
      <p className="text-xs text-gray-400">
        Invoice history is stored locally in your browser. Clearing browser
        data will remove all records.
      </p>
    </div>
  );
}
