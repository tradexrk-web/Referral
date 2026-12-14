# Deployment Guide — GitHub, Render (Backend) & Vercel (Frontend)

## 1. Push Code to GitHub

Run these commands inside `Sandra-Referral-CRM/`:

```powershell
cd "g:\Tark ai training\Sandra-Referral-CRM"
git init
git add .
git commit -m "Initial commit: Sandra Rathe Team Referral Management CRM"
git branch -M main
git remote add origin https://github.com/<YOUR_USERNAME>/<YOUR_REPO>.git
git push -u origin main
```

> **Note:** `.env`, `.env.local`, `.venv/`, `node_modules/`, `.next/`, and local `*.db` files are excluded by `.gitignore` so secrets are never pushed to GitHub.

---

## 2. Deploy Backend on Render

1. Log in to [Render](https://render.com) and click **New → Blueprint** (or **New → Web Service**).
2. Connect your GitHub repository. Render will automatically detect [`render.yaml`](../render.yaml).
3. Set the prompted secret environment variables in Render Dashboard:
   - `INITIAL_ADMIN_PASSWORD`: Strong initial admin password (e.g. `ChangeMe123!`)
   - `GEMINI_API_KEY`: *(Optional)* Your Google Gemini API key
   - `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`: *(Optional)* SMTP credentials (or configure later in CRM **Settings**)
   - `CORS_ORIGINS`: Add your Vercel production URL (e.g. `https://sandra-referral-crm.vercel.app`)
4. Deploy! Once live, note your Render backend URL, e.g.:
   `https://sandra-referral-crm-api.onrender.com`
   Verify health at `https://sandra-referral-crm-api.onrender.com/health`.

> **Persistent Storage Note (SQLite & PDFs on Render):**
> On Render's free tier, the container filesystem resets on redeploy/spin-down. For production persistence on Render, attach a **Persistent Disk** mounted at `/var/data` (paid plan) and set:
> - `DATABASE_URL=sqlite:////var/data/referral_crm.db`
> - `UPLOAD_DIR=/var/data/uploads/referrals`
> - `REPORTS_DIR=/var/data/generated_reports`
> - `BRANDING_DIR=/var/data/uploads/branding`
> - `BACKUPS_DIR=/var/data/backups`

---

## 3. Deploy Frontend on Vercel

1. Log in to [Vercel](https://vercel.com) and click **Add New → Project**.
2. Import the same GitHub repository.
3. Set **Root Directory** to `frontend`.
4. Add Environment Variable:
   - `NEXT_PUBLIC_API_URL` = `https://<your-render-service>.onrender.com/api/v1`
5. Click **Deploy**.

Once deployed, open your Vercel URL and sign in with `INITIAL_ADMIN_EMAIL` (`admin@sandraratheteam.com`) and your `INITIAL_ADMIN_PASSWORD`.
