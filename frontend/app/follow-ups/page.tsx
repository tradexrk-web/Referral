"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, RefreshCw } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { apiRequest } from "@/lib/api";
import { formatDate, formatLabel } from "@/lib/utils";
import type { ReferralTask } from "@/types/crm";

type Bucket = "due_today" | "overdue" | "upcoming" | "completed";

export default function FollowUpsPage() {
  const [bucket, setBucket] = useState<Bucket>("due_today");
  const [tasks, setTasks] = useState<ReferralTask[]>([]);
  const [running, setRunning] = useState(false);

  const load = () => {
    apiRequest<ReferralTask[]>(`/tasks?bucket=${bucket}`).then(setTasks).catch(() => {});
  };

  useEffect(() => {
    load();
  }, [bucket]);

  const handleRunReminders = async () => {
    setRunning(true);
    try {
      await apiRequest("/tasks/run-reminders", { method: "POST" });
      load();
    } finally {
      setRunning(false);
    }
  };

  const handleComplete = async (id: number) => {
    await apiRequest(`/tasks/${id}/complete`, { method: "PATCH" });
    load();
  };

  const tabs: { key: Bucket; label: string }[] = [
    { key: "due_today", label: "Due Today" },
    { key: "overdue", label: "Overdue" },
    { key: "upcoming", label: "Upcoming" },
    { key: "completed", label: "Completed" },
  ];

  return (
    <AppShell
      title="Follow-up & Reminder Center"
      breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Follow-up Center" }]}
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex gap-2">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setBucket(t.key)}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-medium ${
                bucket === t.key
                  ? "bg-navy-800 text-white"
                  : "border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          onClick={handleRunReminders}
          disabled={running}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-sm font-medium text-navy-800 hover:bg-slate-100"
        >
          <RefreshCw className={`h-4 w-4 ${running ? "animate-spin" : ""}`} />
          Run Reminder Checks
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Task / Reminder</th>
              <th className="px-4 py-3">Referral</th>
              <th className="px-4 py-3">Client / Agent</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Due Date</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {tasks.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  No follow-up tasks in this category.
                </td>
              </tr>
            ) : (
              tasks.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-medium text-navy-900">{t.title}</div>
                    {t.description && (
                      <div className="text-xs text-slate-500">{t.description}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-semibold text-navy-800">
                    <Link href={`/referrals/${t.referral_id}`} className="hover:underline">
                      {t.referral_code}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div>{t.client_full_name}</div>
                    <div>{t.outside_agent_name}</div>
                  </td>
                  <td className="px-4 py-3 text-xs">{formatLabel(t.task_type)}</td>
                  <td className="px-4 py-3">{formatDate(t.due_date)}</td>
                  <td className="px-4 py-3 text-right">
                    {t.status !== "completed" ? (
                      <button
                        onClick={() => handleComplete(t.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Complete
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400">
                        Done {formatDate(t.completed_at)}
                      </span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
