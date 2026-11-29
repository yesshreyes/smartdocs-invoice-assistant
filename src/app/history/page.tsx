"use client";

/**
 * src/app/history/page.tsx — Invoice History (Sprint 6: live from localStorage)
 */

import { useState, useEffect } from "react";
import Link from "next/link";
import StatusBadge from "@/components/StatusBadge";
import Card from "@/components/Card";
import { getAllInvoices, clearAllInvoices, type FullStoredInvoice } from "@/lib/storage";
import type { InvoiceStatus } from "@/lib/types";

export default function HistoryPage() {
  const [invoices, setInvoices] = useState<FullStoredInvoice[]>([]);
  const [filter, setFilter] = useState<InvoiceStatus | "all">("all");
  const [clearing, setClearing] = useState(false);

  function reload() {
    setInvoices(getAllInvoices());
  }

  useEffect(() => { reload(); }, []);

  function handleClearAll() {
    if (!confirm("Clear all invoice history from your browser? This cannot be undone.")) return;
    setClearing(true);
    clearAllInvoices();
    reload();
    setClearing(false);
  }

  const filtered = filter === "all" ? invoices : invoices.filter((i) => i.status === filter);

  // Count per status for the filter pills
  const counts = invoices.reduce<Record<string, number>>((acc, inv) => {
    acc[inv.status] = (acc[inv.status] ?? 0) + 1;
    return acc;
  }, {});

  const STATUS_LABELS: Record<InvoiceStatus, string> = {
    ready_for_review: "Ready for review",
    needs_attention: "Needs attention",
    possible_duplicate: "Possible duplicate",
    reviewed: "Reviewed",
    flagged: "Flagged",
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Invoice History</h1>
          <p className="mt-1 text-sm text-gray-500">
            {invoices.length} invoice{invoices.length !== 1 ? "s" : ""} stored locally in your browser.
          </p>
        </div>
        <Link
          href="/upload"
          className="inline-flex items-center justify-center px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors whitespace-nowrap"
        >
          + Upload Invoice
        </Link>
      </div>

      {/* Filter pills */}
      {invoices.length > 0 && (
        <div className="flex flex-wrap gap-2 text-sm">
          <button
            onClick={() => setFilter("all")}
            className={`px-3 py-1 rounded-full text-xs border transition-colors ${filter === "all" ? "bg-gray-800 text-white border-gray-800" : "bg-white border-gray-200 text-gray-600 hover:border-gray-400"}`}
          >
            All ({invoices.length})
          </button>
          {(Object.entries(counts) as [InvoiceStatus, number][]).map(([status, count]) => (
            <button
              key={status}
              onClick={() => setFilter(status)}
              className={`px-3 py-1 rounded-full text-xs border transition-colors ${filter === status ? "bg-gray-800 text-white border-gray-800" : "bg-white border-gray-200 text-gray-600 hover:border-gray-400"}`}
            >
              {STATUS_LABELS[status]} ({count})
            </button>
          ))}
        </div>
      )}

      {/* Table */}
      {invoices.length === 0 ? (
        <Card>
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
        <Card>
          <div className="overflow-x-auto -mx-5 -mb-5">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-y border-gray-100">
                <tr>
                  <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Vendor</th>
                  <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Invoice No.</th>
                  <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide hidden sm:table-cell">Invoice Date</th>
                  <th className="text-right px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide hidden md:table-cell">Amount</th>
                  <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide hidden lg:table-cell">Uploaded</th>
                  <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Status</th>
                  <th className="px-5 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map((inv) => {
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
                      <td className="px-5 py-3 text-gray-600 hidden sm:table-cell">{date}</td>
                      <td className="px-5 py-3 text-right font-medium text-gray-700 hidden md:table-cell">{amount}</td>
                      <td className="px-5 py-3 text-gray-500 text-xs hidden lg:table-cell">
                        {new Date(inv.uploadedAt).toLocaleDateString()}
                      </td>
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
              <p className="text-xs text-gray-400">
                Stored locally in your browser. Clearing browser data will remove all records.
              </p>
              <button
                onClick={handleClearAll}
                disabled={clearing}
                className="text-xs text-gray-400 hover:text-red-600 hover:underline disabled:opacity-40"
              >
                Clear all data
              </button>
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
