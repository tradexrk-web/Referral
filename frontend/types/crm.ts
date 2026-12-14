export type UserRole = "admin" | "manager" | "agent";

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface OutsideAgent {
  id: number;
  full_name: string;
  phone?: string | null;
  email?: string | null;
  brokerage_name: string;
  brokerage_address?: string | null;
  city?: string | null;
  state?: string | null;
  zip_code?: string | null;
  notes?: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  inbound_count: number;
  outbound_count: number;
  active_count: number;
  closed_count: number;
  dead_count: number;
}

export type ReferralDirection = "inbound" | "outbound";

export type AgreementStatus =
  | "not_sent"
  | "draft"
  | "sent_awaiting_signature"
  | "partially_signed"
  | "fully_signed"
  | "declined"
  | "expired";

export type ReferralStatus =
  | "new"
  | "pending"
  | "active"
  | "under_contract"
  | "closed"
  | "dead"
  | "cancelled";

export interface Referral {
  id: number;
  referral_code: string;
  direction: ReferralDirection;
  referral_date: string;
  assigned_user_id?: number | null;
  assigned_user_name?: string | null;
  outside_agent_id: number;
  outside_agent?: OutsideAgent | null;

  client_full_name: string;
  client_phone?: string | null;
  client_email?: string | null;
  referral_type: "buyer" | "seller" | "other";
  property_address?: string | null;
  target_city?: string | null;
  target_state?: string | null;
  client_notes?: string | null;

  referral_percentage: number;
  expected_sales_price: number;
  estimated_commission_rate: number;
  estimated_gross_commission: number;
  estimated_referral_fee: number;
  expected_closing_date?: string | null;

  agreement_status: AgreementStatus;
  referral_status: ReferralStatus;
  agreement_sent_date?: string | null;
  agreement_signed_date?: string | null;
  agreement_expiration_date?: string | null;
  status_reason?: string | null;

  next_followup_date?: string | null;
  followup_notes?: string | null;
  last_contact_date?: string | null;

  internal_notes?: string | null;
  is_draft: boolean;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface PaginatedReferrals {
  items: Referral[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface ReferralDocument {
  id: number;
  referral_id: number;
  file_name: string;
  file_size: number;
  mime_type: string;
  category: string;
  is_signed: boolean;
  version: number;
  replaces_document_id?: number | null;
  is_archived: boolean;
  uploaded_by_id?: number | null;
  uploaded_by_name?: string | null;
  uploaded_at: string;
}

export interface ReferralEmail {
  id: number;
  referral_id: number;
  sender_email: string;
  recipient_email: string;
  cc_emails?: string | null;
  bcc_emails?: string | null;
  subject: string;
  body_html: string;
  attachment_document_ids?: string | null;
  delivery_status: "sent" | "failed" | "draft";
  error_message?: string | null;
  sent_by_id?: number | null;
  sent_by_name?: string | null;
  sent_at: string;
}

export interface EmailTemplate {
  id: number;
  name: string;
  slug: string;
  subject: string;
  body_html: string;
  is_system: boolean;
  created_at: string;
  updated_at: string;
}

export interface ReferralNote {
  id: number;
  referral_id: number;
  user_id?: number | null;
  user_name?: string | null;
  content: string;
  created_at: string;
}

export interface ReferralActivity {
  id: number;
  referral_id: number;
  user_id?: number | null;
  user_name?: string | null;
  action_type: string;
  description: string;
  metadata_json?: string | null;
  created_at: string;
}

export interface ReferralPayment {
  id: number;
  commission_id: number;
  amount: number;
  payment_date: string;
  payment_method?: string | null;
  reference_number?: string | null;
  notes?: string | null;
  recorded_by_id?: number | null;
  created_at: string;
}

export interface ReferralCommission {
  id: number;
  referral_id: number;
  referral_code?: string | null;
  client_full_name?: string | null;
  outside_agent_name?: string | null;
  brokerage_name?: string | null;
  direction?: string | null;
  direction_type: "payable" | "receivable";
  expected_sales_price: number;
  actual_sales_price?: number | null;
  commission_percentage: number;
  gross_commission: number;
  referral_percentage: number;
  expected_referral_fee: number;
  actual_referral_fee?: number | null;
  total_paid: number;
  outstanding_amount: number;
  payment_due_date?: string | null;
  payment_received_date?: string | null;
  payment_status: "not_due" | "pending" | "partially_paid" | "paid" | "overdue" | "waived";
  notes?: string | null;
  updated_at: string;
  payments: ReferralPayment[];
}

export interface ReferralTask {
  id: number;
  referral_id: number;
  referral_code?: string | null;
  client_full_name?: string | null;
  outside_agent_name?: string | null;
  title: string;
  description?: string | null;
  task_type: string;
  due_date: string;
  status: "pending" | "completed" | "dismissed";
  assigned_user_id?: number | null;
  completed_at?: string | null;
  created_at: string;
}

export interface NotificationLog {
  id: number;
  referral_id?: number | null;
  channel: string;
  event_type: string;
  message: string;
  status: string;
  is_read: boolean;
  created_at: string;
}
