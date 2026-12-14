"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Download,
  Edit,
  Eye,
  Mail,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest, fetchBlob, triggerBlobDownload } from "@/lib/api";
import {
  AGREEMENT_STATUS_OPTIONS,
  REFERRAL_STATUS_OPTIONS,
  formatDate,
} from "@/lib/utils";
import type { PaginatedReferrals, Referral, User } from "@/types/crm";

export function ReferralListView({ direction }: { direction: "inbound" | "outbound" }) {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const [data, setData] = useState<PaginatedReferrals | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [referralStatus, setReferralStatus] = useState(searchParams.get("referral_status") || "");
  const [agreementStatus, setAgreementStatus] = useState(searchParams.get("agreement_status") || "");
  const [assignedUserId, setAssignedUserId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState("created_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      params.set("direction", direction);
      params.set("page", String(page));
      params.set("page_size", "15");
      params.set("sort_by", sortBy);
      params.set("sort_dir", sortDir);
      if (search.trim()) params.set("search", search.trim());
      if (referralStatus) params.set("referral_status", referralStatus);
      if (agreementStatus) params.set("agreement_status", agreementStatus);
      if (assignedUserId) params.set("assigned_user_id", assignedUserId);
      if (dateFrom) params.set("date_from", dateFrom);
      if (dateTo) params.set("date_to", dateTo);

      const res = await apiRequest<PaginatedReferrals>(`/referrals?${params.toString()}`);
      setData(res);
    } catch (e: any) {
      setError(e.message || "Failed to load referrals");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    apiRequest<User[]>("/auth/users").then(setUsers).catch(() => {});
  }, []);

  useEffect(() => {
    loadData();
  }, [direction, page, sortBy, sortDir, referralStatus, agreementStatus, assignedUserId, dateFrom, dateTo]);

  const handleDelete = async (ref: Referral) => {
    if (!confirm(`Delete referral ${ref.referral_code} for ${ref.client_full_name}? This cannot be undone.`)) {
      return;
    }
    try {
      await apiRequest(`/referrals/${ref.id}`, { method: "DELETE" });
      loadData();
    } catch (e: any) {
      alert(e.message || "Delete failed");
    }
  };

  const handleExportPdf = async () => {
    const endpoint = direction === "inbound" ? "/reports/inbound/pdf" : "/reports/outbound/pdf";
    const blob = await fetchBlob(endpoint, {
      method: "POST",
      body: JSON.stringify({
        direction,
        referral_status: referralStatus || null,
        agreement_status: agreementStatus || null,
        date_from: dateFrom || null,
        date_to: dateTo || null,
        assigned_user_id: assignedUserId ? Number(assignedUserId) : null,
      }),
    });
    triggerBlobDownload(blob, `${direction}-referrals-report.pdf`);
  };

  const title = direction === "inbound" ? "Inbound Referrals" : "Outbound Referrals";

  return (
    <AppShell
      title={title}
      breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Referrals" }, { label: title }]}
    >
      {/* Top Toolbar */}
      <div className="mb-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && loadData()}
                placeholder="Search ID, client, agent, brokerage..."
                className="w-64 rounded-lg border border-slate-200 py-1.5 pl-9 pr-3 text-sm focus:border-navy-700 focus:outline-none"
              />
            </div>
            <button
              onClick={() => {
                setPage(1);
                loadData();
              }}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Search
            </button>

            <select
              value={referralStatus}
              onChange={(e) => {
                setPage(1);
                setReferralStatus(e.target.value);
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
            >
              <option value="">All Referral Statuses</option>
              {REFERRAL_STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>

            <select
              value={agreementStatus}
              onChange={(e) => {
                setPage(1);
                setAgreementStatus(e.target.value);
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
            >
              <option value="">All Agreement Statuses</option>
              {AGREEMENT_STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>

            <select
              value={assignedUserId}
              onChange={(e) => {
                setPage(1);
                setAssignedUserId(e.target.value);
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
            >
              <option value="">All Team Members</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
              title="Date From"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
              title="Date To"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              Download PDF
            </button>
            <Link
              href={`/referrals/new?direction=${direction}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-navy-700"
            >
              <Plus className="h-4 w-4" />
              Create Referral
            </Link>
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th
                  className="cursor-pointer px-4 py-3 hover:text-navy-900"
                  onClick={() => {
                    setSortBy("referral_code");
                    setSortDir(sortDir === "asc" ? "desc" : "asc");
                  }}
                >
                  Referral ID
                </th>
                <th
                  className="cursor-pointer px-4 py-3 hover:text-navy-900"
                  onClick={() => {
                    setSortBy("referral_date");
                    setSortDir(sortDir === "asc" ? "desc" : "asc");
                  }}
                >
                  {direction === "inbound" ? "Date Received" : "Date Sent"}
                </th>
                <th className="px-4 py-3">Client Name</th>
                <th className="px-4 py-3">Outside Agent</th>
                <th className="px-4 py-3">Brokerage</th>
                {direction === "outbound" && <th className="px-4 py-3">Destination</th>}
                <th className="px-4 py-3">Agent Email</th>
                <th className="px-4 py-3">Ref %</th>
                <th className="px-4 py-3">Agreement Status</th>
                <th className="px-4 py-3">Referral Status</th>
                <th className="px-4 py-3">Expected Closing</th>
                <th className="px-4 py-3">Assigned To</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={13} className="px-4 py-8 text-center text-slate-400">
                    Loading referrals...
                  </td>
                </tr>
              ) : !data || data.items.length === 0 ? (
                <tr>
                  <td colSpan={13} className="px-4 py-8 text-center text-slate-400">
                    No {direction} referrals found.
                  </td>
                </tr>
              ) : (
                data.items.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-navy-800 whitespace-nowrap">
                      <Link href={`/referrals/${r.id}`} className="hover:underline">
                        {r.referral_code}
                      </Link>
                      {r.is_draft && (
                        <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800">
                          DRAFT
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatDate(r.referral_date)}</td>
                    <td className="px-4 py-3 font-medium">{r.client_full_name}</td>
                    <td className="px-4 py-3">{r.outside_agent?.full_name || "—"}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {r.outside_agent?.brokerage_name || "—"}
                    </td>
                    {direction === "outbound" && (
                      <td className="px-4 py-3 text-slate-600">
                        {[r.target_city, r.target_state].filter(Boolean).join(", ") || "—"}
                      </td>
                    )}
                    <td className="px-4 py-3 text-slate-600">{r.outside_agent?.email || "—"}</td>
                    <td className="px-4 py-3">{r.referral_percentage}%</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={r.agreement_status} type="agreement" />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={r.referral_status} type="referral" />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatDate(r.expected_closing_date)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{r.assigned_user_name || "—"}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/referrals/${r.id}`}
                          title="View Details"
                          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-navy-800"
                        >
                          <Eye className="h-4 w-4" />
                        </Link>
                        <Link
                          href={`/referrals/${r.id}/edit`}
                          title="Edit"
                          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-navy-800"
                        >
                          <Edit className="h-4 w-4" />
                        </Link>
                        <Link
                          href={`/referrals/${r.id}?tab=emails`}
                          title="Send Email"
                          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-navy-800"
                        >
                          <Mail className="h-4 w-4" />
                        </Link>
                        {(user?.role === "admin" || user?.role === "manager") && (
                          <button
                            onClick={() => handleDelete(r)}
                            title="Delete"
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {data && data.total_pages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
            <span>
              Showing page {data.page} of {data.total_pages} ({data.total} total)
            </span>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
                className="rounded border border-slate-200 px-2.5 py-1 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                disabled={page >= data.total_pages}
                onClick={() => setPage(page + 1)}
                className="rounded border border-slate-200 px-2.5 py-1 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
