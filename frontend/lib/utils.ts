import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(value?: number | null): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "$0.00";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatDate(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatLabel(raw?: string | null): string {
  if (!raw) return "—";
  return raw
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export const AGREEMENT_STATUS_OPTIONS = [
  { value: "not_sent", label: "Not Sent" },
  { value: "draft", label: "Draft" },
  { value: "sent_awaiting_signature", label: "Sent – Awaiting Signature" },
  { value: "partially_signed", label: "Partially Signed" },
  { value: "fully_signed", label: "Fully Signed" },
  { value: "declined", label: "Declined" },
  { value: "expired", label: "Expired" },
];

export const REFERRAL_STATUS_OPTIONS = [
  { value: "new", label: "New" },
  { value: "pending", label: "Pending" },
  { value: "active", label: "Active" },
  { value: "under_contract", label: "Under Contract" },
  { value: "closed", label: "Closed" },
  { value: "dead", label: "Dead" },
  { value: "cancelled", label: "Cancelled" },
];

export const DOCUMENT_CATEGORY_OPTIONS = [
  { value: "referral_agreement", label: "Referral Agreement" },
  { value: "signed_agreement", label: "Signed Agreement" },
  { value: "supporting_documents", label: "Supporting Documents" },
  { value: "closing_documents", label: "Closing Documents" },
  { value: "other", label: "Other" },
];

export const PAYMENT_STATUS_OPTIONS = [
  { value: "not_due", label: "Not Due" },
  { value: "pending", label: "Pending" },
  { value: "partially_paid", label: "Partially Paid" },
  { value: "paid", label: "Paid" },
  { value: "overdue", label: "Overdue" },
  { value: "waived", label: "Waived" },
];

export function htmlToPlainText(html?: string | null): string {
  if (!html) return "";
  return html
    .replace(/<\/p>\s*<p[^>]*>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/li>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<\/?(p|div|ul|ol|strong|b|em|i|h[1-6]|span)[^>]*>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function plainTextToHtml(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  // If user already pasted HTML tags, preserve them
  if (/<(p|div|br|ul|ol|table)\b/i.test(trimmed)) {
    return trimmed;
  }
  const escapeHtml = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return trimmed
    .split(/\n{2,}/)
    .map((para) => `<p>${escapeHtml(para).replace(/\n/g, "<br/>")}</p>`)
    .join("\n");
}

export const EMAIL_PLACEHOLDERS = [
  { label: "Agent Name", token: "{{agent_name}}" },
  { label: "Client Name", token: "{{client_name}}" },
  { label: "Brokerage", token: "{{brokerage_name}}" },
  { label: "Referral ID", token: "{{referral_id}}" },
  { label: "Referral %", token: "{{referral_percentage}}" },
  { label: "Referral Date", token: "{{referral_date}}" },
  { label: "Property / Area", token: "{{property_address}}" },
  { label: "Expected Closing", token: "{{expected_closing_date}}" },
];
