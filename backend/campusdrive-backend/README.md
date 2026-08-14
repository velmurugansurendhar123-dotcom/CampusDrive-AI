# CampusDrive AI — FastAPI Backend

Smart Placement & Eligibility Management System backend. Pairs with the React + Vite + TypeScript frontend.

## Quick Start (3 commands)

```bash
pip install -r requirements.txt
python -m app.seed.seed_data
uvicorn app.main:app --reload
```

- API runs at **http://localhost:8000**
- Interactive docs (test every endpoint in the browser): **http://localhost:8000/docs**

## Demo Logins (created by the seed script)

| Role        | Email                              | Password    |
|-------------|------------------------------------|-------------|
| Admin       | admin@campusdrive.ai               | Admin@123   |
| Coordinator | coordinator@campusdrive.ai         | Coord@123   |
| Student     | (printed by seed script)           | Student@123 |

The student email is printed when you run the seed script (it's the first generated student).

## Connecting Your Frontend

In your frontend's Axios service layer, set the base URL:

```ts
// src/services/api.ts (or wherever your axios instance lives)
import axios from "axios";

export const api = axios.create({
  baseURL: "http://localhost:8000/api/v1",
});

// Attach the JWT to every request after login
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Optional: auto-logout on 401
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem("access_token");
      window.location.href = "/login";
    }
    return Promise.reject(err);
  }
);
```

On login, store the token:

```ts
const { data } = await api.post("/auth/login", { email, password, remember_me });
localStorage.setItem("access_token", data.access_token);
localStorage.setItem("refresh_token", data.refresh_token);
// data.user contains { id, full_name, email, role, ... } → use role for routing
```

CORS is already configured for Vite's dev server (`http://localhost:5173`).

## API Map (all under /api/v1)

| Area          | Endpoints |
|---------------|-----------|
| Auth          | POST /auth/login, /auth/refresh, /auth/forgot-password, /auth/reset-password, /auth/change-password, /auth/logout, GET /auth/me |
| Students      | GET /students (search, filters, sort, pagination), GET/POST/PUT/DELETE /students/{id}, POST /students/bulk-delete, POST /students/bulk-import (CSV), GET /students/bulk-export/csv |
| Companies     | GET /companies, GET/POST/PUT/DELETE /companies/{id} |
| Eligibility   | POST /eligibility/rules, GET /eligibility/rules/{company_id}, POST /eligibility/calculate/{company_id}, GET /eligibility/download/{company_id}/excel, GET /eligibility/download/{company_id}/pdf |
| Registrations | GET /registrations, POST /registrations, PATCH /registrations/{id}/status, DELETE /registrations/{id} |
| Dashboard     | GET /dashboard/stats, GET /dashboard/charts |
| Analytics     | GET /analytics/company-wise-placement, /department-wise-placement, /package-stats, /monthly-drive-stats, /cgpa-vs-placement |
| Reports       | GET /reports/eligible?company_id=&fmt=excel\|pdf, /reports/registered, /reports/placed, /reports/department?department=, /reports/company |
| Notifications | GET /notifications, POST /notifications, PATCH /notifications/{id}/read, PATCH /notifications/read-all |
| Admin         | GET/POST /admin/users, PUT/DELETE /admin/users/{id}, GET /admin/departments |
| Uploads       | POST /uploads/resume/{student_id}, POST /uploads/photo/{student_id} |

## Eligibility Rule Format

The Rule Builder sends conditions like this:

```json
{
  "company_id": "<uuid>",
  "conditions": [
    { "field": "cgpa", "operator": ">=", "value": 7.5, "logic": "AND" },
    { "field": "tenth_percentage", "operator": ">=", "value": 75, "logic": "AND" },
    { "field": "twelfth_percentage", "operator": ">=", "value": 75, "logic": "AND" },
    { "field": "standing_arrears", "operator": "==", "value": 0, "logic": "AND" },
    { "field": "department", "operator": "IN", "value": ["CSE", "AI&ML", "IT"], "logic": "AND" }
  ]
}
```

- **Fields:** cgpa, tenth_percentage, twelfth_percentage, standing_arrears, history_arrears, department, section, batch, gender
- **Operators:** `>=` `<=` `>` `<` `==` `!=` `IN` `NOT_IN`
- **logic** connects each condition to the previous one (AND / OR)

Then `POST /eligibility/calculate/{company_id}` returns eligible/not-eligible lists + percentage, and the download endpoints give Excel/PDF.

## Registration Pipeline

Stages: `eligible → registered → assessment → technical → hr → offer → joined` (plus `rejected`, `not_registered`).
Moving a student to **offer/joined** automatically marks them **placed**; every change is recorded in the registration's `timeline` for the status timeline UI.

## Role Permissions

- **Admin** — everything, plus user/role management under /admin
- **Coordinator** — manage students, companies, rules, registrations, reports
- **Student** — view companies/notifications, register themselves, see only their own registrations

## Production Notes

1. Copy `.env.example` → `.env` and set a long random `SECRET_KEY`
2. For a real deployment, switch `DATABASE_URL` to PostgreSQL and use Alembic migrations instead of `create_all`
3. Wire an email provider (SMTP/SendGrid) in `auth.py` → `forgot_password` (the reset token is currently printed to the server console for local testing)
4. Change the seeded default passwords

## Project Structure

```
app/
├── main.py               # FastAPI app, CORS, router registration
├── core/                 # config, database, security (JWT + bcrypt)
├── models/               # SQLAlchemy models
├── schemas/              # Pydantic request/response schemas
├── api/
│   ├── deps.py           # auth dependencies, role guards
│   └── routes/           # one file per feature area
├── services/
│   ├── eligibility_engine.py   # dynamic rule evaluation
│   └── report_generator.py     # Excel + PDF generation
└── seed/seed_data.py     # realistic demo data + demo logins
```
