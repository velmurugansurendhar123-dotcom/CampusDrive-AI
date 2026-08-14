"""
CampusDrive AI - FastAPI backend entry point.
Run with:  uvicorn app.main:app --reload
Docs at:   http://localhost:8000/docs
"""
import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.core.config import settings
from app.core.database import Base, engine
import app.models  # noqa: F401  (registers all models)

from app.api.routes import (
    departments as departments_module,
    auth, students, companies, eligibility, registrations,
    dashboard, analytics, reports, notifications, admin, uploads, calendar, passport,
)

# Create tables on startup (for production, switch to Alembic migrations)
Base.metadata.create_all(bind=engine)

# Tiny auto-migration: add new registration columns on existing SQLite databases
try:
    from sqlalchemy import text as _text
    with engine.connect() as _conn:
        cols = [row[1] for row in _conn.execute(_text("PRAGMA table_info(registrations)"))]
        if "source" not in cols:
            _conn.execute(_text("ALTER TABLE registrations ADD COLUMN source VARCHAR DEFAULT 'portal'"))
        if "verified" not in cols:
            _conn.execute(_text("ALTER TABLE registrations ADD COLUMN verified BOOLEAN DEFAULT 0"))
        scols = [row[1] for row in _conn.execute(_text("PRAGMA table_info(students)"))]
        if "register_number" not in scols:
            _conn.execute(_text("ALTER TABLE students ADD COLUMN register_number VARCHAR"))
        ccols = [row[1] for row in _conn.execute(_text("PRAGMA table_info(companies)"))]
        if "confirmation_form_url" not in ccols:
            _conn.execute(_text("ALTER TABLE companies ADD COLUMN confirmation_form_url VARCHAR"))
        if "roles" not in ccols:
            _conn.execute(_text("ALTER TABLE companies ADD COLUMN roles JSON"))
        if "pipeline_stages" not in ccols:
            _conn.execute(_text("ALTER TABLE companies ADD COLUMN pipeline_stages JSON"))
        _conn.execute(_text("UPDATE companies SET roles = '[]' WHERE roles IS NULL"))
        _conn.execute(_text("UPDATE companies SET pipeline_stages = '[]' WHERE pipeline_stages IS NULL"))
        # One-time: old enum rows stored UPPERCASE names; dynamic stages are lowercase keys
        _conn.execute(_text("UPDATE registrations SET status = LOWER(status) WHERE status != LOWER(status)"))
        if "company_reg_number" not in cols:
            _conn.execute(_text("ALTER TABLE registrations ADD COLUMN company_reg_number VARCHAR"))
        if "proof_url" not in cols:
            _conn.execute(_text("ALTER TABLE registrations ADD COLUMN proof_url VARCHAR"))
        scols2 = [row[1] for row in _conn.execute(_text("PRAGMA table_info(students)"))]
        if "is_blocked" not in scols2:
            _conn.execute(_text("ALTER TABLE students ADD COLUMN is_blocked BOOLEAN DEFAULT 0"))
        if "block_reason" not in scols2:
            _conn.execute(_text("ALTER TABLE students ADD COLUMN block_reason VARCHAR"))
        if "block_history" not in scols2:
            _conn.execute(_text("ALTER TABLE students ADD COLUMN block_history JSON"))
        if "coordinator_id" not in scols2:
            _conn.execute(_text("ALTER TABLE students ADD COLUMN coordinator_id VARCHAR"))
        if "is_deleted" not in scols2:
            _conn.execute(_text("ALTER TABLE students ADD COLUMN is_deleted BOOLEAN DEFAULT 0"))
        if "portal_access" not in scols2:
            _conn.execute(_text("ALTER TABLE students ADD COLUMN portal_access BOOLEAN DEFAULT 1"))
        _conn.execute(_text("UPDATE students SET portal_access = 1 WHERE portal_access IS NULL"))
        ccols = [row[1] for row in _conn.execute(_text("PRAGMA table_info(companies)"))]
        if "confirmation_fields" not in ccols:
            _conn.execute(_text("ALTER TABLE companies ADD COLUMN confirmation_fields JSON"))
        # backfill NULL -> empty list so existing drives serialize cleanly
        _conn.execute(_text("UPDATE companies SET confirmation_fields = '[]' WHERE confirmation_fields IS NULL"))
        rcols = [row[1] for row in _conn.execute(_text("PRAGMA table_info(registrations)"))]
        if "form_responses" not in rcols:
            _conn.execute(_text("ALTER TABLE registrations ADD COLUMN form_responses JSON"))
        _conn.execute(_text("UPDATE registrations SET form_responses = '{}' WHERE form_responses IS NULL"))
        _conn.execute(_text("UPDATE students SET is_blocked = 0 WHERE is_blocked IS NULL"))
        _conn.execute(_text("UPDATE students SET is_deleted = 0 WHERE is_deleted IS NULL"))
        # One-time: purge orphaned eligibility rules / registrations whose company was deleted
        _conn.execute(_text("DELETE FROM eligibility_rules WHERE company_id IS NOT NULL AND company_id NOT IN (SELECT id FROM companies)"))
        _conn.execute(_text("DELETE FROM registrations WHERE company_id NOT IN (SELECT id FROM companies)"))
        ucols = [row[1] for row in _conn.execute(_text("PRAGMA table_info(users)"))]
        if "last_login" not in ucols:
            _conn.execute(_text("ALTER TABLE users ADD COLUMN last_login DATETIME"))
        alcols = [row[1] for row in _conn.execute(_text("PRAGMA table_info(audit_logs)"))]
        if "ip_address" not in alcols:
            _conn.execute(_text("ALTER TABLE audit_logs ADD COLUMN ip_address VARCHAR"))
        if "module" not in alcols:
            _conn.execute(_text("ALTER TABLE audit_logs ADD COLUMN module VARCHAR DEFAULT 'General'"))
        _conn.commit()
