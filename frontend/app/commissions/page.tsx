"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { apiRequest, fetchBlob, triggerBlobDownload } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { ReferralCommission } from "@/types/crm";

export default function CommissionsPage() {
  const [summary, setSummary] = useState<any>(null);
  const [items, setItems] = useState<ReferralCommission[]>([]);
  const [direction, setDirection] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  useEffect(() => {
    apiRequest("/commissions/summary").then(setSummary).catch(() => {});
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (direction) params.set("direction", direction);
    if (statusFilter) params.set("payment_status", statusFilter);
    const qs = params.toString() ? `?${params.toString()}` : "";
    apiRequest<ReferralCommission[]>(`/commissions${qs}`).then(setItems).catch(() => {});
  }, [direction, statusFilter]);

  const handleDownloadPdf = async () => {
    const blob = await fetchBlob("/reports/commissions/pdf", {
      method: "POST",
      body: JSON.stringify({ direction: direction || null }),
    });
    triggerBlobDownload(blob, "referral-commissions-report.pdf");
  };

  return (
    <AppShell
      title="Commission Management"
      breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Commissions" }]}
    >
      {summary && (
        <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-5">
          {[
            { label: "Expected Commission", val: summary.expected_commission },
            { label: "Actual Commission", val: summary.actual_commission },
            { label: "Received / Paid", val: summary.received },
            { label: "Outstanding", val: summary.outstanding },
            { label: "Overdue", val: summary.overdue },
          ].map((c) => (
            <div key={c.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">{c.label}</div>
              <div className="mt-1 text-xl font-bold text-navy-900">{formatCurrency(c.val)}</div>
            </div>
          ))}
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex gap-2">
          <select
            value={direction}
            onChange={(e) => setDirection(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
          >
            <option value="">All Directions</option>
            <option value="inbound">Inbound (Payable)</option>
            <option value="outbound">Outbound (Receivable)</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
          >
            <option value="">All Payment Statuses</option>
            <option value="not_due">Not Due</option>
            <option value="pending">Pending</option>
            <option value="partially_paid">Partially Paid</option>
            <option value="paid">Paid</option>
            <option value="overdue">Overdue</option>
            <option value="waived">Waived</option>
          </select>
        </div>
        <button
          onClick={handleDownloadPdf}
          className="inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-navy-700"
        >
          <Download className="h-4 w-4" />
          Download Commission PDF
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Referral ID</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Client</th>
              <th className="px-4 py-3">Outside Agent / Brokerage</th>
              <th className="px-4 py-3">Expected Fee</th>
              <th className="px-4 py-3">Actual Fee</th>
              <th className="px-4 py-3">Paid</th>
              <th className="px-4 py-3">Outstanding</th>
              <th className="px-4 py-3">Due Date</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-semibold text-navy-800">
                  <Link href={`/referrals/${c.referral_id}?tab=commission`} className="hover:underline">
                    {c.referral_code}
                  </Link>
                </td>
                <td className="px-4 py-3 capitalize">{c.direction_type}</td>
                <td className="px-4 py-3">{c.client_full_name}</td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  <div>{c.outside_agent_name}</div>
                  <div>{c.brokerage_name}</div>
                </td>
                <td className="px-4 py-3">{formatCurrency(c.expected_referral_fee)}</td>
                <td className="px-4 py-3">
                  {c.actual_referral_fee != null ? formatCurrency(c.actual_referral_fee) : "—"}
                </td>
                <td className="px-4 py-3 text-emerald-700 font-medium">
                  {formatCurrency(c.total_paid)}
                </td>
                <td className="px-4 py-3 text-rose-700 font-medium">
                  {formatCurrency(c.outstanding_amount)}
                </td>
                <td className="px-4 py-3">{formatDate(c.payment_due_date)}</td>
                <td className="px-4 py-3">
                  <StatusBadge value={c.payment_status} type="payment" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
