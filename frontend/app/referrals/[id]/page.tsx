"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Download,
  Edit,
  Eye,
  FileText,
  Mail,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { apiRequest, fetchBlob, triggerBlobDownload } from "@/lib/api";
import {
  AGREEMENT_STATUS_OPTIONS,
  DOCUMENT_CATEGORY_OPTIONS,
  EMAIL_PLACEHOLDERS,
  PAYMENT_STATUS_OPTIONS,
  REFERRAL_STATUS_OPTIONS,
  formatCurrency,
  formatDate,
  formatLabel,
  htmlToPlainText,
  plainTextToHtml,
} from "@/lib/utils";
import type {
  EmailTemplate,
  Referral,
  ReferralActivity,
  ReferralCommission,
  ReferralDocument,
  ReferralEmail,
  ReferralNote,
} from "@/types/crm";

type TabKey =
  | "overview"
  | "agent"
  | "client"
  | "documents"
  | "emails"
  | "notes"
  | "activity"
  | "commission";

export default function ReferralDetailPage() {
  const params = useParams();
  const sp = useSearchParams();
  const id = params.id as string;

  const [tab, setTab] = useState<TabKey>((sp.get("tab") as TabKey) || "overview");
  const [referral, setReferral] = useState<Referral | null>(null);
  const [documents, setDocuments] = useState<ReferralDocument[]>([]);
  const [emails, setEmails] = useState<ReferralEmail[]>([]);
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [notes, setNotes] = useState<ReferralNote[]>([]);
  const [activities, setActivities] = useState<ReferralActivity[]>([]);
  const [commission, setCommission] = useState<ReferralCommission | null>(null);
  const [smtpConfigured, setSmtpConfigured] = useState<boolean>(true);

  // Status modal state
  const [deadModalOpen, setDeadModalOpen] = useState(false);
  const [pendingRefStatus, setPendingRefStatus] = useState("");
  const [statusReason, setStatusReason] = useState("");

  // Document upload state
  const [uploadCat, setUploadCat] = useState("referral_agreement");
  const [uploadSigned, setUploadSigned] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Email composer state
  const [emailTo, setEmailTo] = useState("");
  const [emailCc, setEmailCc] = useState("");
  const [emailBcc, setEmailBcc] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [selectedDocIds, setSelectedDocIds] = useState<number[]>([]);
  const [emailSending, setEmailSending] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  // AI helper state
  const [aiPrompt, setAiPrompt] = useState("Write a polite follow-up email asking the agent to sign the referral agreement.");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSummaryText, setAiSummaryText] = useState("");
  const [aiFollowupText, setAiFollowupText] = useState("");

  // Notes state
  const [newNote, setNewNote] = useState("");

  // Commission & Payment state
  const [actualPrice, setActualPrice] = useState("");
  const [commPct, setCommPct] = useState("");
  const [refPct, setRefPct] = useState("");
  const [payDueDate, setPayDueDate] = useState("");
  const [payStatus, setPayStatus] = useState("not_due");
  const [commNotes, setCommNotes] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payMethod, setPayMethod] = useState("Wire Transfer");
  const [payRef, setPayRef] = useState("");

  const loadAll = async () => {
    try {
      const [ref, docs, ems, tpls, nts, acts, comm, smtp] = await Promise.all([
        apiRequest<Referral>(`/referrals/${id}`),
        apiRequest<ReferralDocument[]>(`/referrals/${id}/documents`),
        apiRequest<ReferralEmail[]>(`/referrals/${id}/emails`),
        apiRequest<EmailTemplate[]>(`/email-templates`),
        apiRequest<ReferralNote[]>(`/referrals/${id}/notes`),
        apiRequest<ReferralActivity[]>(`/referrals/${id}/activities`),
        apiRequest<ReferralCommission>(`/referrals/${id}/commissions`),
        apiRequest<{ configured: boolean }>(`/emails/smtp-status`),
      ]);
      setReferral(ref);
      setDocuments(docs);
      setEmails(ems);
      setTemplates(tpls);
      setNotes(nts);
      setActivities(acts);
      setCommission(comm);
      setSmtpConfigured(smtp.configured);
      if (ref.outside_agent?.email && !emailTo) {
        setEmailTo(ref.outside_agent.email);
      }
      if (comm) {
        setActualPrice(comm.actual_sales_price != null ? String(comm.actual_sales_price) : "");
        setCommPct(String(comm.commission_percentage));
        setRefPct(String(comm.referral_percentage));
        setPayDueDate(comm.payment_due_date || "");
        setPayStatus(comm.payment_status);
        setCommNotes(comm.notes || "");
      }
    } catch {}
  };

  useEffect(() => {
    loadAll();
  }, [id]);

  if (!referral) {
    return (
      <AppShell title="Referral Profile">
        <div className="p-6 text-sm text-slate-500">Loading referral details...</div>
      </AppShell>
    );
  }

  const handleAgreementStatusChange = async (newStatus: string) => {
    await apiRequest(`/referrals/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ agreement_status: newStatus }),
    });
    loadAll();
  };

  const handleReferralStatusChange = async (newStatus: string) => {
    if (newStatus === "dead" || newStatus === "cancelled") {
      setPendingRefStatus(newStatus);
      setStatusReason(referral.status_reason || "");
      setDeadModalOpen(true);
      return;
    }
    await apiRequest(`/referrals/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ referral_status: newStatus }),
    });
    loadAll();
  };

  const confirmDeadOrCancelled = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusReason.trim()) return;
    await apiRequest(`/referrals/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({
        referral_status: pendingRefStatus,
        status_reason: statusReason.trim(),
      }),
    });
    setDeadModalOpen(false);
    loadAll();
  };

  const handleUploadDocuments = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("category", uploadCat);
        fd.append("is_signed", String(uploadSigned));
        await apiRequest(`/referrals/${id}/documents`, { method: "POST", body: fd });
      }
      loadAll();
    } catch (e: any) {
      alert(e.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handlePreviewDoc = async (doc: ReferralDocument) => {
    const blob = await fetchBlob(`/documents/${doc.id}/download?inline=true`);
    const url = URL.createObjectURL(blob);
    setPreviewUrl(url);
  };

  const handleDownloadDoc = async (doc: ReferralDocument) => {
    const blob = await fetchBlob(`/documents/${doc.id}/download`);
    triggerBlobDownload(blob, doc.file_name);
    loadAll();
  };

  const handleMarkSigned = async (doc: ReferralDocument) => {
    await apiRequest(`/documents/${doc.id}`, {
      method: "PATCH",
      body: JSON.stringify({ is_signed: !doc.is_signed, category: "signed_agreement" }),
    });
    loadAll();
  };

  const handleDeleteDoc = async (doc: ReferralDocument) => {
    if (!confirm(`Delete "${doc.file_name}"?`)) return;
    try {
      await apiRequest(`/documents/${doc.id}`, { method: "DELETE" });
      loadAll();
    } catch (e: any) {
      alert(e.message || "Failed to delete document");
    }
  };

  const applyTemplate = (tplId: string) => {
    const tpl = templates.find((t) => String(t.id) === tplId);
    if (!tpl) return;
    setEmailSubject(tpl.subject);
    setEmailBody(htmlToPlainText(tpl.body_html));
  };

  const handleSendEmail = async (asDraft = false) => {
    setEmailSending(true);
    setEmailFeedback(null);
    try {
      await apiRequest(`/referrals/${id}/emails/send`, {
        method: "POST",
        body: JSON.stringify({
          to: emailTo,
          cc: emailCc || null,
          bcc: emailBcc || null,
          subject: emailSubject,
          body_html: plainTextToHtml(emailBody),
          attachment_document_ids: selectedDocIds,
          save_as_draft: asDraft,
        }),
      });
      setEmailFeedback({
        type: "ok",
        msg: asDraft ? "Email saved as draft." : "Email sent successfully via SMTP.",
      });
      loadAll();
    } catch (e: any) {
      setEmailFeedback({
        type: "err",
        msg: e.message || "Failed to send email",
      });
      loadAll();
    } finally {
      setEmailSending(false);
    }
  };

  const handleAiGenerateEmail = async () => {
    setAiLoading(true);
    setEmailFeedback(null);
    try {
      const res = await apiRequest<{ available: boolean; content: string; error?: string }>(
        "/ai/generate-email",
        {
          method: "POST",
          body: JSON.stringify({ referral_id: Number(id), prompt: aiPrompt }),
        }
      );
      if (!res.available) {
        setEmailFeedback({ type: "err", msg: res.error || "Gemini AI unavailable" });
      } else {
        setEmailBody(htmlToPlainText(res.content));
        if (!emailSubject) {
          setEmailSubject(`Follow-Up: ${referral.client_full_name} (${referral.referral_code})`);
        }
      }
    } finally {
      setAiLoading(false);
    }
  };

  const handleAiImproveEmail = async () => {
    if (!emailBody.trim()) return;
    setAiLoading(true);
    try {
      const res = await apiRequest<{ available: boolean; content: string; error?: string }>(
        "/ai/improve-email",
        {
          method: "POST",
          body: JSON.stringify({
            referral_id: Number(id),
            draft_text: emailBody,
            instruction: "Make it more professional, clear, and concise",
          }),
        }
      );
      if (!res.available) {
        setEmailFeedback({ type: "err", msg: res.error || "Gemini AI unavailable" });
      } else {
        setEmailBody(htmlToPlainText(res.content));
      }
    } finally {
      setAiLoading(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNote.trim()) return;
    await apiRequest(`/referrals/${id}/notes`, {
      method: "POST",
      body: JSON.stringify({ content: newNote.trim() }),
    });
    setNewNote("");
    loadAll();
  };

  const handleSaveCommission = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest(`/referrals/${id}/commissions`, {
      method: "POST",
      body: JSON.stringify({
        actual_sales_price: actualPrice ? Number(actualPrice) : null,
        commission_percentage: Number(commPct),
        referral_percentage: Number(refPct),
        payment_due_date: payDueDate || null,
        payment_status: payStatus,
        notes: commNotes || null,
      }),
    });
    loadAll();
  };

  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commission || !payAmount) return;
    await apiRequest(`/commissions/${commission.id}/payments`, {
      method: "POST",
      body: JSON.stringify({
        amount: Number(payAmount),
        payment_date: payDate,
        payment_method: payMethod,
        reference_number: payRef || null,
      }),
    });
    setPayAmount("");
    setPayRef("");
    loadAll();
  };

  const handleDownloadIndividualPdf = async (inline = false) => {
    const blob = await fetchBlob(`/reports/referrals/${id}/pdf?inline=${inline}`);
    if (inline) {
      setPreviewUrl(URL.createObjectURL(blob));
    } else {
      triggerBlobDownload(blob, `${referral.referral_code}-report.pdf`);
    }
  };

  const tabs: { key: TabKey; label: string }[] = [
    { key: "overview", label: "Overview" },
    { key: "agent", label: "Agent Information" },
    { key: "client", label: "Client Information" },
    { key: "documents", label: `Documents (${documents.length})` },
    { key: "emails", label: `Emails (${emails.length})` },
    { key: "notes", label: `Notes (${notes.length})` },
    { key: "activity", label: "Activity Timeline" },
    { key: "commission", label: "Commission" },
  ];

  return (
    <AppShell
      title={`${referral.referral_code} — ${referral.client_full_name}`}
      breadcrumbs={[
        { label: "Dashboard", href: "/" },
        {
          label: referral.direction === "inbound" ? "Inbound" : "Outbound",
          href: `/referrals/${referral.direction}`,
        },
        { label: referral.referral_code },
      ]}
    >
      {/* Top Action Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge value={referral.direction} type="direction" />
          <StatusBadge value={referral.agreement_status} type="agreement" />
          <StatusBadge value={referral.referral_status} type="referral" />
          <span className="text-xs text-slate-500">
            Created {formatDate(referral.created_at)}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setTab("emails")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Mail className="h-4 w-4" />
            Email Agent
          </button>
          <button
            onClick={() => handleDownloadIndividualPdf(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Eye className="h-4 w-4" />
            Preview PDF
          </button>
          <button
            onClick={() => handleDownloadIndividualPdf(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Download PDF
          </button>
          <Link
            href={`/referrals/${id}/edit`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-navy-700"
          >
            <Edit className="h-4 w-4" />
            Edit
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-5 flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-2 pt-2 rounded-t-xl">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition ${
              tab === t.key
                ? "border-navy-800 text-navy-900"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === "overview" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
            <h3 className="mb-4 text-sm font-semibold text-navy-900">Referral Summary</h3>
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Referral ID</dt>
                <dd className="font-semibold text-navy-900">{referral.referral_code}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Direction</dt>
                <dd className="capitalize">{referral.direction}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Client Name</dt>
                <dd className="font-medium">{referral.client_full_name}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Outside Agent</dt>
                <dd>
                  <Link
                    href={`/agents/${referral.outside_agent_id}`}
                    className="font-medium text-navy-700 hover:underline"
                  >
                    {referral.outside_agent?.full_name}
                  </Link>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Brokerage</dt>
                <dd>{referral.outside_agent?.brokerage_name}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Referral Percentage</dt>
                <dd className="font-semibold">{referral.referral_percentage}%</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Expected Closing Date</dt>
                <dd>{formatDate(referral.expected_closing_date)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Assigned Team Member</dt>
                <dd>{referral.assigned_user_name || "Unassigned"}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Estimated Referral Fee</dt>
                <dd className="font-semibold text-emerald-700">
                  {formatCurrency(referral.estimated_referral_fee)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Next Follow-up</dt>
                <dd>{formatDate(referral.next_followup_date)}</dd>
              </div>
            </dl>
            {referral.status_reason && (
              <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <strong>Status Reason:</strong> {referral.status_reason}
              </div>
            )}
          </div>

          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-navy-900">
              Independent Status Controls
            </h3>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Agreement Status
              </label>
              <select
                value={referral.agreement_status}
                onChange={(e) => handleAgreementStatusChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {AGREEMENT_STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Referral Status
              </label>
              <select
                value={referral.referral_status}
                onChange={(e) => handleReferralStatusChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {REFERRAL_STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-[11px] text-slate-400">
              Agreement Status and Referral Status are tracked independently. Marking a referral
              Dead or Cancelled requires a reason.
            </p>
          </div>
        </div>
      )}

      {/* TAB 2: AGENT */}
      {tab === "agent" && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-navy-900">Outside Agent Profile</h3>
            <Link
              href={`/agents/${referral.outside_agent_id}`}
              className="text-xs font-medium text-navy-700 hover:underline"
            >
              View Full Agent History →
            </Link>
          </div>
          <dl className="grid grid-cols-1 gap-4 text-sm md:grid-cols-2">
            <div>
              <dt className="text-xs text-slate-500">Full Name</dt>
              <dd className="font-medium">{referral.outside_agent?.full_name}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Brokerage</dt>
              <dd>{referral.outside_agent?.brokerage_name}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Email</dt>
              <dd>{referral.outside_agent?.email || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Phone</dt>
              <dd>{referral.outside_agent?.phone || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Location</dt>
              <dd>
                {[
                  referral.outside_agent?.city,
                  referral.outside_agent?.state,
                  referral.outside_agent?.zip_code,
                ]
                  .filter(Boolean)
                  .join(", ") || "—"}
              </dd>
            </div>
          </dl>
        </div>
      )}

      {/* TAB 3: CLIENT */}
      {tab === "client" && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="mb-4 text-sm font-semibold text-navy-900">Client & Property Details</h3>
          <dl className="grid grid-cols-1 gap-4 text-sm md:grid-cols-2">
            <div>
              <dt className="text-xs text-slate-500">Client Full Name</dt>
              <dd className="font-medium">{referral.client_full_name}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Referral Type</dt>
              <dd className="capitalize">{referral.referral_type}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Phone</dt>
              <dd>{referral.client_phone || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Email</dt>
              <dd>{referral.client_email || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Property Address</dt>
              <dd>{referral.property_address || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Target City / State</dt>
              <dd>
                {[referral.target_city, referral.target_state].filter(Boolean).join(", ") || "—"}
              </dd>
            </div>
            <div className="md:col-span-2">
              <dt className="text-xs text-slate-500">Client Notes</dt>
              <dd className="mt-1 whitespace-pre-line text-slate-700">
                {referral.client_notes || "No client notes."}
              </dd>
            </div>
          </dl>
        </div>
      )}

      {/* TAB 4: DOCUMENTS */}
      {tab === "documents" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={uploadCat}
                onChange={(e) => setUploadCat(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
              >
                {DOCUMENT_CATEGORY_OPTIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={uploadSigned}
                  onChange={(e) => setUploadSigned(e.target.checked)}
                />
                Mark as Signed
              </label>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-navy-800 px-3.5 py-2 text-sm font-medium text-white hover:bg-navy-700">
              <Upload className="h-4 w-4" />
              {uploading ? "Uploading..." : "Upload PDF(s)"}
              <input
                type="file"
                accept=".pdf"
                multiple
                className="hidden"
                onChange={(e) => handleUploadDocuments(e.target.files)}
              />
            </label>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">File Name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Signed</th>
                  <th className="px-4 py-3">Uploaded</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {documents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                      No documents uploaded for this referral yet.
                    </td>
                  </tr>
                ) : (
                  documents.map((doc) => (
                    <tr key={doc.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium">
                        <span className="inline-flex items-center gap-2">
                          <FileText className="h-4 w-4 text-navy-700" />
                          {doc.file_name}
                        </span>
                      </td>
                      <td className="px-4 py-3">{formatLabel(doc.category)}</td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => handleMarkSigned(doc)}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            doc.is_signed
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {doc.is_signed ? "Signed" : "Mark Signed"}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-slate-500">{formatDate(doc.uploaded_at)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            onClick={() => handlePreviewDoc(doc)}
                            title="Preview PDF"
                            className="rounded p-1 text-slate-600 hover:bg-slate-100"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleDownloadDoc(doc)}
                            title="Download PDF"
                            className="rounded p-1 text-slate-600 hover:bg-slate-100"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteDoc(doc)}
                            title="Delete"
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: EMAILS */}
      {tab === "emails" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-sm font-semibold text-navy-900">Compose Email</h3>
            {!smtpConfigured && (
              <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                SMTP is not configured in Settings. You can compose and save drafts, but real email
                delivery requires SMTP credentials.
              </div>
            )}
            {emailFeedback && (
              <div
                className={`mb-3 rounded-lg border p-3 text-xs ${
                  emailFeedback.type === "ok"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-rose-200 bg-rose-50 text-rose-800"
                }`}
              >
                {emailFeedback.msg}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Apply Template
                </label>
                <select
                  onChange={(e) => applyTemplate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                >
                  <option value="">-- Select a template --</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">To *</label>
                  <input
                    type="email"
                    value={emailTo}
                    onChange={(e) => setEmailTo(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">CC</label>
                  <input
                    type="text"
                    value={emailCc}
                    onChange={(e) => setEmailCc(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Subject *</label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                />
              </div>

              {/* Gemini AI Draft Assistant */}
              <div className="rounded-lg border border-navy-100 bg-navy-50/50 p-3">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-navy-900">
                  <Sparkles className="h-3.5 w-3.5" />
                  Gemini Email Assistant (Review before sending)
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
                  />
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={handleAiGenerateEmail}
                    className="rounded-lg bg-navy-800 px-2.5 py-1 text-xs font-medium text-white hover:bg-navy-700"
                  >
                    Draft
                  </button>
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={handleAiImproveEmail}
                    className="rounded-lg border border-navy-200 bg-white px-2.5 py-1 text-xs font-medium text-navy-800"
                  >
                    Improve
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-600">
                    Message Body (Plain Text) *
                  </label>
                  <span className="text-[11px] text-slate-400">No HTML needed</span>
                </div>
                <div className="mb-2 flex flex-wrap gap-1">
                  {EMAIL_PLACEHOLDERS.map((p) => (
                    <button
                      key={p.token}
                      type="button"
                      onClick={() =>
                        setEmailBody((prev) =>
                          prev ? `${prev}${prev.endsWith(" ") || prev.endsWith("\n") ? "" : " "}${p.token}` : p.token
                        )
                      }
                      className="rounded border border-gold-300 bg-gold-50 px-1.5 py-0.5 text-[11px] font-medium text-gold-900 hover:bg-gold-100"
                    >
                      + {p.label}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={7}
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  placeholder="Write your email message normally..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm leading-relaxed"
                />
              </div>

              {documents.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Attach Referral Documents
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {documents.map((d) => (
                      <label
                        key={d.id}
                        className="inline-flex items-center gap-1.5 rounded border border-slate-200 px-2 py-1 text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={selectedDocIds.includes(d.id)}
                          onChange={(e) =>
                            setSelectedDocIds((prev) =>
                              e.target.checked ? [...prev, d.id] : prev.filter((x) => x !== d.id)
                            )
                          }
                        />
                        {d.file_name}
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={emailSending}
                  onClick={() => handleSendEmail(true)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  disabled={emailSending || !emailTo || !emailSubject || !emailBody}
                  onClick={() => handleSendEmail(false)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-700 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  {emailSending ? "Sending..." : "Send Email"}
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-sm font-semibold text-navy-900">Email History</h3>
            {emails.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">No emails sent or drafted yet.</p>
            ) : (
              <div className="space-y-3">
                {emails.map((em) => (
                  <div key={em.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-navy-900">{em.subject}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          em.delivery_status === "sent"
                            ? "bg-emerald-50 text-emerald-700"
                            : em.delivery_status === "failed"
                            ? "bg-rose-50 text-rose-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {em.delivery_status.toUpperCase()}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      To: {em.recipient_email} • {formatDate(em.sent_at)}
                    </div>
                    {em.error_message && (
                      <div className="mt-1 text-xs text-rose-600">{em.error_message}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: NOTES */}
      {tab === "notes" && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <form onSubmit={handleAddNote} className="flex gap-2">
            <input
              type="text"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="Add an internal note..."
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-navy-700 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-navy-800 px-4 py-2 text-sm font-medium text-white hover:bg-navy-700"
            >
              Add Note
            </button>
          </form>
          <div className="divide-y divide-slate-100">
            {notes.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">No internal notes yet.</p>
            ) : (
              notes.map((n) => (
                <div key={n.id} className="py-3">
                  <div className="text-xs font-semibold text-navy-800">
                    {n.user_name || "Team Member"} •{" "}
                    <span className="font-normal text-slate-400">
                      {new Date(n.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700">{n.content}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 7: ACTIVITY TIMELINE */}
      {tab === "activity" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={async () => {
                const res = await apiRequest<{ available: boolean; content: string; error?: string }>(
                  "/ai/summarize-referral",
                  { method: "POST", body: JSON.stringify({ referral_id: Number(id) }) }
                );
                setAiSummaryText(res.available ? res.content : res.error || "Unavailable");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-navy-800 hover:bg-slate-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              AI Summarize Activity
            </button>
            <button
              onClick={async () => {
                const res = await apiRequest<{ available: boolean; content: string; error?: string }>(
                  "/ai/suggest-followup",
                  { method: "POST", body: JSON.stringify({ referral_id: Number(id) }) }
                );
                setAiFollowupText(res.available ? res.content : res.error || "Unavailable");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-navy-800 hover:bg-slate-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              AI Suggest Follow-ups
            </button>
          </div>
          {(aiSummaryText || aiFollowupText) && (
            <div className="rounded-xl border border-gold-300 bg-white p-4 text-sm text-slate-700 space-y-3">
              {aiSummaryText && (
                <div>
                  <strong className="font-serif text-[#111111]">AI Summary:</strong>
                  <MarkdownRenderer content={aiSummaryText} />
                </div>
              )}
              {aiFollowupText && (
                <div>
                  <strong className="font-serif text-[#111111]">Suggested Follow-ups:</strong>
                  <MarkdownRenderer content={aiFollowupText} />
                </div>
              )}
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="space-y-4">
              {activities.map((a) => (
                <div key={a.id} className="flex items-start gap-3 border-l-2 border-navy-200 pl-3">
                  <div>
                    <div className="text-xs font-semibold text-navy-900">
                      {formatLabel(a.action_type)}
                    </div>
                    <div className="text-sm text-slate-700">{a.description}</div>
                    <div className="text-[11px] text-slate-400">
                      {a.user_name || "System"} • {new Date(a.created_at).toLocaleString()}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 8: COMMISSION */}
      {tab === "commission" && commission && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <form
            onSubmit={handleSaveCommission}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-navy-900">
                Commission Terms ({commission.direction_type === "payable" ? "Payable to Outside Agent" : "Receivable by Sandra Rathe Team"})
              </h3>
              <StatusBadge value={commission.payment_status} type="payment" />
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Expected Sales Price
                </label>
                <input
                  disabled
                  value={formatCurrency(commission.expected_sales_price)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Actual Sales Price ($)
                </label>
                <input
                  type="number"
                  step="100"
                  value={actualPrice}
                  onChange={(e) => setActualPrice(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Commission Rate (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={commPct}
                  onChange={(e) => setCommPct(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Referral Percentage (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={refPct}
                  onChange={(e) => setRefPct(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Payment Due Date
                </label>
                <input
                  type="date"
                  value={payDueDate}
                  onChange={(e) => setPayDueDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Payment Status
                </label>
                <select
                  value={payStatus}
                  onChange={(e) => setPayStatus(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                >
                  {PAYMENT_STATUS_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-600">Notes</label>
                <textarea
                  rows={2}
                  value={commNotes}
                  onChange={(e) => setCommNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
              <div>
                <span className="text-slate-500">Gross Comm:</span>{" "}
                <strong className="text-navy-900">{formatCurrency(commission.gross_commission)}</strong>
              </div>
              <div>
                <span className="text-slate-500">Actual Fee:</span>{" "}
                <strong className="text-navy-900">
                  {commission.actual_referral_fee != null
                    ? formatCurrency(commission.actual_referral_fee)
                    : formatCurrency(commission.expected_referral_fee)}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Outstanding:</span>{" "}
                <strong className="text-rose-700">
                  {formatCurrency(commission.outstanding_amount)}
                </strong>
              </div>
            </div>

            <button
              type="submit"
              className="rounded-lg bg-navy-800 px-4 py-2 text-sm font-medium text-white hover:bg-navy-700"
            >
              Save Commission Details
            </button>
          </form>

          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-navy-900">Payment Records</h3>
            <form onSubmit={handleAddPayment} className="grid grid-cols-2 gap-2 text-sm">
              <input
                type="number"
                step="0.01"
                required
                placeholder="Amount ($)"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5"
              />
              <input
                type="date"
                required
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5"
              />
              <input
                type="text"
                placeholder="Method (Wire, Check, ACH)"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5"
              />
              <input
                type="text"
                placeholder="Reference #"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5"
              />
              <button
                type="submit"
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-navy-200 bg-navy-50 py-1.5 text-sm font-medium text-navy-800 hover:bg-navy-100"
              >
                <Plus className="h-4 w-4" />
                Record Payment
              </button>
            </form>

            <div className="divide-y divide-slate-100 text-sm">
              {commission.payments.length === 0 ? (
                <p className="py-4 text-center text-slate-400">No payments recorded yet.</p>
              ) : (
                commission.payments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <div className="font-semibold text-emerald-700">
                        {formatCurrency(p.amount)}
                      </div>
                      <div className="text-xs text-slate-500">
                        {formatDate(p.payment_date)} • {p.payment_method || "Payment"}{" "}
                        {p.reference_number ? `(${p.reference_number})` : ""}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Dead / Cancelled Confirmation Modal */}
      <Modal
        open={deadModalOpen}
        onClose={() => setDeadModalOpen(false)}
        title={`Confirm Marking Referral ${formatLabel(pendingRefStatus)}`}
      >
        <form onSubmit={confirmDeadOrCancelled} className="space-y-4">
          <p className="text-sm text-slate-600">
            Please provide a reason for marking <strong>{referral.referral_code}</strong> as{" "}
            <strong>{formatLabel(pendingRefStatus)}</strong>.
          </p>
          <textarea
            rows={3}
            required
            value={statusReason}
            onChange={(e) => setStatusReason(e.target.value)}
            placeholder="Enter reason..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeadModalOpen(false)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-rose-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-rose-700"
            >
              Confirm
            </button>
          </div>
        </form>
      </Modal>

      {/* PDF Preview Modal */}
      <Modal
        open={!!previewUrl}
        onClose={() => {
          if (previewUrl) URL.revokeObjectURL(previewUrl);
          setPreviewUrl(null);
        }}
        title="PDF Document Preview"
        maxWidth="max-w-4xl"
      >
        {previewUrl && <iframe src={previewUrl} className="h-[70vh] w-full rounded border" />}
      </Modal>
    </AppShell>
  );
}
