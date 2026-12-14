"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Modal } from "@/components/ui/Modal";
import { apiRequest } from "@/lib/api";
import type { OutsideAgent } from "@/types/crm";

export default function AgentsPage() {
  const [agents, setAgents] = useState<OutsideAgent[]>([]);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    full_name: "",
    phone: "",
    email: "",
    brokerage_name: "",
    city: "",
    state: "",
    zip_code: "",
    notes: "",
  });
  const [err, setErr] = useState("");

  const load = () => {
    const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
    apiRequest<OutsideAgent[]>(`/agents${qs}`).then(setAgents).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    try {
      await apiRequest("/agents", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          email: form.email || null,
          phone: form.phone || null,
        }),
      });
      setModalOpen(false);
      setForm({
        full_name: "",
        phone: "",
        email: "",
        brokerage_name: "",
        city: "",
        state: "",
        zip_code: "",
        notes: "",
      });
      load();
    } catch (e: any) {
      setErr(e.message || "Failed to add agent");
    }
  };

  return (
    <AppShell
      title="Outside Agent Directory"
      breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Outside Agents" }]}
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && load()}
              placeholder="Search agent, brokerage, city..."
              className="w-64 rounded-lg border border-slate-200 py-1.5 pl-9 pr-3 text-sm"
            />
          </div>
          <button
            onClick={load}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium"
          >
            Search
          </button>
        </div>

        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-navy-700"
        >
          <Plus className="h-4 w-4" />
          Add Outside Agent
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Agent Name</th>
                <th className="px-4 py-3">Brokerage</th>
                <th className="px-4 py-3">Email / Phone</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3 text-center">Received (In)</th>
                <th className="px-4 py-3 text-center">Sent (Out)</th>
                <th className="px-4 py-3 text-center">Active</th>
                <th className="px-4 py-3 text-center">Closed</th>
                <th className="px-4 py-3 text-center">Dead</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {agents.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    No outside agents found.
                  </td>
                </tr>
              ) : (
                agents.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-navy-800">
                      <Link href={`/agents/${a.id}`} className="hover:underline">
                        {a.full_name}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{a.brokerage_name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>{a.email || "—"}</div>
                      <div>{a.phone || ""}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {[a.city, a.state].filter(Boolean).join(", ") || "—"}
                    </td>
                    <td className="px-4 py-3 text-center font-medium">{a.inbound_count}</td>
                    <td className="px-4 py-3 text-center font-medium">{a.outbound_count}</td>
                    <td className="px-4 py-3 text-center text-emerald-700 font-medium">
                      {a.active_count}
                    </td>
                    <td className="px-4 py-3 text-center font-medium">{a.closed_count}</td>
                    <td className="px-4 py-3 text-center text-rose-600">{a.dead_count}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Outside Agent">
        <form onSubmit={handleCreate} className="space-y-3 text-sm">
          {err && (
            <div className="rounded bg-rose-50 p-2 text-xs text-rose-700">{err}</div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="mb-1 block text-xs font-semibold">Full Name *</label>
              <input
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div className="col-span-2">
              <label className="mb-1 block text-xs font-semibold">Brokerage Name *</label>
              <input
                required
                value={form.brokerage_name}
                onChange={(e) => setForm({ ...form, brokerage_name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Phone</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">City</label>
              <input
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">State</label>
              <input
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 px-3 py-1.5"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-navy-800 px-4 py-1.5 font-semibold text-white"
            >
              Save Agent
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
