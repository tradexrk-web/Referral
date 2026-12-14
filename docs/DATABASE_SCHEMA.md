# Database Schema Plan (SQLite + SQLAlchemy)

All timestamps are stored in UTC internally and formatted in the configured application timezone on display. Foreign keys are enforced (`PRAGMA foreign_keys=ON`).

## Tables (13 Core Tables)

1. **`users`**
   - `id`, `email` (unique, indexed), `full_name`, `hashed_password`, `role` (`admin` | `manager` | `agent`), `is_active`, `created_at`, `updated_at`
2. **`outside_agents`**
   - `id`, `full_name` (indexed), `phone`, `email` (indexed), `brokerage_name` (indexed), `brokerage_address`, `city`, `state`, `zip_code`, `notes`, `is_demo`, `created_at`, `updated_at`
3. **`referrals`**
   - `id`, `referral_code` (unique, indexed, e.g. `REF-2026-0001`), `direction` (`inbound` | `outbound`, indexed)
   - `referral_date`, `assigned_user_id` (FK `users.id`), `outside_agent_id` (FK `outside_agents.id`)
   - Client fields: `client_full_name`, `client_phone`, `client_email`, `referral_type` (`buyer` | `seller` | `other`), `property_address`, `target_city`, `target_state`, `client_notes`
   - Terms: `referral_percentage`, `expected_sales_price`, `estimated_commission_rate`, `estimated_gross_commission`, `estimated_referral_fee`, `expected_closing_date`
   - Independent statuses: `agreement_status` (`not_sent`, `draft`, `sent_awaiting_signature`, `partially_signed`, `fully_signed`, `declined`, `expired`), `referral_status` (`new`, `pending`, `active`, `under_contract`, `closed`, `dead`, `cancelled`)
   - Status metadata: `agreement_sent_date`, `agreement_signed_date`, `agreement_expiration_date`, `status_reason` (required for `dead` / `cancelled`)
   - Follow-up: `next_followup_date`, `followup_notes`, `last_contact_date`
   - Meta: `internal_notes`, `is_draft`, `is_demo`, `created_by_id` (FK `users.id`), `created_at`, `updated_at`
4. **`referral_documents`**
   - `id`, `referral_id` (FK `referrals.id`, cascade), `file_name`, `stored_file_name`, `file_path`, `file_size`, `mime_type`, `category` (`referral_agreement`, `signed_agreement`, `supporting_documents`, `closing_documents`, `other`), `is_signed`, `version`, `replaces_document_id` (self FK), `is_archived`, `uploaded_by_id` (FK `users.id`), `uploaded_at`
5. **`referral_emails`**
   - `id`, `referral_id` (FK `referrals.id`, cascade), `sender_email`, `recipient_email`, `cc_emails`, `bcc_emails`, `subject`, `body_html`, `attachment_document_ids` (JSON), `delivery_status` (`sent` | `failed` | `draft`), `error_message`, `sent_by_id` (FK `users.id`), `sent_at`
6. **`referral_notes`**
   - `id`, `referral_id` (FK `referrals.id`, cascade), `user_id` (FK `users.id`), `content`, `created_at`
7. **`referral_activities`**
   - `id`, `referral_id` (FK `referrals.id`, cascade), `user_id` (FK `users.id`), `action_type`, `description`, `metadata_json`, `created_at`
8. **`referral_tasks`**
   - `id`, `referral_id` (FK `referrals.id`, cascade), `title`, `description`, `task_type` (`manual` | `auto_agreement_2d` | `auto_agreement_5d` | `auto_inactive_7d` | `auto_closing_7d` | `auto_followup` | `auto_commission_due` | `auto_commission_overdue`), `due_date`, `status` (`pending` | `completed` | `dismissed`), `assigned_user_id` (FK `users.id`), `completed_at`, `completed_by_id` (FK `users.id`), `dedupe_key` (unique nullable), `created_at`
9. **`referral_commissions`**
   - `id`, `referral_id` (unique FK `referrals.id`, cascade), `direction_type` (`payable` | `receivable`), `expected_sales_price`, `actual_sales_price`, `commission_percentage`, `gross_commission`, `referral_percentage`, `expected_referral_fee`, `actual_referral_fee`, `payment_due_date`, `payment_received_date`, `payment_status` (`not_due`, `pending`, `partially_paid`, `paid`, `overdue`, `waived`), `notes`, `updated_at`
10. **`referral_payments`**
    - `id`, `commission_id` (FK `referral_commissions.id`, cascade), `amount`, `payment_date`, `payment_method`, `reference_number`, `notes`, `recorded_by_id` (FK `users.id`), `created_at`
11. **`email_templates`**
    - `id`, `name` (unique), `slug` (unique), `subject`, `body_html`, `is_system`, `created_at`, `updated_at`
12. **`notification_logs`**
    - `id`, `referral_id` (FK `referrals.id`, nullable), `channel` (`in_app` | `email` | `ai`), `event_type`, `message`, `status`, `is_read`, `created_at`
13. **`app_settings`**
    - `id`, `key` (unique, indexed), `value`, `value_type`, `updated_at`
