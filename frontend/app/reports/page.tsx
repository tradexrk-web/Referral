"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  DollarSign,
  Download,
  Eye,
  FileBarChart2,
  FileText,
  SlidersHorizontal,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { apiRequest, fetchBlob, triggerBlobDownload } from "@/lib/api";
import { AGREEMENT_STATUS_OPTIONS, REFERRAL_STATUS_OPTIONS } from "@/lib/utils";
import type { OutsideAgent, User } from "@/types/crm";

type ReportType = "complete" | "inbound" | "outbound" | "commissions";

const REPORT_CARDS: {
  id: ReportType;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: "complete",
    title: "Complete Referral Summary",
    subtitle: "Full portfolio KPIs, status breakdown, and inbound + outbound deal table.",
    icon: FileBarChart2,
  },
  {
    id: "inbound",
    title: "Inbound Referrals Report",
    subtitle: "Referrals received by Sandra Rathe Team from outside agents.",
    icon: ArrowDownLeft,
  },
  {
    id: "outbound",
    title: "Outbound Referrals Report",
    subtitle: "Clients referred by Sandra Rathe Team to external partner agents.",
    icon: ArrowUpRight,
  },
  {
    id: "commissions",
    title: "Commission & Payouts Report",
    subtitle: "Expected vs. actual fees, received payments, and outstanding balances.",
    icon: DollarSign,
  },
];

