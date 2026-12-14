# Sandra Rathe Team — Referral Management CRM

A production-quality, full-stack Referral Management CRM built for the **Sandra Rathe Team** (South Florida Real Estate).

## Architecture

- **Frontend**: Next.js (App Router), React, TypeScript, Tailwind CSS, Shadcn-style UI components, Lucide Icons, Recharts, React Hook Form + Zod.
- **Backend**: Python FastAPI, Pydantic v2, SQLAlchemy 2.x, Alembic, Uvicorn, ReportLab (PDF), Google Gen AI SDK (`google-genai`), SMTP email service, APScheduler/background task engine.
- **Database**: SQLite with normalized relational schema, foreign keys, indexes, and UTC timestamps.

## Quick Start

See [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md) for full installation and startup instructions.

### Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
alembic upgrade head
python -m app.database.init_db
uvicorn app.main:app --reload --port 8000
```

### Frontend
```powershell
cd frontend
npm install
copy .env.local.example .env.local
npm run dev
```

## Documentation

- [Project Overview & Architecture](docs/PROJECT_OVERVIEW.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Setup & Backup Guide](docs/SETUP_GUIDE.md)
- [Development Progress](DEVELOPMENT_PROGRESS.md)
