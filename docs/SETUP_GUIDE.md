# Setup, Configuration & Backup Guide

## 1. Prerequisites
- Python 3.11+ (tested on Python 3.15)
- Node.js 18+ & npm

## 2. Backend Setup
```powershell
cd Sandra-Referral-CRM\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
alembic upgrade head
python -m app.database.init_db
uvicorn app.main:app --reload --port 8000
```

## 3. Frontend Setup
```powershell
cd Sandra-Referral-CRM\frontend
npm install
copy .env.local.example .env.local
npm run dev
```
Open `http://localhost:3000`.

## 4. Environment Variables

### Backend (`backend/.env`)
- `SECRET_KEY`: Random 32+ char JWT secret
- `DATABASE_URL`: `sqlite:///./referral_crm.db`
- `CORS_ORIGINS`: `http://localhost:3000`
- `GEMINI_API_KEY`: Optional Google Gemini API key
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`, `SMTP_USE_TLS`: Optional SMTP configuration (can also be configured in Settings)

### Frontend (`frontend/.env.local`)
- `NEXT_PUBLIC_API_URL`: `http://localhost:8000/api/v1`

## 5. Database Backup & Restore
- **Backup via UI**: Go to **Settings → Database Backup** and click **Download Backup** (creates a consistent SQLite backup file).
- **Manual Backup**: Copy `backend/referral_crm.db` and `backend/uploads/` to a safe location while the backend is idle.
- **Restore**: Stop the backend, replace `backend/referral_crm.db` with your backup file, and restart Uvicorn.