except Exception as _e:
    print(f"[migration] note: {_e}")

app = FastAPI(
    title=settings.PROJECT_NAME,
    version="1.0.0",
    description="Smart Placement & Eligibility Management System API",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve uploaded files (resumes, photos)
os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=settings.UPLOAD_DIR), name="uploads")

# Register all routers under /api/v1
for router in (
    auth.router, students.router, companies.router, eligibility.router,
    registrations.router, dashboard.router, analytics.router, reports.router,
    notifications.router, admin.router, uploads.router, calendar.router, passport.router,
    departments_module.router,
):
    app.include_router(router, prefix=settings.API_V1_PREFIX)


# ---------- Deadline reminder background job (two tiers) ----------
import threading
import time as _time
from datetime import datetime, timedelta


def run_deadline_checks():
    """Tier 1 (48h): broadcast reminder notification, once per drive.
    Tier 2 (8h): URGENT notification + email eligible students who have
    NOT registered yet, with a one-click register link. Once per drive."""
    from app.core.database import SessionLocal
    from app.models.company import Company, DriveStatus
    from app.models.notification import Notification, NotificationType
    from app.models.student import Student
    from app.models.registration import Registration
    from app.models.eligibility import EligibilityRule
    from app.services.eligibility_engine import evaluate_students
    from app.services.email_service import send_deadline_urgent_bulk
    from app.core.security import create_quick_register_token
    from app.core.config import settings

    db = SessionLocal()
    try:
        now = datetime.utcnow()
        open_drives = db.query(Company).filter(
            Company.deadline.isnot(None),
            Company.deadline > now,
            Company.status.in_([DriveStatus.ACTIVE, DriveStatus.UPCOMING]),
        ).all()

        for company in open_drives:
            hours_left = (company.deadline - now).total_seconds() / 3600
            deadline_text = company.deadline.strftime("%d %b %Y, %I:%M %p") + " UTC"

            # ----- Tier 1: 48-hour reminder notification -----
            if hours_left <= 48:
                title = f"Deadline soon: {company.name}"
                if not db.query(Notification).filter(Notification.title == title).first():
                    db.add(Notification(
                        title=title,
                        message=(
                            f"Registration for {company.name} ({company.role}, {company.package} LPA) "
                            f"closes on {deadline_text}. Register now!"
                        ),
                        type=NotificationType.DEADLINE_ALERT,
                    ))
                    db.commit()

            # ----- Tier 2: 8-hour URGENT push to eligible-but-unregistered -----
            if hours_left <= 8:
                title = f"Last hours: {company.name} registration closing!"
                if db.query(Notification).filter(Notification.title == title).first():
                    continue  # already handled this drive

                # Only remind for drives whose alert campaign was actually sent
                from app.models.email_log import EmailLog
                alert_was_sent = db.query(EmailLog).filter(
                    EmailLog.company_id == company.id,
                    EmailLog.kind == "drive_alert",
                    EmailLog.status == "sent",
                ).first()
                if not alert_was_sent:
                    continue

                rule = (
                    db.query(EligibilityRule)
                    .filter(EligibilityRule.company_id == company.id)
                    .order_by(EligibilityRule.created_at.desc())
                    .first()
                )
                all_students = db.query(Student).all()
                eligible, _ = evaluate_students(all_students, rule.conditions if rule else [])
                registered_ids = {
                    r.student_id for r in
                    db.query(Registration).filter(Registration.company_id == company.id).all()
                }
                pending = [s for s in eligible if s.id not in registered_ids]

                db.add(Notification(
                    title=title,
                    message=(
                        f"Only a few hours left! {company.name} ({company.role}, {company.package} LPA) "
                        f"closes at {deadline_text}. {len(pending)} eligible students have not registered yet."
                    ),
                    type=NotificationType.DEADLINE_ALERT,
                ))
                db.commit()

                items = [
                    {
                        "email": s.email,
                        "name": s.name,
                        "quick_register_url": (
                            f"{settings.BACKEND_PUBLIC_URL}{settings.API_V1_PREFIX}"
                            f"/registrations/quick-register?token={create_quick_register_token(s.id, company.id)}"
                        ),
                        "portal_url": settings.FRONTEND_URL,
                    }
                    for s in pending
                ]
                if items:
                    send_deadline_urgent_bulk(items, company.name, company.role, company.package, deadline_text)
                print(f"[deadline-reminder] URGENT for {company.name}: {len(pending)} unregistered eligible students emailed")
    except Exception as e:
        print(f"[deadline-reminder] error: {e}")
    finally:
        db.close()


def _auto_expire_sweep():
    """Background: close drives whose deadline passed, even if no one loads the list."""
    try:
        from app.core.database import SessionLocal
        from app.models.company import Company, DriveStatus
        from datetime import datetime as _dt
        db = SessionLocal()
        try:
            now = _dt.utcnow()
            expired = db.query(Company).filter(
                Company.deadline != None, Company.deadline < now,
                Company.status != DriveStatus.CLOSED,
            ).all()
            for c in expired:
                c.status = DriveStatus.CLOSED
            if expired:
                db.commit()
        finally:
            db.close()
    except Exception:
        pass


def _deadline_reminder_loop():
    while True:
        run_deadline_checks()
        _auto_expire_sweep()
        _time.sleep(2 * 60 * 60)  # every 2 hours


threading.Thread(target=_deadline_reminder_loop, daemon=True).start()


@app.get("/", tags=["Health"])
def root():
    return {"app": settings.PROJECT_NAME, "status": "running", "docs": "/docs"}


@app.get("/health", tags=["Health"])
def health():
    return {"status": "ok"}
