"use client";

import React, { useEffect, useState } from "react";
import { Edit, Plus, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Modal } from "@/components/ui/Modal";
import { apiRequest } from "@/lib/api";
import { EMAIL_PLACEHOLDERS, htmlToPlainText, plainTextToHtml } from "@/lib/utils";
import type { EmailTemplate } from "@/types/crm";

export default function EmailTemplatesPage() {
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EmailTemplate | null>(null);
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [bodyText, setBodyText] = useState("");

  const load = () => {
    apiRequest<EmailTemplate[]>("/email-templates").then(setTemplates).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setSubject("");
    setBodyText("Dear {{agent_name}},\n\n\n\nBest regards,\nSandra Rathe Team");
    setModalOpen(true);
  };

  const openEdit = (t: EmailTemplate) => {
    setEditing(t);
    setName(t.name);
    setSubject(t.subject);
    setBodyText(htmlToPlainText(t.body_html));
    setModalOpen(true);
  };

  const insertToken = (token: string, target: "subject" | "body") => {
    if (target === "subject") {
      setSubject((prev) => (prev ? `${prev} ${token}` : token));
    } else {
      setBodyText((prev) => (prev ? `${prev}${prev.endsWith(" ") || prev.endsWith("\n") ? "" : " "}${token}` : token));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const body_html = plainTextToHtml(bodyText);
    if (editing) {
      await apiRequest(`/email-templates/${editing.id}`, {
        method: "PUT",
        body: JSON.stringify({ name, subject, body_html }),
      });
    } else {
      await apiRequest("/email-templates", {
        method: "POST",
        body: JSON.stringify({ name, subject, body_html }),
      });
    }
    setModalOpen(false);
    load();
  };

  const handleDelete = async (t: EmailTemplate) => {
    if (!confirm(`Delete template "${t.name}"?`)) return;
    await apiRequest(`/email-templates/${t.id}`, { method: "DELETE" });
    load();
  };

  return (
    <AppShell
      title="Email Templates"
      breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Email Templates" }]}
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
        <div className="text-xs text-zinc-600">
          Write templates in <strong>plain English</strong> — no HTML required. Use the quick-insert
          buttons when editing to personalize emails automatically.
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#111111] px-3.5 py-1.5 text-sm font-medium text-white hover:bg-gold-600"
        >
          <Plus className="h-4 w-4 text-gold-400" />
          New Template
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {templates.map((t) => (
          <div key={t.id} className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-serif text-sm font-semibold text-[#111111]">{t.name}</h3>
                <div className="mt-0.5 text-xs text-zinc-500">Subject: {t.subject}</div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => openEdit(t)}
                  className="rounded p-1.5 text-zinc-500 hover:bg-zinc-100"
                  title="Edit Template"
                >
                  <Edit className="h-4 w-4" />
                </button>
                {!t.is_system && (
                  <button
                    onClick={() => handleDelete(t)}
                    className="rounded p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Delete Template"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
            <div className="mt-3 whitespace-pre-line rounded-lg bg-zinc-50 p-3 text-xs leading-relaxed text-zinc-700">
              {htmlToPlainText(t.body_html)}
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Template: ${editing.name}` : "Create Email Template"}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4 text-sm">
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-700">Template Name *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Quick Agent Check-In"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-semibold text-zinc-700">Email Subject *</label>
              <span className="text-[11px] text-zinc-400">Click below to insert fields</span>
            </div>
            <input
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Referral Update: {{client_name}} ({{referral_id}})"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Quick-Insert Dynamic Fields (into Message)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {EMAIL_PLACEHOLDERS.map((p) => (
                <button
                  key={p.token}
                  type="button"
                  onClick={() => insertToken(p.token, "body")}
                  className="rounded-md border border-gold-300 bg-gold-50 px-2 py-1 text-xs font-medium text-gold-900 hover:bg-gold-100"
                >
                  + {p.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-700">
              Email Message (Plain Text) *
            </label>
            <textarea
              rows={8}
              required
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              placeholder="Write your message normally using line breaks..."
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm leading-relaxed focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-zinc-200 px-3.5 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#111111] px-4 py-2 text-sm font-semibold text-white hover:bg-gold-600"
            >
              Save Template
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
