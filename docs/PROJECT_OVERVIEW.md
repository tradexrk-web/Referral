# Project Overview & Architecture

## 1. Architecture Overview

The **Sandra Rathe Team Referral Management CRM** is a decoupled two-tier web application:

- **Frontend (`frontend/`)**: Next.js App Router (TypeScript, React, Tailwind CSS, Lucide Icons, Recharts, React Hook Form, Zod). Communicates exclusively with the FastAPI backend via REST APIs (`NEXT_PUBLIC_API_URL`). No business logic or database access resides in Next.js API routes.
- **Backend (`backend/`)**: Python FastAPI application with modular separation:
  - `app/core/`: Settings (`pydantic-settings`), JWT auth, password hashing, CORS, exception handling.
  - `app/database/`: SQLAlchemy engine/session, SQLite PRAGMA foreign_keys enforcement, `init_db.py` seed script.
  - `app/models/`: 13 normalized SQLAlchemy ORM models.
  - `app/schemas/`: Pydantic v2 request/response schemas.
  - `app/api/v1/`: Modular REST routers (auth, dashboard, referrals, agents, documents, emails, templates, commissions, reports, tasks, ai, settings).
  - `app/services/`: Business logic (referral ID generator, activity logger, PDF ReportLab generator, SMTP email service, Gemini AI service, background automation scheduler, backup service).
- **Storage**:
  - SQLite database file (`backend/referral_crm.db`) with Alembic migrations.
  - Local filesystem storage for uploaded PDFs (`backend/uploads/referrals/{referral_id}/`), company logo (`backend/uploads/branding/`), and generated PDF reports (`backend/generated_reports/`).

## 2. Frontend Page Structure

- `/login` — Authentication screen
- `/` (Dashboard) — 10 live KPI cards (clickable to filtered referrals), 5 Recharts visualizations, Recent Referrals, Pending Agreements, Follow-up Required, Date & Direction filters, PDF export
- `/referrals/inbound` — Inbound referrals table, filters, search, sort, Create/Edit/Delete/PDF/Email actions
- `/referrals/outbound` — Outbound referrals table, filters, search, sort, Create/Edit/Delete/PDF/Email actions
- `/referrals/new` — Unified multi-section Create Referral form (supports `?direction=inbound|outbound`)
- `/referrals/[id]` — Individual Referral Detail page with 8 tabs: Overview, Agent Information, Client Information, Documents, Emails, Notes, Activity Timeline, Commission
- `/referrals/[id]/edit` — Edit Referral form
- `/agents` — Outside Agent Directory with referral counts & stats
- `/agents/[id]` — Agent detail with associated inbound & outbound referrals
- `/follow-ups` — Follow-up Center (Due Today, Overdue, Upcoming, Completed)
- `/email-templates` — Reusable email templates manager with dynamic placeholders
- `/commissions` — Commission overview dashboard & payment tracking
- `/reports` — Filterable PDF report builder & preview/download center
- `/settings` — Branding, Logo upload, SMTP config, Gemini AI config, Preferences, Reminders, Users, Database Backup