export default function ReportsPage() {
  const [reportType, setReportType] = useState<ReportType>("complete");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [referralStatus, setReferralStatus] = useState("");
  const [agreementStatus, setAgreementStatus] = useState("");
  const [outsideAgentId, setOutsideAgentId] = useState("");
  const [brokerage, setBrokerage] = useState("");
  const [assignedUserId, setAssignedUserId] = useState("");

  const [agents, setAgents] = useState<OutsideAgent[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    apiRequest<OutsideAgent[]>("/agents").then(setAgents).catch(() => {});
    apiRequest<User[]>("/auth/users").then(setUsers).catch(() => {});
  }, []);

  const applyQuickRange = (preset: "this_month" | "this_quarter" | "this_year" | "clear") => {
    const now = new Date();
    const toIso = (d: Date) => d.toISOString().slice(0, 10);
    if (preset === "clear") {
      setDateFrom("");
      setDateTo("");
      return;
    }
    setDateTo(toIso(now));
    if (preset === "this_month") {
      setDateFrom(toIso(new Date(now.getFullYear(), now.getMonth(), 1)));
    } else if (preset === "this_quarter") {
      const qm = Math.floor(now.getMonth() / 3) * 3;
      setDateFrom(toIso(new Date(now.getFullYear(), qm, 1)));
    } else if (preset === "this_year") {
      setDateFrom(toIso(new Date(now.getFullYear(), 0, 1)));
    }
  };

  const generateReport = async (inline: boolean) => {
    setGenerating(true);
    try {
      const endpointMap = {
        complete: "/reports/referrals/pdf",
        inbound: "/reports/inbound/pdf",
        outbound: "/reports/outbound/pdf",
        commissions: "/reports/commissions/pdf",
      };
      const blob = await fetchBlob(`${endpointMap[reportType]}?inline=${inline}`, {
        method: "POST",
        body: JSON.stringify({
          direction: reportType === "inbound" ? "inbound" : reportType === "outbound" ? "outbound" : null,
          date_from: dateFrom || null,
          date_to: dateTo || null,
          referral_status: referralStatus || null,
          agreement_status: agreementStatus || null,
          outside_agent_id: outsideAgentId ? Number(outsideAgentId) : null,
          brokerage_name: brokerage || null,
          assigned_user_id: assignedUserId ? Number(assignedUserId) : null,
        }),
      });
      if (inline) {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(URL.createObjectURL(blob));
      } else {
        triggerBlobDownload(blob, `sandra-rathe-${reportType}-report.pdf`);
      }
    } finally {
      setGenerating(false);
    }
  };

  return (
    <AppShell
      title="Executive Reports Studio"
      breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Reports" }]}
    >
      {/* Report Type Selector Cards */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {REPORT_CARDS.map((card) => {
          const Icon = card.icon;
          const active = reportType === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setReportType(card.id)}
              className={`group rounded-xl border p-4 text-left transition-all ${
                active
                  ? "border-gold-500 bg-[#111111] text-white shadow-md"
                  : "border-zinc-200 bg-white text-[#111111] hover:border-gold-400 hover:shadow-sm"
              }`}
            >
              <div className="mb-2.5 flex items-center justify-between">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                    active ? "bg-gold-500 text-[#111111]" : "bg-gold-50 text-gold-700"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                {active && (
                  <span className="rounded-full bg-gold-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-gold-400">
                    Selected
                  </span>
                )}
              </div>
              <div className="font-serif text-sm font-semibold">{card.title}</div>
              <p className={`mt-1 text-xs leading-relaxed ${active ? "text-zinc-300" : "text-zinc-500"}`}>
                {card.subtitle}
              </p>
            </button>
          );
        })}
      </div>

      {/* Main Split Studio: Filters + Live Inline Preview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Filter Controls */}
        <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm lg:col-span-5">
          <div className="mb-4 flex items-center justify-between border-b border-zinc-100 pb-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-gold-600" />
              <h2 className="font-serif text-base font-semibold text-[#111111]">
                Report Parameters & Filters
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                applyQuickRange("clear");
                setReferralStatus("");
                setAgreementStatus("");
                setOutsideAgentId("");
                setBrokerage("");
                setAssignedUserId("");
              }}
              className="text-xs font-medium text-gold-700 hover:underline"
            >
              Reset All
            </button>
          </div>

          <div className="space-y-4 text-sm">
            {/* Quick Date Presets */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-zinc-500">
                Quick Date Presets
              </label>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { key: "this_month", label: "This Month" },
                  { key: "this_quarter", label: "This Quarter" },
                  { key: "this_year", label: "This Year" },
                  { key: "clear", label: "All Time" },
                ].map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => applyQuickRange(p.key as any)}
                    className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:border-gold-400 hover:bg-gold-50"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-600">Date From</label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-gold-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-600">Date To</label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-gold-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-600">
                  Referral Status
                </label>
                <select
                  value={referralStatus}
                  onChange={(e) => setReferralStatus(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-gold-500 focus:outline-none"
                >
                  <option value="">All Statuses</option>
                  {REFERRAL_STATUS_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-600">
                  Agreement Status
                </label>
                <select
                  value={agreementStatus}
                  onChange={(e) => setAgreementStatus(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-gold-500 focus:outline-none"
                >
                  <option value="">All Agreements</option>
                  {AGREEMENT_STATUS_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-600">Outside Agent</label>
              <select
                value={outsideAgentId}
                onChange={(e) => setOutsideAgentId(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-gold-500 focus:outline-none"
              >
                <option value="">All Outside Agents</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.full_name} ({a.brokerage_name})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-600">
                  Assigned Member
                </label>
                <select
                  value={assignedUserId}
                  onChange={(e) => setAssignedUserId(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-gold-500 focus:outline-none"
                >
                  <option value="">All Members</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-600">
                  Brokerage Contains
                </label>
                <input
                  type="text"
                  value={brokerage}
                  onChange={(e) => setBrokerage(e.target.value)}
                  placeholder="e.g. Coastal Realty"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-gold-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-3 pt-3 border-t border-zinc-100">
              <button
                type="button"
                disabled={generating}
                onClick={() => generateReport(true)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#111111] hover:border-gold-500 hover:bg-gold-50"
              >
                <Eye className="h-4 w-4 text-gold-600" />
                {generating ? "Generating..." : "Preview Live PDF"}
              </button>
              <button
                type="button"
                disabled={generating}
                onClick={() => generateReport(false)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#111111] px-4 py-2.5 text-sm font-semibold text-white hover:bg-gold-600"
              >
                <Download className="h-4 w-4 text-gold-400" />
                Download PDF
              </button>
            </div>
          </div>
        </div>

        {/* Right: Embedded Live PDF Preview */}
        <div className="flex flex-col rounded-xl border border-zinc-200 bg-white shadow-sm lg:col-span-7 min-h-[600px]">
          <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-gold-600" />
              <span className="font-serif text-sm font-semibold text-[#111111]">
                Live Document Preview
              </span>
            </div>
            {previewUrl && (
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                Ready
              </span>
            )}
          </div>

          <div className="flex flex-1 items-center justify-center bg-zinc-50/70 p-4">
            {previewUrl ? (
              <iframe
                src={previewUrl}
                className="h-[560px] w-full rounded-lg border border-zinc-200 bg-white shadow-sm"
              />
            ) : (
              <div className="max-w-sm text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gold-50 text-gold-600">
                  <FileBarChart2 className="h-6 w-6" />
                </div>
                <h3 className="font-serif text-base font-semibold text-[#111111]">
                  Executive PDF Preview
                </h3>
                <p className="mt-1 text-xs text-zinc-500">
                  Select a report type and filters on the left, then click{" "}
                  <strong>Preview Live PDF</strong> to inspect the formatted report before
                  downloading.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
