# Backend API Documentation (`/api/v1`)

All endpoints except `/auth/login` and `/health` require a valid Bearer JWT token.
Interactive Swagger UI is available at `http://localhost:8000/docs`.

## Endpoint Modules

- **Auth (`/api/v1/auth`)**: `POST /login`, `POST /logout`, `GET /me`, `GET /users`, `POST /users`, `PUT /users/{id}`
- **Dashboard (`/api/v1/dashboard`)**: `GET /summary`, `GET /charts`, `GET /recent-referrals`, `GET /pending-agreements`, `GET /followup-required`
- **Referrals (`/api/v1/referrals`)**: `GET /`, `POST /`, `GET /{id}`, `PUT /{id}`, `DELETE /{id}`, `PATCH /{id}/status`
- **Agents (`/api/v1/agents`)**: `GET /`, `POST /`, `GET /{id}`, `PUT /{id}`
- **Documents (`/api/v1`)**: `POST /referrals/{id}/documents`, `GET /referrals/{id}/documents`, `GET /documents/{id}/download`, `GET /documents/{id}/preview`, `PATCH /documents/{id}`, `DELETE /documents/{id}`
- **Emails (`/api/v1`)**: `POST /referrals/{id}/emails/send`, `GET /referrals/{id}/emails`, `GET /email-templates`, `POST /email-templates`, `PUT /email-templates/{id}`, `DELETE /email-templates/{id}`
- **Activities & Notes (`/api/v1`)**: `GET /referrals/{id}/activities`, `GET /referrals/{id}/notes`, `POST /referrals/{id}/notes`
- **Commissions (`/api/v1`)**: `GET /commissions`, `GET /commissions/summary`, `GET /referrals/{id}/commissions`, `POST /referrals/{id}/commissions`, `POST /commissions/{id}/payments`, `DELETE /payments/{id}`
- **Tasks & Automations (`/api/v1/tasks`)**: `GET /`, `POST /`, `PATCH /{id}/complete`, `POST /run-reminders`
- **Reports (`/api/v1/reports`)**: `POST /referrals/pdf`, `POST /inbound/pdf`, `POST /outbound/pdf`, `GET /referrals/{id}/pdf`, `POST /commissions/pdf`
- **AI (`/api/v1/ai`)**: `GET /status`, `POST /generate-email`, `POST /improve-email`, `POST /summarize-referral`, `POST /suggest-followup`, `POST /management-summary`
- **Settings (`/api/v1/settings`)**: `GET /`, `PUT /`, `POST /logo`, `GET /logo`, `POST /backup`, `POST /test-smtp`
