import React from "react";
import { cn, formatLabel } from "@/lib/utils";

const REFERRAL_COLORS: Record<string, string> = {
  new: "bg-sky-50 text-sky-700 border-sky-200",
  pending: "bg-amber-50 text-amber-700 border-amber-200",
  active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  under_contract: "bg-indigo-50 text-indigo-700 border-indigo-200",
  closed: "bg-slate-800 text-white border-slate-800",
  dead: "bg-rose-50 text-rose-700 border-rose-200",
  cancelled: "bg-slate-100 text-slate-600 border-slate-300",
};

const AGREEMENT_COLORS: Record<string, string> = {
  not_sent: "bg-slate-100 text-slate-600 border-slate-200",
  draft: "bg-slate-100 text-slate-700 border-slate-300",
  sent_awaiting_signature: "bg-amber-50 text-amber-700 border-amber-200",
  partially_signed: "bg-blue-50 text-blue-700 border-blue-200",
  fully_signed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  declined: "bg-rose-50 text-rose-700 border-rose-200",
  expired: "bg-orange-50 text-orange-700 border-orange-200",
};

const PAYMENT_COLORS: Record<string, string> = {
  not_due: "bg-slate-100 text-slate-600 border-slate-200",
  pending: "bg-amber-50 text-amber-700 border-amber-200",
  partially_paid: "bg-blue-50 text-blue-700 border-blue-200",
  paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
  overdue: "bg-rose-50 text-rose-700 border-rose-200",
  waived: "bg-slate-100 text-slate-500 border-slate-200",
};

export function StatusBadge({
  value,
  type = "referral",
  className,
}: {
  value: string;
  type?: "referral" | "agreement" | "payment" | "direction";
  className?: string;
}) {
  let color = "bg-slate-100 text-slate-700 border-slate-200";
  if (type === "referral") color = REFERRAL_COLORS[value] || color;
  else if (type === "agreement") color = AGREEMENT_COLORS[value] || color;
  else if (type === "payment") color = PAYMENT_COLORS[value] || color;
  else if (type === "direction") {
    color =
      value === "inbound"
        ? "bg-navy-50 text-navy-800 border-navy-200"
        : "bg-teal-50 text-teal-800 border-teal-200";
  }

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        color,
        className
      )}
    >
      {formatLabel(value)}
    </span>
  );
}
