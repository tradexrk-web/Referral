"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Upload } from "lucide-react";
import { apiRequest } from "@/lib/api";
import {
  AGREEMENT_STATUS_OPTIONS,
  REFERRAL_STATUS_OPTIONS,
  formatCurrency,
} from "@/lib/utils";
import type { OutsideAgent, Referral, User } from "@/types/crm";

const referralSchema = z
  .object({
    direction: z.enum(["inbound", "outbound"]),
    referral_date: z.string().min(1, "Referral date is required"),
    assigned_user_id: z.string().optional(),
    referral_status: z.string().min(1),
    agreement_status: z.string().min(1),
    status_reason: z.string().optional(),
    internal_notes: z.string().optional(),

    agent_mode: z.enum(["existing", "new"]),
    outside_agent_id: z.string().optional(),
    new_agent_name: z.string().optional(),
    new_agent_phone: z.string().optional(),
    new_agent_email: z.string().optional(),
    new_agent_brokerage: z.string().optional(),
    new_agent_address: z.string().optional(),
    new_agent_city: z.string().optional(),
    new_agent_state: z.string().optional(),
    new_agent_zip: z.string().optional(),

    client_full_name: z.string().min(2, "Client full name is required"),
    client_phone: z.string().optional(),
    client_email: z.string().optional(),
    referral_type: z.enum(["buyer", "seller", "other"]),
    property_address: z.string().optional(),
    target_city: z.string().optional(),
    target_state: z.string().optional(),
    client_notes: z.string().optional(),

    referral_percentage: z.coerce.number().min(0).max(100),
    expected_sales_price: z.coerce.number().min(0),
    estimated_commission_rate: z.coerce.number().min(0).max(100),
    estimated_gross_commission: z.coerce.number().min(0).optional(),
    estimated_referral_fee: z.coerce.number().min(0).optional(),
    expected_closing_date: z.string().optional(),

    agreement_sent_date: z.string().optional(),
    agreement_signed_date: z.string().optional(),
    agreement_expiration_date: z.string().optional(),

    next_followup_date: z.string().optional(),
    followup_notes: z.string().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.agent_mode === "existing" && !val.outside_agent_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Please select an outside agent",
        path: ["outside_agent_id"],
      });
    }
    if (val.agent_mode === "new") {
      if (!val.new_agent_name || val.new_agent_name.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Agent full name is required",
          path: ["new_agent_name"],
        });
      }
      if (!val.new_agent_brokerage || val.new_agent_brokerage.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Brokerage name is required",
          path: ["new_agent_brokerage"],
        });
      }
    }
    if (
      (val.referral_status === "dead" || val.referral_status === "cancelled") &&
      (!val.status_reason || !val.status_reason.trim())
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "A reason is required when marking a referral Dead or Cancelled",
        path: ["status_reason"],
      });
    }
  });

type FormValues = z.infer<typeof referralSchema>;

