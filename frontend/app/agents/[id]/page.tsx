"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { apiRequest } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { OutsideAgent, Referral } from "@/types/crm";

export default function AgentDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const [agent, setAgent] = useState<OutsideAgent | null>(null);
  const [referrals, setReferrals] = useState<Referral[]>([]);

  useEffect(() => {
    apiRequest<{ agent: OutsideAgent; referrals: Referral[] }>(`/agents/${id}`)
      .then((res) => {
        setAgent(res.agent);
        setReferrals(res.referrals);
      })
      .catch(() => {});
  }, [id]);

  return (
    <AppShell
      title={agent ? agent.full_name : "Outside Agent"}
      breadcrumbs={[
        { label: "Dashboard", href: "/" },
        { label: "Outside Agents", href: "/agents" },
        { label: agent?.full_name || "Details" },
      ]}
    >
      {agent && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-5">
            <div className="md:col-span-2">
              <div className="text-lg font-bold text-navy-900">{agent.full_name}</div>
              <div className="text-sm text-slate-600">{agent.brokerage_name}</div>
              <div className="mt-2 text-xs text-slate-500">
                {agent.email || "—"} • {agent.phone || "—"}
              </div>
              <div className="text-xs text-slate-500">
                {[agent.city, agent.state, agent.zip_code].filter(Boolean).join(", ")}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 text-center">
              <div className="text-xs text-slate-500">Inbound Received</div>
              <div className="text-xl font-bold text-navy-900">{agent.inbound_count}</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 text-center">
              <div className="text-xs text-slate-500">Outbound Sent</div>
              <div className="text-xl font-bold text-navy-900">{agent.outbound_count}</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 text-center">
              <div className="text-xs text-slate-500">Closed / Active</div>
              <div className="text-xl font-bold text-emerald-700">
                {agent.closed_count} / {agent.active_count}
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-3.5 text-sm font-semibold text-navy-900">
              Associated Referrals ({referrals.length})
            </div>
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Referral ID</th>
                  <th className="px-4 py-3">Direction</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Agreement</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Est. Fee</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {referrals.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-navy-800">
                      <Link href={`/referrals/${r.id}`} className="hover:underline">
                        {r.referral_code}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={r.direction} type="direction" />
                    </td>
                    <td className="px-4 py-3">{r.client_full_name}</td>
                    <td className="px-4 py-3">{formatDate(r.referral_date)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={r.agreement_status} type="agreement" />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={r.referral_status} type="referral" />
                    </td>
                    <td className="px-4 py-3">{formatCurrency(r.estimated_referral_fee)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AppShell>
  );
}
