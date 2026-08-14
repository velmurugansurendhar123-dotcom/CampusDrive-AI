from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.eligibility import EligibilityRule, EligibilityResult
from app.models.student import Student
from app.models.company import Company
from app.models.user import User
from app.schemas.eligibility import (
    EligibilityRuleCreate, EligibilityRuleOut,
    AdHocEvaluateRequest, EligibilityCalculateResult,
)
from app.api.deps import require_staff, get_current_user
from app.services.eligibility_engine import evaluate_students
from app.services.report_generator import generate_excel_report, generate_pdf_report
from app.services.email_service import send_sync, build_drive_alert_email
from app.core.security import create_quick_register_token
from app.core.config import settings
from app.services.audit import log_action
from app.models.notification import Notification, NotificationType
from app.models.email_log import EmailLog
import threading as _threading
from app.schemas.student import StudentOut

router = APIRouter(prefix="/eligibility", tags=["Eligibility"])


# ---------- Rules CRUD ----------

@router.get("/rules", response_model=list[EligibilityRuleOut])
def list_rules(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return db.query(EligibilityRule).order_by(EligibilityRule.created_at.desc()).all()


@router.post("/rules", response_model=EligibilityRuleOut, status_code=201)
def create_rule(payload: EligibilityRuleCreate, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    if payload.company_id:
        if not db.query(Company).filter(Company.id == payload.company_id).first():
            raise HTTPException(status_code=404, detail="Company not found")

    rule = EligibilityRule(
        name=payload.name,
        company_id=payload.company_id,
        conditions=[c.model_dump() for c in payload.conditions],
    )
    db.add(rule)
    db.commit()
    db.refresh(rule)

    # NOTE: drive alerts are NOT sent automatically anymore.
    # Use POST /eligibility/drive-alert/{company_id}/send (review-then-send workflow).

    return rule


@router.get("/rules/company/{company_id}", response_model=EligibilityRuleOut)
def get_rule_for_company(company_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    rule = (
        db.query(EligibilityRule)
        .filter(EligibilityRule.company_id == company_id)
        .order_by(EligibilityRule.created_at.desc())
        .first()
    )
    if not rule:
        raise HTTPException(status_code=404, detail="No eligibility rule defined for this company yet")
    return rule


@router.delete("/rules/{rule_id}", status_code=204)
def delete_rule(rule_id: str, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    rule = db.query(EligibilityRule).filter(EligibilityRule.id == rule_id).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
    db.delete(rule)
    db.commit()


# ---------- Evaluation ----------

@router.post("/evaluate", response_model=EligibilityCalculateResult)
def evaluate_ad_hoc(payload: AdHocEvaluateRequest, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    """
    Evaluate a set of conditions directly (from the visual Rule Builder)
    without needing to save a rule or attach a company first.
    """
    all_students = db.query(Student).all()
    conditions = [c.model_dump() for c in payload.conditions]
    eligible, not_eligible = evaluate_students(all_students, conditions)
    total = len(all_students)
    pct = round((len(eligible) / total) * 100, 2) if total else 0.0

    return EligibilityCalculateResult(
        total_students=total,
        eligible_count=len(eligible),
        not_eligible_count=len(not_eligible),
        eligibility_percentage=pct,
        eligible_students=[StudentOut.model_validate(s).model_dump() for s in eligible],
        not_eligible_students=[StudentOut.model_validate(s).model_dump() for s in not_eligible],
    )


@router.post("/calculate/{company_id}", response_model=EligibilityCalculateResult)
def calculate_eligibility(company_id: str, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    """Evaluate the company's saved rule and cache the result for downloads/reports."""
    company = db.query(Company).filter(Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")

    rule = (
        db.query(EligibilityRule)
        .filter(EligibilityRule.company_id == company_id)
        .order_by(EligibilityRule.created_at.desc())
        .first()
    )
    conditions = rule.conditions if rule else []

    all_students = db.query(Student).all()
    eligible, not_eligible = evaluate_students(all_students, conditions)

    total = len(all_students)
    pct = round((len(eligible) / total) * 100, 2) if total else 0.0

    cached = db.query(EligibilityResult).filter(EligibilityResult.company_id == company_id).first()
    eligible_ids = [s.id for s in eligible]
    not_eligible_ids = [s.id for s in not_eligible]
    if cached:
        cached.eligible_student_ids = eligible_ids
        cached.not_eligible_student_ids = not_eligible_ids
        cached.eligibility_percentage = str(pct)
    else:
        db.add(EligibilityResult(
            company_id=company_id,
            eligible_student_ids=eligible_ids,
            not_eligible_student_ids=not_eligible_ids,
            eligibility_percentage=str(pct),
        ))
    db.commit()

    return EligibilityCalculateResult(
        company_id=company_id,
        total_students=total,
        eligible_count=len(eligible),
        not_eligible_count=len(not_eligible),
        eligibility_percentage=pct,
        eligible_students=[StudentOut.model_validate(s).model_dump() for s in eligible],
        not_eligible_students=[StudentOut.model_validate(s).model_dump() for s in not_eligible],
    )


# ---------- Downloads ----------

def _rows_for_export(students: list[Student]) -> tuple[list[str], list[list]]:
    headers = ["Roll Number", "Name", "Email", "Department", "Batch", "CGPA", "Standing Arrears"]
    rows = [[s.roll_number, s.name, s.email, s.department, s.batch, s.cgpa, s.standing_arrears] for s in students]
    return headers, rows


@router.get("/download/{company_id}/excel")
def download_eligibility_excel(company_id: str, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    result = db.query(EligibilityResult).filter(EligibilityResult.company_id == company_id).first()
    if not result:
        raise HTTPException(status_code=404, detail="Run 'Calculate' first before downloading a report")
    students = db.query(Student).filter(Student.id.in_(result.eligible_student_ids)).all()
    headers, rows = _rows_for_export(students)
    buffer = generate_excel_report("Eligible Students", headers, rows)
    return StreamingResponse(
        buffer,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename=eligible_students_{company_id}.xlsx"},
    )


@router.get("/download/{company_id}/pdf")
def download_eligibility_pdf(company_id: str, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    result = db.query(EligibilityResult).filter(EligibilityResult.company_id == company_id).first()
    if not result:
        raise HTTPException(status_code=404, detail="Run 'Calculate' first before downloading a report")
    students = db.query(Student).filter(Student.id.in_(result.eligible_student_ids)).all()
    headers, rows = _rows_for_export(students)
    buffer = generate_pdf_report("Eligible Students Report", headers, rows)
    return StreamingResponse(
        buffer,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=eligible_students_{company_id}.pdf"},
    )


# ---------------- Drive Alert campaign (review -> send -> retry) ----------------

def _criteria_lines(conditions: list[dict]) -> list[str]:
    nice_field = {
        "cgpa": "CGPA", "tenth_percentage": "10th %", "twelfth_percentage": "12th %",
        "standing_arrears": "Standing arrears", "history_arrears": "History of arrears",
        "department": "Department", "batch": "Batch", "gender": "Gender", "section": "Section",
    }
    lines = []
    for c in conditions or []:
        field = nice_field.get(str(c.get("field")), str(c.get("field")))
        op = {"NOT_IN": "not in"}.get(c.get("operator"), c.get("operator"))
        val = c.get("value")
        if isinstance(val, list):
            val = ", ".join(str(v) for v in val)
        lines.append(f"{field} {op} {val}")
    return lines


def _drive_alert_context(db: Session, company_id: str):
    from app.core.security import create_quick_register_token
    from app.core.config import settings

    company = db.query(Company).filter(Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    rule = (
        db.query(EligibilityRule)
        .filter(EligibilityRule.company_id == company_id)
        .order_by(EligibilityRule.created_at.desc())
        .first()
    )
    conditions = rule.conditions if rule else []
    eligible, _ = evaluate_students(db.query(Student).all(), conditions)
    deadline_text = company.deadline.strftime("%d %b %Y, %I:%M %p") + " UTC" if company.deadline else "See portal"

    from app.core.security import create_track_token

    def register_url_for(student_id: str) -> str:
        """Company-form URL (tracked). If no external link, the one-click portal register link."""
        if company.registration_link:
            track = create_track_token(student_id, company.id, "company")
            return (f"{settings.BACKEND_PUBLIC_URL}{settings.API_V1_PREFIX}"
                    f"/registrations/track?token={track}")
        token = create_quick_register_token(student_id, company.id)
        return (f"{settings.BACKEND_PUBLIC_URL}{settings.API_V1_PREFIX}"
                f"/registrations/quick-register?token={token}")

    def portal_url_for(student_id: str) -> str:
        """Portal one-click register (used as Step 1 when an external link exists)."""
        token = create_quick_register_token(student_id, company.id)
        return (f"{settings.BACKEND_PUBLIC_URL}{settings.API_V1_PREFIX}"
                f"/registrations/quick-register?token={token}")

    return company, eligible, conditions, deadline_text, register_url_for, portal_url_for, settings


@router.get("/drive-alert/{company_id}/status")
def drive_alert_status(company_id: str, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    """Eligible count + send progress for this drive's alert campaign."""
    company, eligible, conditions, _, _, _, _ = _drive_alert_context(db, company_id)
    logs = db.query(EmailLog).filter(EmailLog.company_id == company_id, EmailLog.kind == "drive_alert").all()
    sent = [l for l in logs if l.status == "sent"]
    failed = [l for l in logs if l.status == "failed"]
    pending = [l for l in logs if l.status == "pending"]
    return {
        "company_name": company.name,
        "eligible_count": len(eligible),
        "has_rule": bool(conditions),
        "sent": len(sent),
        "failed": len(failed),
        "pending": len(pending),
        "not_yet_emailed": max(len(eligible) - len({l.student_id for l in logs}), 0),
        "failed_samples": [{"email": l.email, "error": l.error} for l in failed[:5]],
    }


@router.get("/drive-alert/{company_id}/preview")
def drive_alert_preview(company_id: str, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    """Render the exact email with a real sample eligible student."""
    company, eligible, conditions, deadline_text, register_url_for, portal_url_for, _s = _drive_alert_context(db, company_id)
    sample = eligible[0] if eligible else None
    name = sample.name if sample else "Student Name"
    url = register_url_for(sample.id) if sample else "#"
    portal = portal_url_for(sample.id) if sample else _s.FRONTEND_URL
    subject, html = build_drive_alert_email(
        name, company, deadline_text, url, portal, _criteria_lines(conditions)
    )
    return {"subject": subject, "html": html, "sample_student": name, "eligible_count": len(eligible)}


@router.post("/drive-alert/{company_id}/test")
def drive_alert_test(company_id: str, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    """Send the alert email to YOUR OWN address to check it in a real inbox."""
    company, eligible, conditions, deadline_text, register_url_for, portal_url_for, settings_ = _drive_alert_context(db, company_id)
    sample = eligible[0] if eligible else None
    url = register_url_for(sample.id) if sample else settings_.FRONTEND_URL
    portal = portal_url_for(sample.id) if sample else settings_.FRONTEND_URL
    subject, html = build_drive_alert_email(
        current_user.full_name, company, deadline_text, url, portal, _criteria_lines(conditions)
    )
    ok, err = send_sync(current_user.email, f"[TEST] {subject}", html)
    if not ok:
        raise HTTPException(status_code=502, detail=f"Test email failed: {err}")
    return {"message": f"Test email sent to {current_user.email}"}


def _send_campaign_worker(company_id: str, log_ids: list[str]):
    """Background worker: sends each pending log row, records sent/failed."""
    from app.core.database import SessionLocal
    db = SessionLocal()
    try:
        company, _, conditions, deadline_text, register_url_for, portal_url_for, settings_ = _drive_alert_context(db, company_id)
        for log_id in log_ids:
            log = db.query(EmailLog).filter(EmailLog.id == log_id).first()
            if not log or log.status == "sent":
                continue
            student = db.query(Student).filter(Student.id == log.student_id).first()
            if not student:
                log.status = "failed"; log.error = "Student record deleted"
                db.commit(); continue
            subject, html = build_drive_alert_email(
                student.name, company, deadline_text,
                register_url_for(student.id), portal_url_for(student.id), _criteria_lines(conditions)
            )
            ok, err = send_sync(student.email, subject, html)
            log.status = "sent" if ok else "failed"
            log.error = None if ok else err
            db.commit()
    except Exception as e:
        print(f"[drive-alert worker] error: {e}")
    finally:
        db.close()


@router.post("/drive-alert/{company_id}/send")
def drive_alert_send(company_id: str, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    """Queue the campaign for every eligible student not already emailed.
    Never double-sends: students with a 'sent' row are skipped."""
    company, eligible, conditions, _, _, _, _ = _drive_alert_context(db, company_id)
    if not conditions:
        raise HTTPException(status_code=400, detail="Define an eligibility rule for this drive first")

    already = {
        l.student_id for l in db.query(EmailLog).filter(
            EmailLog.company_id == company_id, EmailLog.kind == "drive_alert",
            EmailLog.status.in_(["sent", "pending"]),
        ).all()
    }
    targets = [s for s in eligible if s.id not in already]
    if not targets:
        return {"queued": 0, "message": "All eligible students have already been emailed."}

    log_ids = []
    for s in targets:
        log = EmailLog(kind="drive_alert", company_id=company_id, student_id=s.id, email=s.email, status="pending")
        db.add(log); db.flush(); log_ids.append(log.id)

    # broadcast in-app notification goes out with the send (not on rule creation)
    exists = db.query(Notification).filter(Notification.title == f"New drive: {company.name}").first()
    if not exists:
        db.add(Notification(
            title=f"New drive: {company.name}",
            message=f"{company.name} is hiring for {company.role} ({company.package} LPA). Check your eligibility and register!",
            type=NotificationType.COMPANY_ALERT,
        ))
    db.commit()

    _threading.Thread(target=_send_campaign_worker, args=(company_id, log_ids), daemon=True).start()
    log_action(db, "Drive Alert Queued", f"{company.name}: {len(targets)} eligible students",
               current_user.full_name, current_user.role.value.title())
    return {"queued": len(targets)}


@router.post("/drive-alert/{company_id}/retry")
def drive_alert_retry(company_id: str, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    """Re-send only the failed emails."""
    failed = db.query(EmailLog).filter(
        EmailLog.company_id == company_id, EmailLog.kind == "drive_alert", EmailLog.status == "failed",
    ).all()
    if not failed:
        return {"queued": 0, "message": "No failed emails to retry."}
    ids = []
    for l in failed:
        l.status = "pending"; l.error = None; ids.append(l.id)
    db.commit()
    _threading.Thread(target=_send_campaign_worker, args=(company_id, ids), daemon=True).start()
    log_action(db, "Drive Alert Retry", f"{len(ids)} failed emails re-queued",
               current_user.full_name, current_user.role.value.title())
    return {"queued": len(ids)}


@router.get("/drive-funnel/{company_id}")
def drive_funnel(company_id: str, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    """Eligible -> Clicked -> Registered (by source) -> Verified counts for a drive."""
    from app.models.link_click import LinkClick
    from app.models.registration import Registration as Reg

    company, eligible, conditions, _, _, _, _ = _drive_alert_context(db, company_id)
    eligible_ids = {s.id for s in eligible}

    clicked_ids = {c.student_id for c in db.query(LinkClick).filter(LinkClick.company_id == company_id).all()}
    regs = db.query(Reg).filter(Reg.company_id == company_id).all()

    from app.services.pipeline import full_pipeline as _fp
    regs_by_status = {}
    for r in regs:
        regs_by_status[r.status] = regs_by_status.get(r.status, 0) + 1
    stage_counts = [
        {"key": s["key"], "label": s["label"], "count": regs_by_status.get(s["key"], 0)}
        for s in _fp(company) + [{"key": "rejected", "label": "Rejected"}]
    ]

    return {
        "stages": stage_counts,
        "not_eligible": db.query(Student).count() - len(eligible),
        "eligible": len(eligible),
        "clicked": len(clicked_ids),
        "clicked_not_registered": len(clicked_ids - {r.student_id for r in regs}),
        "registered_total": len(regs),
        "registered_portal": len([r for r in regs if r.source == "portal"]),
        "registered_self_confirmed": len([r for r in regs if r.source == "self_confirmed"]),
        "registered_company_list": len([r for r in regs if r.source == "company_list"]),
        "verified": len([r for r in regs if r.verified]),
    }


@router.get("/drive-segments/{company_id}")
def drive_segments(
    company_id: str,
    segment: str = Query(..., pattern="^(eligible|emailed|clicked|registered|not_registered|claimed_unverified)$"),
    fmt: str = Query("json", pattern="^(json|excel)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_staff),
):
    """The student list behind any Drive Dashboard count - clickable & exportable."""
    from app.models.link_click import LinkClick
    from app.models.registration import Registration as Reg

    company, eligible, conditions, _, _, _, _ = _drive_alert_context(db, company_id)
    eligible_by_id = {s.id: s for s in eligible}
    all_students = {s.id: s for s in db.query(Student).all()}

    emailed_ids = {
        l.student_id for l in db.query(EmailLog).filter(
            EmailLog.company_id == company_id, EmailLog.kind == "drive_alert", EmailLog.status == "sent"
        ).all()
    }
    clicked_ids = {c.student_id for c in db.query(LinkClick).filter(LinkClick.company_id == company_id).all()}
    regs = db.query(Reg).filter(Reg.company_id == company_id).all()
    reg_by_student = {r.student_id: r for r in regs}

    if segment == "eligible":
        ids = set(eligible_by_id)
    elif segment == "emailed":
        ids = emailed_ids
    elif segment == "clicked":
        ids = clicked_ids
    elif segment == "registered":
        ids = set(reg_by_student)
    elif segment == "not_registered":
        ids = set(eligible_by_id) - set(reg_by_student)
    else:  # claimed_unverified
        ids = {r.student_id for r in regs if r.source == "self_confirmed" and not r.verified}

    rows = []
    for sid in ids:
        s = all_students.get(sid)
        if not s:
            continue
        reg = reg_by_student.get(sid)
        rows.append({
            "id": s.id, "name": s.name, "roll_number": s.roll_number,
            "register_number": s.register_number, "department": s.department,
            "cgpa": s.cgpa, "email": s.email,
            "emailed": sid in emailed_ids, "clicked": sid in clicked_ids,
            "registration_status": reg.status if reg else None,
            "source": reg.source if reg else None,
            "verified": bool(reg.verified) if reg else False,
        })
    rows.sort(key=lambda r: r["roll_number"])

    if fmt == "json":
        # department breakdown for the segment
        by_dept: dict[str, int] = {}
        for r in rows:
            by_dept[r["department"]] = by_dept.get(r["department"], 0) + 1
        return {"segment": segment, "count": len(rows), "by_department": by_dept, "students": rows}

    # Excel export of the segment
    import io as _io2
    from openpyxl import Workbook
    from openpyxl.styles import Font
    from fastapi.responses import StreamingResponse
    wb = Workbook()
    ws = wb.active
    ws.title = segment[:28]
    headers = ["Roll No", "Register No", "Name", "Department", "CGPA", "Email",
               "Emailed", "Clicked", "Reg. Status", "Source", "Verified"]
    ws.append(headers)
    for c in ws[1]:
        c.font = Font(bold=True)
    for r in rows:
        ws.append([r["roll_number"], r["register_number"] or "-", r["name"], r["department"],
                   r["cgpa"], r["email"], "Yes" if r["emailed"] else "No",
                   "Yes" if r["clicked"] else "No", r["registration_status"] or "-",
                   r["source"] or "-", "Yes" if r["verified"] else "No"])
    for col, w in zip("ABCDEFGHIJK", (12, 14, 24, 12, 8, 30, 9, 9, 12, 14, 9)):
        ws.column_dimensions[col].width = w
    buf = _io2.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return StreamingResponse(
        buf, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{company.name}_{segment}.xlsx"'},
    )
