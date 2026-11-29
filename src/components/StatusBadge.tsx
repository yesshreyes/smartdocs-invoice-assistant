import type { InvoiceStatus } from "@/lib/types";

const CONFIG: Record<
  InvoiceStatus,
  { label: string; className: string }
> = {
  ready_for_review: {
    label: "Ready for review",
    className: "bg-green-100 text-green-800",
  },
  needs_attention: {
    label: "Needs attention",
    className: "bg-amber-100 text-amber-800",
  },
  possible_duplicate: {
    label: "Possible duplicate",
    className: "bg-red-100 text-red-800",
  },
  reviewed: {
    label: "Reviewed",
    className: "bg-blue-100 text-blue-800",
  },
  flagged: {
    label: "Flagged",
    className: "bg-gray-100 text-gray-700",
  },
};

interface StatusBadgeProps {
  status: InvoiceStatus;
}

export default function StatusBadge({ status }: StatusBadgeProps) {
  const { label, className } = CONFIG[status];
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${className}`}
    >
      {label}
    </span>
  );
}