export function ReferralForm({
  initialDirection = "inbound",
  existingReferral,
}: {
  initialDirection?: "inbound" | "outbound";
  existingReferral?: Referral;
}) {
  const router = useRouter();
  const [agents, setAgents] = useState<OutsideAgent[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [agreementFiles, setAgreementFiles] = useState<FileList | null>(null);
  const [supportFiles, setSupportFiles] = useState<FileList | null>(null);
  const [submitError, setSubmitError] = useState("");
  const [overrideFinancials, setOverrideFinancials] = useState(false);

  const todayStr = new Date().toISOString().slice(0, 10);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(referralSchema),
    defaultValues: existingReferral
      ? {
          direction: existingReferral.direction,
          referral_date: existingReferral.referral_date,
          assigned_user_id: existingReferral.assigned_user_id
            ? String(existingReferral.assigned_user_id)
            : "",
          referral_status: existingReferral.referral_status,
          agreement_status: existingReferral.agreement_status,
          status_reason: existingReferral.status_reason || "",
          internal_notes: existingReferral.internal_notes || "",
          agent_mode: "existing",
          outside_agent_id: String(existingReferral.outside_agent_id),
          client_full_name: existingReferral.client_full_name,
          client_phone: existingReferral.client_phone || "",
          client_email: existingReferral.client_email || "",
          referral_type: existingReferral.referral_type,
          property_address: existingReferral.property_address || "",
          target_city: existingReferral.target_city || "",
          target_state: existingReferral.target_state || "",
          client_notes: existingReferral.client_notes || "",
          referral_percentage: existingReferral.referral_percentage,
          expected_sales_price: existingReferral.expected_sales_price,
          estimated_commission_rate: existingReferral.estimated_commission_rate,
          estimated_gross_commission: existingReferral.estimated_gross_commission,
          estimated_referral_fee: existingReferral.estimated_referral_fee,
          expected_closing_date: existingReferral.expected_closing_date || "",
          agreement_sent_date: existingReferral.agreement_sent_date || "",
          agreement_signed_date: existingReferral.agreement_signed_date || "",
          agreement_expiration_date: existingReferral.agreement_expiration_date || "",
          next_followup_date: existingReferral.next_followup_date || "",
          followup_notes: existingReferral.followup_notes || "",
        }
      : {
          direction: initialDirection,
          referral_date: todayStr,
          referral_status: "new",
          agreement_status: "not_sent",
          agent_mode: "existing",
          referral_type: "buyer",
          referral_percentage: 25,
          expected_sales_price: 500000,
          estimated_commission_rate: 3,
        },
  });

  useEffect(() => {
    apiRequest<OutsideAgent[]>("/agents").then(setAgents).catch(() => {});
    apiRequest<User[]>("/auth/users").then(setUsers).catch(() => {});
  }, []);

  const agentMode = watch("agent_mode");
  const refStatus = watch("referral_status");
  const salesPrice = Number(watch("expected_sales_price") || 0);
  const commRate = Number(watch("estimated_commission_rate") || 0);
  const refPct = Number(watch("referral_percentage") || 0);

  const calcGross = Math.round(salesPrice * (commRate / 100) * 100) / 100;
  const calcFee = Math.round(calcGross * (refPct / 100) * 100) / 100;

  useEffect(() => {
    if (!overrideFinancials) {
      setValue("estimated_gross_commission", calcGross);
      setValue("estimated_referral_fee", calcFee);
    }
  }, [calcGross, calcFee, overrideFinancials, setValue]);

  const onSubmit = async (values: FormValues, isDraft = false) => {
    setSubmitError("");
    try {
      const payload: any = {
        direction: values.direction,
        referral_date: values.referral_date,
        assigned_user_id: values.assigned_user_id ? Number(values.assigned_user_id) : null,
        referral_status: values.referral_status,
        agreement_status: values.agreement_status,
        status_reason: values.status_reason || null,
        internal_notes: values.internal_notes || null,
        client_full_name: values.client_full_name,
        client_phone: values.client_phone || null,
        client_email: values.client_email || null,
        referral_type: values.referral_type,
        property_address: values.property_address || null,
        target_city: values.target_city || null,
        target_state: values.target_state || null,
        client_notes: values.client_notes || null,
        referral_percentage: values.referral_percentage,
        expected_sales_price: values.expected_sales_price,
        estimated_commission_rate: values.estimated_commission_rate,
        estimated_gross_commission: overrideFinancials ? values.estimated_gross_commission : calcGross,
        estimated_referral_fee: overrideFinancials ? values.estimated_referral_fee : calcFee,
        expected_closing_date: values.expected_closing_date || null,
        agreement_sent_date: values.agreement_sent_date || null,
        agreement_signed_date: values.agreement_signed_date || null,
        agreement_expiration_date: values.agreement_expiration_date || null,
        next_followup_date: values.next_followup_date || null,
        followup_notes: values.followup_notes || null,
        is_draft: isDraft,
      };

      if (values.agent_mode === "existing") {
        payload.outside_agent_id = Number(values.outside_agent_id);
      } else {
        payload.new_agent = {
          full_name: values.new_agent_name,
          phone: values.new_agent_phone || null,
          email: values.new_agent_email || null,
          brokerage_name: values.new_agent_brokerage,
          brokerage_address: values.new_agent_address || null,
          city: values.new_agent_city || null,
          state: values.new_agent_state || null,
          zip_code: values.new_agent_zip || null,
        };
      }

      let saved: Referral;
      if (existingReferral) {
        saved = await apiRequest<Referral>(`/referrals/${existingReferral.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      } else {
        saved = await apiRequest<Referral>("/referrals", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      // Upload attached PDFs if selected
      if (agreementFiles && agreementFiles.length > 0) {
        for (const file of Array.from(agreementFiles)) {
          const fd = new FormData();
          fd.append("file", file);
          fd.append("category", "referral_agreement");
          await apiRequest(`/referrals/${saved.id}/documents`, { method: "POST", body: fd });
        }
      }
      if (supportFiles && supportFiles.length > 0) {
        for (const file of Array.from(supportFiles)) {
          const fd = new FormData();
          fd.append("file", file);
          fd.append("category", "supporting_documents");
          await apiRequest(`/referrals/${saved.id}/documents`, { method: "POST", body: fd });
        }
      }

      router.push(`/referrals/${saved.id}`);
    } catch (e: any) {
      setSubmitError(e.message || "Failed to save referral");
    }
  };

  const inputCls =
    "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-navy-700 focus:outline-none";
  const labelCls = "mb-1 block text-xs font-semibold text-slate-700";

  return (
    <form onSubmit={handleSubmit((v) => onSubmit(v, false))} className="space-y-6">
      {submitError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {submitError}
        </div>
      )}

      {/* SECTION A */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-navy-900">
          Section A — Referral Information
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className={labelCls}>Referral ID</label>
            <input
              type="text"
              disabled
              value={existingReferral ? existingReferral.referral_code : "Auto-generated on save (REF-YYYY-XXXX)"}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
            />
          </div>
          <div>
            <label className={labelCls}>Referral Direction *</label>
            <select {...register("direction")} className={inputCls}>
              <option value="inbound">Inbound Referral</option>
              <option value="outbound">Outbound Referral</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Referral Date *</label>
            <input type="date" {...register("referral_date")} className={inputCls} />
            {errors.referral_date && (
              <p className="mt-1 text-xs text-rose-600">{errors.referral_date.message}</p>
            )}
          </div>
          <div>
            <label className={labelCls}>Assigned Team Member</label>
            <select {...register("assigned_user_id")} className={inputCls}>
              <option value="">Default (Current User)</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Referral Status *</label>
            <select {...register("referral_status")} className={inputCls}>
              {REFERRAL_STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          {(refStatus === "dead" || refStatus === "cancelled") && (
            <div>
              <label className={labelCls}>Reason for Dead / Cancelled *</label>
              <input
                type="text"
                {...register("status_reason")}
                placeholder="Required reason..."
                className={inputCls}
              />
              {errors.status_reason && (
                <p className="mt-1 text-xs text-rose-600">{errors.status_reason.message}</p>
              )}
            </div>
          )}
          <div className="md:col-span-3">
            <label className={labelCls}>Internal Notes</label>
            <textarea rows={2} {...register("internal_notes")} className={inputCls} />
          </div>
        </div>
      </div>

      {/* SECTION B */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-navy-900">
            Section B — Outside Agent Information
          </h2>
          {!existingReferral && (
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setValue("agent_mode", "existing")}
                className={`rounded-lg px-3 py-1.5 font-medium ${
                  agentMode === "existing"
                    ? "bg-navy-800 text-white"
                    : "border border-slate-200 text-slate-600"
                }`}
              >
                Select Existing Agent
              </button>
              <button
                type="button"
                onClick={() => setValue("agent_mode", "new")}
                className={`rounded-lg px-3 py-1.5 font-medium ${
                  agentMode === "new"
                    ? "bg-navy-800 text-white"
                    : "border border-slate-200 text-slate-600"
                }`}
              >
                + Create New Agent
              </button>
            </div>
          )}
        </div>

        {agentMode === "existing" ? (
          <div>
            <label className={labelCls}>Outside Real Estate Agent *</label>
            <select {...register("outside_agent_id")} className={inputCls}>
              <option value="">-- Choose an outside agent --</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.full_name} — {a.brokerage_name} {a.email ? `(${a.email})` : ""}
                </option>
              ))}
            </select>
            {errors.outside_agent_id && (
              <p className="mt-1 text-xs text-rose-600">{errors.outside_agent_id.message}</p>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className={labelCls}>Agent Full Name *</label>
              <input type="text" {...register("new_agent_name")} className={inputCls} />
              {errors.new_agent_name && (
                <p className="mt-1 text-xs text-rose-600">{errors.new_agent_name.message}</p>
              )}
            </div>
            <div>
              <label className={labelCls}>Phone Number</label>
              <input type="text" {...register("new_agent_phone")} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Email Address</label>
              <input type="email" {...register("new_agent_email")} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Brokerage Name *</label>
              <input type="text" {...register("new_agent_brokerage")} className={inputCls} />
              {errors.new_agent_brokerage && (
                <p className="mt-1 text-xs text-rose-600">{errors.new_agent_brokerage.message}</p>
              )}
            </div>
            <div className="md:col-span-2">
              <label className={labelCls}>Brokerage Address</label>
              <input type="text" {...register("new_agent_address")} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>City</label>
              <input type="text" {...register("new_agent_city")} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>State</label>
              <input type="text" {...register("new_agent_state")} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>ZIP Code</label>
              <input type="text" {...register("new_agent_zip")} className={inputCls} />
            </div>
          </div>
        )}
      </div>

      {/* SECTION C */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-navy-900">
          Section C — Client Information
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className={labelCls}>Client Full Name *</label>
            <input type="text" {...register("client_full_name")} className={inputCls} />
            {errors.client_full_name && (
              <p className="mt-1 text-xs text-rose-600">{errors.client_full_name.message}</p>
            )}
          </div>
          <div>
            <label className={labelCls}>Client Phone</label>
            <input type="text" {...register("client_phone")} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Client Email</label>
            <input type="email" {...register("client_email")} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Referral Type *</label>
            <select {...register("referral_type")} className={inputCls}>
              <option value="buyer">Buyer</option>
              <option value="seller">Seller</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className={labelCls}>Property Address (Optional)</label>
            <input type="text" {...register("property_address")} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Target City</label>
            <input type="text" {...register("target_city")} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Target State</label>
            <input type="text" {...register("target_state")} className={inputCls} />
          </div>
          <div className="md:col-span-3">
            <label className={labelCls}>Additional Client Notes</label>
            <textarea rows={2} {...register("client_notes")} className={inputCls} />
          </div>
        </div>
      </div>

      {/* SECTION D */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-navy-900">
            Section D — Referral Terms
          </h2>
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={overrideFinancials}
              onChange={(e) => setOverrideFinancials(e.target.checked)}
            />
            Manually override calculated amounts
          </label>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className={labelCls}>Referral Percentage (%)</label>
            <input type="number" step="0.1" {...register("referral_percentage")} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Expected Sales Price ($)</label>
            <input type="number" step="100" {...register("expected_sales_price")} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Estimated Commission Rate (%)</label>
            <input
              type="number"
              step="0.1"
              {...register("estimated_commission_rate")}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Estimated Gross Commission ($)</label>
            <input
              type="number"
              step="0.01"
              disabled={!overrideFinancials}
              {...register("estimated_gross_commission")}
              className={inputCls}
            />
            <span className="text-[11px] text-slate-400">Auto: {formatCurrency(calcGross)}</span>
          </div>
          <div>
            <label className={labelCls}>Estimated Referral Fee ($)</label>
            <input
              type="number"
              step="0.01"
              disabled={!overrideFinancials}
              {...register("estimated_referral_fee")}
              className={inputCls}
            />
            <span className="text-[11px] text-slate-400">Auto: {formatCurrency(calcFee)}</span>
          </div>
          <div>
            <label className={labelCls}>Expected Closing Date</label>
            <input type="date" {...register("expected_closing_date")} className={inputCls} />
          </div>
        </div>
      </div>

      {/* SECTION E */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-navy-900">
          Section E — Agreement & Documents
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <div>
            <label className={labelCls}>Agreement Status</label>
            <select {...register("agreement_status")} className={inputCls}>
              {AGREEMENT_STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Agreement Sent Date</label>
            <input type="date" {...register("agreement_sent_date")} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Agreement Signed Date</label>
            <input type="date" {...register("agreement_signed_date")} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Expiration Date (Optional)</label>
            <input type="date" {...register("agreement_expiration_date")} className={inputCls} />
          </div>
          <div className="md:col-span-2">
            <label className={labelCls}>Upload Agreement PDF(s)</label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-600 hover:bg-slate-100">
              <Upload className="h-4 w-4" />
              <span>
                {agreementFiles && agreementFiles.length > 0
                  ? `${agreementFiles.length} file(s) selected`
                  : "Choose PDF file(s)..."}
              </span>
              <input
                type="file"
                accept=".pdf"
                multiple
                className="hidden"
                onChange={(e) => setAgreementFiles(e.target.files)}
              />
            </label>
          </div>
          <div className="md:col-span-2">
            <label className={labelCls}>Additional Supporting Documents (PDF)</label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-600 hover:bg-slate-100">
              <Upload className="h-4 w-4" />
              <span>
                {supportFiles && supportFiles.length > 0
                  ? `${supportFiles.length} file(s) selected`
                  : "Choose supporting PDF(s)..."}
              </span>
              <input
                type="file"
                accept=".pdf"
                multiple
                className="hidden"
                onChange={(e) => setSupportFiles(e.target.files)}
              />
            </label>
          </div>
        </div>
      </div>

      {/* SECTION F */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-navy-900">
          Section F — Follow-Up
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className={labelCls}>Next Follow-up Date</label>
            <input type="date" {...register("next_followup_date")} className={inputCls} />
          </div>
          <div className="md:col-span-2">
            <label className={labelCls}>Follow-up Notes</label>
            <input type="text" {...register("followup_notes")} className={inputCls} />
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={() => router.back()}
          className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Cancel
        </button>
        {!existingReferral && (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleSubmit((v) => onSubmit(v, true))}
            className="rounded-lg border border-navy-200 bg-navy-50 px-4 py-2 text-sm font-medium text-navy-800 hover:bg-navy-100"
          >
            Save as Draft
          </button>
        )}
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-lg bg-navy-800 px-5 py-2 text-sm font-semibold text-white hover:bg-navy-700 disabled:opacity-50"
        >
          {isSubmitting ? "Saving..." : existingReferral ? "Update Referral" : "Create Referral"}
        </button>
      </div>
    </form>
  );
}
