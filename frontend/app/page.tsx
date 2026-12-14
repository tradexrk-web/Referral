"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, Sparkles } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { apiRequest, fetchBlob, triggerBlobDownload } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/utils";

const PIE_COLORS = ["#111111", "#dc9f38", "#a96f0a", "#3f3f46", "#10b981", "#ef4444", "#71717a"];

export default function DashboardPage() {
  const router = useRouter();
  const [period, setPeriod] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [direction, setDirection] = useState("all");

  const [summary, setSummary] = useState<any>(null);
  const [charts, setCharts] = useState<any>(null);
  const [recent, setRecent] = useState<any[]>([]);
  const [pendingAgreements, setPendingAgreements] = useState<any[]>([]);
  const [followups, setFollowups] = useState<any[]>([]);
  const [aiSummary, setAiSummary] = useState<string>("");
  const [aiError, setAiError] = useState<string>("");
  const [aiLoading, setAiLoading] = useState(false);

  const buildQuery = () => {
    const params = new URLSearchParams();
    if (period !== "all" && period !== "custom") params.set("period", period);
    if (period === "custom") {
      if (dateFrom) params.set("date_from", dateFrom);
      if (dateTo) params.set("date_to", dateTo);
    }
    if (direction !== "all") params.set("direction", direction);
    const qs = params.toString();
    return qs ? `?${qs}` : "";
  };

  useEffect(() => {
    const qs = buildQuery();
    Promise.all([
      apiRequest(`/dashboard/summary${qs}`),
      apiRequest(`/dashboard/charts${qs}`),
      apiRequest(`/dashboard/recent-referrals${direction !== "all" ? `?direction=${direction}` : ""}`),
      apiRequest(`/dashboard/pending-agreements${direction !== "all" ? `?direction=${direction}` : ""}`),
      apiRequest(`/dashboard/followup-required${direction !== "all" ? `?direction=${direction}` : ""}`),
    ])
      .then(([sum, ch, rec, pagr, fu]) => {
        setSummary(sum);
        setCharts(ch);
        setRecent(rec as any[]);
        setPendingAgreements(pagr as any[]);
        setFollowups(fu as any[]);
      })
      .catch(() => {});
  }, [period, dateFrom, dateTo, direction]);

  const handleDownloadPdf = async () => {
    const blob = await fetchBlob("/reports/referrals/pdf", {
      method: "POST",
      body: JSON.stringify({
        direction: direction !== "all" ? direction : null,
        date_from: period === "custom" && dateFrom ? dateFrom : null,
        date_to: period === "custom" && dateTo ? dateTo : null,
      }),
    });
    triggerBlobDownload(blob, "sandra-rathe-referral-dashboard.pdf");
  };

  const handleGenerateAiSummary = async () => {
    setAiLoading(true);
    setAiError("");
    try {
      const res = await apiRequest<{ available: boolean; content: string; error?: string }>(
        "/ai/management-summary",
        {
          method: "POST",
          body: JSON.stringify({
            period_label: period === "all" ? "All Time" : period,
            direction: direction !== "all" ? direction : null,
          }),
        }
      );
      if (!res.available) {
        setAiError(res.error || "Gemini AI is not configured.");
      } else {
        setAiSummary(res.content);
      }
    } catch (e: any) {
      setAiError(e.message || "AI summary failed");
    } finally {
      setAiLoading(false);
    }
  };

  const kpiCards = summary
    ? [
        { label: "Total Referrals", value: summary.total_referrals, href: "/referrals/inbound" },
        { label: "Inbound Referrals", value: summary.inbound_referrals, href: "/referrals/inbound" },
        { label: "Outbound Referrals", value: summary.outbound_referrals, href: "/referrals/outbound" },
        {
          label: "Agreement Pending",
          value: summary.agreement_pending,
          href: "/referrals/inbound?agreement_status=sent_awaiting_signature",
        },
        {
          label: "Agreement Signed",
          value: summary.agreement_signed,
          href: "/referrals/inbound?agreement_status=fully_signed",
        },
        {
          label: "Active Referrals",
          value: summary.active_referrals,
          href: "/referrals/inbound?referral_status=active",
        },
        {
          label: "Pending Referrals",
          value: summary.pending_referrals,
          href: "/referrals/inbound?referral_status=pending",
        },
        {
          label: "Under Contract",
          value: summary.under_contract,
          href: "/referrals/inbound?referral_status=under_contract",
        },
        {
          label: "Dead / Cancelled",
          value: summary.dead_referrals,
          href: "/referrals/inbound?referral_status=dead",
        },
        {
          label: "Closed Referrals",
          value: summary.closed_referrals,
          href: "/referrals/inbound?referral_status=closed",
        },
      ]
    : [];

  return (
    <AppShell title="Referral Dashboard" breadcrumbs={[{ label: "Dashboard" }]}>
      {/* Filters & Actions Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-700 focus:border-navy-700 focus:outline-none"
          >
            <option value="all">All Time</option>
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="this_month">This Month</option>
            <option value="this_quarter">This Quarter</option>
            <option value="this_year">This Year</option>
            <option value="custom">Custom Date Range</option>
          </select>

          {period === "custom" && (
            <>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
              />
            </>
          )}

          <select
            value={direction}
            onChange={(e) => setDirection(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-700 focus:border-navy-700 focus:outline-none"
          >
            <option value="all">All Directions (Inbound & Outbound)</option>
            <option value="inbound">Inbound Only</option>
            <option value="outbound">Outbound Only</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleGenerateAiSummary}
            disabled={aiLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Sparkles className="h-4 w-4 text-navy-700" />
            {aiLoading ? "Analyzing..." : "AI Summary"}
          </button>
          <button
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-navy-700"
          >
            <Download className="h-4 w-4" />
            Download PDF
          </button>
        </div>
      </div>

      {(aiSummary || aiError) && (
        <div className="mb-6 rounded-xl border border-navy-200 bg-white p-4 shadow-sm">
          <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-navy-900">
            <Sparkles className="h-4 w-4 text-navy-700" />
            Gemini Management Summary
          </div>
          {aiError ? (
            <p className="text-sm text-amber-700">{aiError}</p>
          ) : (
            <MarkdownRenderer content={aiSummary} />
          )}
        </div>
      )}

      {/* 10 KPI Cards */}
      <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {kpiCards.map((kpi) => (
          <button
            key={kpi.label}
            onClick={() => router.push(kpi.href)}
            className="rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-navy-600 hover:shadow"
          >
            <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
            <div className="mt-1.5 text-2xl font-bold text-navy-900">{kpi.value}</div>
          </button>
        ))}
      </div>

      {/* 5 Recharts Visualizations */}
      {charts && (
        <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 text-sm font-semibold text-navy-900">
              1. Inbound vs Outbound Comparison
            </h2>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.direction_comparison}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" fontSize={12} />
                  <YAxis allowDecimals={false} fontSize={12} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#dc9f38" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 text-sm font-semibold text-navy-900">
              2. Referral Status Distribution
            </h2>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts.status_distribution}
                    dataKey="count"
                    nameKey="status"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label
                  >
                    {charts.status_distribution.map((_: any, idx: number) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 text-sm font-semibold text-navy-900">
              3. Monthly Referral Creation Trend
            </h2>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={charts.monthly_trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" fontSize={12} />
                  <YAxis allowDecimals={false} fontSize={12} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="inbound" stroke="#111111" strokeWidth={2.5} />
                  <Line type="monotone" dataKey="outbound" stroke="#dc9f38" strokeWidth={2.5} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-navy-900">
                4. Referral Conversion Funnel
              </h2>
              <span className="rounded-full bg-navy-50 px-2.5 py-0.5 text-xs font-semibold text-navy-800">
                Close Rate: {charts.conversion_rate}%
              </span>
            </div>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.pipeline_conversion}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="stage" fontSize={11} />
                  <YAxis allowDecimals={false} fontSize={12} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#1e3a5f" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
            <h2 className="mb-4 text-sm font-semibold text-navy-900">
              5. Referral Commission Overview ($)
            </h2>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.commission_overview}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="category" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip formatter={(val: any) => formatCurrency(Number(val))} />
                  <Bar dataKey="amount" fill="#111111" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Dashboard Tables */}
      <div className="space-y-6">
        {/* A. Recent Referrals */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-navy-900">Recent Referrals</h2>
            <Link href="/referrals/inbound" className="text-xs font-medium text-navy-700 hover:underline">
              View All
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Referral ID</th>
                  <th className="px-4 py-3">Client Name</th>
                  <th className="px-4 py-3">Outside Agent</th>
                  <th className="px-4 py-3">Brokerage</th>
                  <th className="px-4 py-3">Direction</th>
                  <th className="px-4 py-3">Agreement Status</th>
                  <th className="px-4 py-3">Referral Status</th>
                  <th className="px-4 py-3">Date Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recent.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-6 text-center text-slate-400">
                      No referrals recorded yet.
                    </td>
                  </tr>
                ) : (
                  recent.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-navy-800">
                        <Link href={`/referrals/${r.id}`} className="hover:underline">
                          {r.referral_code}
                        </Link>
                      </td>
                      <td className="px-4 py-3">{r.client_full_name}</td>
                      <td className="px-4 py-3">{r.outside_agent_name}</td>
                      <td className="px-4 py-3 text-slate-600">{r.brokerage_name}</td>
                      <td className="px-4 py-3">
                        <StatusBadge value={r.direction} type="direction" />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={r.agreement_status} type="agreement" />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={r.referral_status} type="referral" />
                      </td>
                      <td className="px-4 py-3 text-slate-500">{formatDate(r.created_at)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* B. Pending Agreements */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-navy-900">Pending Agreements</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Agent</th>
                    <th className="px-4 py-2.5">Client</th>
                    <th className="px-4 py-2.5">Direction</th>
                    <th className="px-4 py-2.5">Days Pending</th>
                    <th className="px-4 py-2.5">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pendingAgreements.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                        No pending agreements.
                      </td>
                    </tr>
                  ) : (
                    pendingAgreements.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-medium">{p.agent_name}</td>
                        <td className="px-4 py-2.5">{p.client_name}</td>
                        <td className="px-4 py-2.5">
                          <StatusBadge value={p.direction} type="direction" />
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-amber-700">
                          {p.days_pending}d
                        </td>
                        <td className="px-4 py-2.5">
                          <Link
                            href={`/referrals/${p.id}`}
                            className="text-xs font-medium text-navy-700 hover:underline"
                          >
                            Open
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* C. Follow-up Required */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-navy-900">Follow-up Required</h2>
              <Link href="/follow-ups" className="text-xs font-medium text-navy-700 hover:underline">
                Follow-up Center
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Client</th>
                    <th className="px-4 py-2.5">Outside Agent</th>
                    <th className="px-4 py-2.5">Next Follow-up</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {followups.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                        No scheduled follow-ups.
                      </td>
                    </tr>
                  ) : (
                    followups.map((f) => (
                      <tr key={f.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-medium text-navy-800">
                          <Link href={`/referrals/${f.id}`} className="hover:underline">
                            {f.client_name}
                          </Link>
                        </td>
                        <td className="px-4 py-2.5">{f.outside_agent_name}</td>
                        <td className="px-4 py-2.5">{formatDate(f.next_followup_date)}</td>
                        <td className="px-4 py-2.5">
                          <StatusBadge value={f.referral_status} type="referral" />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
