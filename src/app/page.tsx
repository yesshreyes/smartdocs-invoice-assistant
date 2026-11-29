"use client";

/**
 * src/app/page.tsx — Dashboard (Sprint 6: live from localStorage)
 *
 * Reads real stored invoices. Falls back to empty state when none exist.
 * "Clear all data" button lets the clerk reset the history.
 */

import { useState, useEffect } from "react";
import Link from "next/link";
import StatusBadge from "@/components/StatusBadge";
import Card from "@/components/Card";
import { getAllInvoices, getDashboardStats, clearAllInvoices, type FullStoredInvoice } from "@/lib/storage";

export default function DashboardPage() {
  const [invoices, setInvoices] = useState<FullStoredInvoice[]>([]);
  const [stats, setStats] = useState({ total: 0, needsAttention: 0, possibleDuplicates: 0 });
  const [clearing, setClearing] = useState(false);

  function reload() {
    setInvoices(getAllInvoices());
    setStats(getDashboardStats());
  }

  useEffect(() => { reload(); }, []);

  function handleClearAll() {
    if (!confirm("Clear all invoice history from your browser? This cannot be undone.")) return;
    setClearing(true);
    clearAllInvoices();
    reload();
    setClearing(false);
  }

  const recent = invoices.slice(0, 5);

  return (
    <div className="space-y-8">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Invoice Dashboard</h1>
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
          <div className="text-3xl font-bold text-gray-900">{stats.total}</div>
          <div className="mt-1 text-sm text-gray-500">Total processed</div>
        </Card>
        <Card>
          <div className="text-3xl font-bold text-amber-600">{stats.needsAttention}</div>
          <div className="mt-1 text-sm text-gray-500">Needs attention</div>
        </Card>
        <Card>
          <div className="text-3xl font-bold text-red-600">{stats.possibleDuplicates}</div>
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
      {invoices.length === 0 ? (
        <Card title="Recent Invoices">
          <div className="py-12 text-center text-gray-400 space-y-3">
            <div className="text-4xl">📭</div>
            <p className="text-sm font-medium">No invoices yet</p>
            <p className="text-xs">Upload your first invoice to get started.</p>
            <Link href="/upload" className="inline-flex mt-2 px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors">
              Upload Invoice
            </Link>
          </div>
        </Card>
      ) : (
        <Card title="Recent Invoices">
          <div className="overflow-x-auto -mx-5 -mb-5">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-y border-gray-100">
                <tr>
                  <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Vendor</th>
                  <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Invoice No.</th>
                  <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide hidden md:table-cell">Date</th>
                  <th className="text-right px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide hidden md:table-cell">Amount</th>
                  <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Status</th>
                  <th className="px-5 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {recent.map((inv) => {
                  const vendor = inv.corrections.vendorName ?? inv.extracted.vendor.name.value ?? "—";
                  const invNum = inv.corrections.invoiceNumber ?? inv.extracted.details.invoiceNumber.value ?? "—";
                  const date = inv.corrections.invoiceDate ?? inv.extracted.details.invoiceDate.value ?? "—";
                  const total = inv.corrections.grandTotal ?? inv.extracted.summary.grandTotal.value;
                  const currency = inv.corrections.currency ?? inv.extracted.details.currency.value ?? "";
                  const amount = total !== null ? formatAmount(total, currency) : "—";

                  return (
                    <tr key={inv.id} className="hover:bg-gray-50">
                      <td className="px-5 py-3 font-medium text-gray-900 max-w-[140px] truncate" title={vendor}>{vendor}</td>
                      <td className="px-5 py-3 text-gray-600 font-mono text-xs">{invNum}</td>
                      <td className="px-5 py-3 text-gray-600 hidden md:table-cell">{date}</td>
                      <td className="px-5 py-3 text-gray-700 text-right font-medium hidden md:table-cell">{amount}</td>
                      <td className="px-5 py-3"><StatusBadge status={inv.status} /></td>
                      <td className="px-5 py-3 text-right">
                        <Link href={`/review/${inv.id}`} className="text-blue-600 hover:underline text-xs font-medium">
                          Review →
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="px-5 py-3 border-t border-gray-100 flex items-center justify-between">
              <Link href="/history" className="text-sm text-blue-600 hover:underline">
                View all invoices →
              </Link>
              {invoices.length > 0 && (
                <button
                  onClick={handleClearAll}
                  disabled={clearing}
                  className="text-xs text-gray-400 hover:text-red-600 hover:underline disabled:opacity-40"
                >
                  Clear all data
                </button>
              )}
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}

function formatAmount(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency: currency || "GBP" }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}
