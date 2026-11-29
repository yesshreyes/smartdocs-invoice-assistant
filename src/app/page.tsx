import Link from "next/link";
import StatusBadge from "@/components/StatusBadge";
import Card from "@/components/Card";
import type { InvoiceStatus } from "@/lib/types";

// PLACEHOLDER DATA — replaced with live storage data in Sprint 6
const PLACEHOLDER_STATS = {
  total: 12,
  needsAttention: 3,
  possibleDuplicates: 1,
};

type RecentInvoice = {
  id: string;
  vendor: string;
  invoiceNumber: string;
  date: string;
  amount: string;
  status: InvoiceStatus;
};

const PLACEHOLDER_RECENT: RecentInvoice[] = [
  {
    id: "1",
    vendor: "Acme Supplies Ltd",
    invoiceNumber: "INV-2026-104",
    date: "2026-11-25",
    amount: "£2,340.00",
    status: "needs_attention",
  },
  {
    id: "2",
    vendor: "City Printers",
    invoiceNumber: "INV-00892",
    date: "2026-11-24",
    amount: "£540.00",
    status: "possible_duplicate",
  },
  {
    id: "3",
    vendor: "Office Essentials",
    invoiceNumber: "PO-7721",
    date: "2026-11-23",
    amount: "£1,890.00",
    status: "ready_for_review",
  },
  {
    id: "4",
    vendor: "Green Energy Co.",
    invoiceNumber: "GE-2026-55",
    date: "2026-11-20",
    amount: "£6,120.00",
    status: "reviewed",
  },
  {
    id: "5",
    vendor: "TechServ UK",
    invoiceNumber: "TS-10044",
    date: "2026-11-18",
    amount: "£3,200.00",
    status: "reviewed",
  },
];

export default function DashboardPage() {
  return (
    <div className="space-y-8">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Invoice Dashboard
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Review and validate supplier invoices before payment processing.
          </p>
        </div>
        <Link
          href="/upload"
          className="inline-flex items-center justify-center px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors whitespace-nowrap"
        >
          + Upload Invoice
        </Link>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <div className="text-3xl font-bold text-gray-900">
            {PLACEHOLDER_STATS.total}
          </div>
          <div className="mt-1 text-sm text-gray-500">Total processed</div>
        </Card>
        <Card>
          <div className="text-3xl font-bold text-amber-600">
            {PLACEHOLDER_STATS.needsAttention}
          </div>
          <div className="mt-1 text-sm text-gray-500">Needs attention</div>
        </Card>
        <Card>
          <div className="text-3xl font-bold text-red-600">
            {PLACEHOLDER_STATS.possibleDuplicates}
          </div>
          <div className="mt-1 text-sm text-gray-500">Possible duplicates</div>
        </Card>
      </div>

      {/* Safety notice */}
      <div className="rounded-md bg-blue-50 border border-blue-200 px-4 py-3 text-sm text-blue-800">
        <strong>Important:</strong> Review statuses shown here do{" "}
        <strong>not</strong> authorise payment. All invoices must be verified
        against the original document before any payment decision is made.
      </div>

      {/* Recent invoices table */}
      <Card title="Recent Invoices">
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
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide hidden md:table-cell">
                  Date
                </th>
                <th className="text-right px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide hidden md:table-cell">
                  Amount
                </th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">
                  Status
                </th>
                <th className="px-5 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {PLACEHOLDER_RECENT.map((inv) => (
                <tr key={inv.id} className="hover:bg-gray-50">
                  <td className="px-5 py-3 font-medium text-gray-900 max-w-[140px] truncate">
                    {inv.vendor}
                  </td>
                  <td className="px-5 py-3 text-gray-600 font-mono text-xs">
                    {inv.invoiceNumber}
                  </td>
                  <td className="px-5 py-3 text-gray-600 hidden md:table-cell">
                    {inv.date}
                  </td>
                  <td className="px-5 py-3 text-gray-700 text-right font-medium hidden md:table-cell">
                    {inv.amount}
                  </td>
                  <td className="px-5 py-3">
                    <StatusBadge status={inv.status} />
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Link
                      href={`/review/${inv.id}`}
                      className="text-blue-600 hover:underline text-xs font-medium"
                    >
                      Review →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="px-5 py-3 border-t border-gray-100">
            <Link
              href="/history"
              className="text-sm text-blue-600 hover:underline"
            >
              View all invoices →
            </Link>
          </div>
        </div>
      </Card>
    </div>
  );
}
