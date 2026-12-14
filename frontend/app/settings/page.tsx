"use client";

import React, { useEffect, useState } from "react";
import { Database, Save, Send, Upload, UserPlus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest, fetchBlob, triggerBlobDownload } from "@/lib/api";
import type { User } from "@/types/crm";

export default function SettingsPage() {
  const { user } = useAuth();
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [users, setUsers] = useState<User[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserName, setNewUserName] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [newUserRole, setNewUserRole] = useState("agent");

  const load = () => {
    apiRequest<Record<string, string>>("/settings").then(setSettings).catch(() => {});
    apiRequest<User[]>("/auth/users").then(setUsers).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const setField = (key: string, val: string) => {
    setSettings((prev) => ({ ...prev, [key]: val }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    try {
      await apiRequest("/settings", {
        method: "PUT",
        body: JSON.stringify({ settings }),
      });
      setMsg("Settings saved successfully.");
    } catch (e: any) {
      setErr(e.message || "Failed to save settings");
    }
  };

  const handleLogoUpload = async (file: File | null) => {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    try {
      await apiRequest("/settings/logo", { method: "POST", body: fd });
      setMsg("Company logo uploaded.");
    } catch (e: any) {
      setErr(e.message || "Logo upload failed");
    }
  };

  const handleTestSmtp = async () => {
    setMsg("");
    setErr("");
    try {
      const res = await apiRequest<{ message: string }>("/settings/test-smtp", { method: "POST" });
      setMsg(res.message);
    } catch (e: any) {
      setErr(e.message || "SMTP test failed");
    }
  };

  const handleBackup = async () => {
    const blob = await fetchBlob("/settings/backup", { method: "POST" });
    triggerBlobDownload(blob, `referral_crm_backup_${new Date().toISOString().slice(0, 10)}.db`);
  };

  const handleSeedDemo = async () => {
    const res = await apiRequest<{ message: string }>("/settings/seed-demo", { method: "POST" });
    setMsg(res.message);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    try {
      await apiRequest("/auth/users", {
        method: "POST",
        body: JSON.stringify({
          email: newUserEmail,
          full_name: newUserName,
          password: newUserPassword,
          role: newUserRole,
        }),
      });
      setNewUserEmail("");
      setNewUserName("");
      setNewUserPassword("");
      setMsg("Team user created.");
      load();
    } catch (e: any) {
      setErr(e.message || "Failed to create user");
    }
  };

  const inputCls = "w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm";
  const labelCls = "mb-1 block text-xs font-semibold text-slate-600";

  return (
    <AppShell
      title="System Settings"
      breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Settings" }]}
    >
      {msg && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {msg}
        </div>
      )}
      {err && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {err}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Branding */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-navy-900">
            Company Branding & Preferences
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className={labelCls}>Company Name</label>
              <input
                value={settings.company_name || ""}
                onChange={(e) => setField("company_name", e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Company Email</label>
              <input
                value={settings.company_email || ""}
                onChange={(e) => setField("company_email", e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Company Phone</label>
              <input
                value={settings.company_phone || ""}
                onChange={(e) => setField("company_phone", e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Referral ID Prefix</label>
              <input
                value={settings.referral_id_prefix || "REF"}
                onChange={(e) => setField("referral_id_prefix", e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Application Timezone</label>
              <input
                value={settings.timezone || "America/New_York"}
                onChange={(e) => setField("timezone", e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Company Logo (for PDF Reports)</label>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-600">
                <Upload className="h-4 w-4" />
                Upload PNG / JPG
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={(e) => handleLogoUpload(e.target.files?.[0] || null)}
                />
              </label>
            </div>
          </div>
        </div>

        {/* SMTP & Gemini */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-navy-900">
                Email SMTP Configuration
              </h2>
              <button
                type="button"
                onClick={handleTestSmtp}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-navy-800 hover:bg-slate-50"
              >
                <Send className="h-3.5 w-3.5" />
                Test SMTP
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>SMTP Host</label>
                <input
                  value={settings.smtp_host || ""}
                  onChange={(e) => setField("smtp_host", e.target.value)}
                  placeholder="smtp.gmail.com"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>SMTP Port</label>
                <input
                  value={settings.smtp_port || "587"}
                  onChange={(e) => setField("smtp_port", e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>SMTP Username</label>
                <input
                  value={settings.smtp_user || ""}
                  onChange={(e) => setField("smtp_user", e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>SMTP Password</label>
                <input
                  type="password"
                  value={settings.smtp_password || ""}
                  onChange={(e) => setField("smtp_password", e.target.value)}
                  className={inputCls}
                />
              </div>
              <div className="col-span-2">
                <label className={labelCls}>From Email Address</label>
                <input
                  value={settings.smtp_from_email || ""}
                  onChange={(e) => setField("smtp_from_email", e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-navy-900">
              Google Gemini AI & Reminders
            </h2>
            <div className="space-y-3">
              <div>
                <label className={labelCls}>Gemini API Key (Backend Only)</label>
                <input
                  type="password"
                  value={settings.gemini_api_key || ""}
                  onChange={(e) => setField("gemini_api_key", e.target.value)}
                  placeholder="Optional Gemini API Key"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Gemini Model</label>
                <input
                  value={settings.gemini_model || "gemini-2.5-flash"}
                  onChange={(e) => setField("gemini_model", e.target.value)}
                  className={inputCls}
                />
              </div>
              <div className="grid grid-cols-2 gap-2 pt-2 text-xs">
                {[
                  ["reminder_agreement_2d_enabled", "2-Day Unsigned Reminder"],
                  ["reminder_agreement_5d_enabled", "5-Day Unsigned Reminder"],
                  ["reminder_inactive_7d_enabled", "7-Day Inactive Referral"],
                  ["reminder_closing_7d_enabled", "7-Day Upcoming Closing"],
                  ["reminder_followup_enabled", "Scheduled Follow-up Due"],
                  ["reminder_commission_enabled", "Commission Due / Overdue"],
                ].map(([k, label]) => (
                  <label key={k} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={settings[k] === "true"}
                      onChange={(e) => setField(k, e.target.checked ? "true" : "false")}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>

        {(user?.role === "admin" || user?.role === "manager") && (
          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-5 py-2 text-sm font-semibold text-white hover:bg-navy-700"
            >
              <Save className="h-4 w-4" />
              Save Settings
            </button>
          </div>
        )}
      </form>

      {/* Admin Tools: User Management & Database Backup */}
      {user?.role === "admin" && (
        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-navy-900">
              User Management
            </h2>
            <form onSubmit={handleCreateUser} className="mb-4 grid grid-cols-2 gap-2 text-sm">
              <input
                required
                placeholder="Full Name"
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                className={inputCls}
              />
              <input
                required
                type="email"
                placeholder="Email"
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                className={inputCls}
              />
              <input
                required
                type="password"
                minLength={8}
                placeholder="Password (min 8 chars)"
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                className={inputCls}
              />
              <select
                value={newUserRole}
                onChange={(e) => setNewUserRole(e.target.value)}
                className={inputCls}
              >
                <option value="agent">Agent</option>
                <option value="manager">Manager</option>
                <option value="admin">Admin</option>
              </select>
              <button
                type="submit"
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-navy-200 bg-navy-50 py-1.5 text-sm font-medium text-navy-800 hover:bg-navy-100"
              >
                <UserPlus className="h-4 w-4" />
                Add Team User
              </button>
            </form>
            <div className="divide-y divide-slate-100 text-xs">
              {users.map((u) => (
                <div key={u.id} className="flex items-center justify-between py-2">
                  <div>
                    <div className="font-semibold text-navy-900">{u.full_name}</div>
                    <div className="text-slate-500">{u.email}</div>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 capitalize font-medium">
                    {u.role}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-navy-900">
              Database Backup & Demo Data
            </h2>
            <p className="mb-4 text-xs text-slate-600">
              Download a full consistent snapshot of the SQLite database (`referral_crm.db`), or
              optionally seed clearly-marked `[DEMO]` records for training and testing.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleBackup}
                className="inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-4 py-2 text-sm font-medium text-white hover:bg-navy-700"
              >
                <Database className="h-4 w-4" />
                Download SQLite Backup
              </button>
              <button
                type="button"
                onClick={handleSeedDemo}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Seed Optional Demo Data
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
