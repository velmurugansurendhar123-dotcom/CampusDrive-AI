from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File, Form
from fastapi.responses import HTMLResponse, RedirectResponse
import csv as _csv
import io as _io
import threading as _threading
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.registration import Registration
from app.models.student import Student, PlacementStatus
from app.models.company import Company
from app.models.user import User, UserRole
from app.schemas.registration import RegistrationCreate, RegistrationStatusUpdate, RegistrationOut
from pydantic import BaseModel
from app.api.deps import require_staff, get_current_user
from app.services.audit import log_action
from app.services.pipeline import valid_statuses, next_stage, stage_label, full_pipeline
from app.services.email_service import send_registration_confirmation, send_status_update
from app.models.notification import Notification, NotificationType
from app.core.security import decode_token
from app.models.link_click import LinkClick
from app.core.config import settings as _settings

router = APIRouter(prefix="/registrations", tags=["Registrations"])


@router.get("", response_model=list[RegistrationOut])
def list_registrations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    company_id: str | None = None,
    student_id: str | None = None,
    status: str | None = None,
):
    query = db.query(Registration)

    # Students can only see their own registrations
    if current_user.role == UserRole.STUDENT:
        student = db.query(Student).filter(Student.user_id == current_user.id).first()
        if not student:
            return []
        query = query.filter(Registration.student_id == student.id)
    else:
        if company_id:
            query = query.filter(Registration.company_id == company_id)
        if student_id:
            query = query.filter(Registration.student_id == student_id)

    if status:
        query = query.filter(Registration.status == status)

    return query.order_by(Registration.updated_at.desc()).all()


@router.post("", response_model=RegistrationOut, status_code=201)
def create_registration(payload: RegistrationCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    # Students may only register themselves
    if current_user.role == UserRole.STUDENT:
        student = db.query(Student).filter(Student.user_id == current_user.id).first()
        if not student or student.id != payload.student_id:
            raise HTTPException(status_code=403, detail="You can only register yourself")

    _student_obj = db.query(Student).filter(Student.id == payload.student_id).first()
    if not _student_obj:
        raise HTTPException(status_code=404, detail="Student not found")
    _ensure_not_blocked(_student_obj)
    if not db.query(Company).filter(Company.id == payload.company_id).first():
        raise HTTPException(status_code=404, detail="Company not found")

    existing = db.query(Registration).filter(
        Registration.student_id == payload.student_id,
        Registration.company_id == payload.company_id,
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="Student is already registered for this drive")

    now = datetime.utcnow()
    reg = Registration(
        student_id=payload.student_id,
        company_id=payload.company_id,
        status="registered",
        applied_at=now,
        timeline=[{"stage": "registered", "timestamp": now.isoformat(), "note": "Student registered for the drive"}],
    )
    db.add(reg)
    db.commit()
    db.refresh(reg)

    student = db.query(Student).filter(Student.id == payload.student_id).first()
    company = db.query(Company).filter(Company.id == payload.company_id).first()
    if student and company:
        send_registration_confirmation(student.email, student.name, company.name, company.role, company.package)
        log_action(db, "Drive Registration", f"{student.name} registered for {company.name}", current_user.full_name, current_user.role.value.title())
    return reg


@router.patch("/{registration_id}/status", response_model=RegistrationOut)
def update_registration_status(
    registration_id: str,
    payload: RegistrationStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_staff),
):
    reg = db.query(Registration).filter(Registration.id == registration_id).first()
    if not reg:
        raise HTTPException(status_code=404, detail="Registration not found")

    reg.status = payload.status
    timeline = list(reg.timeline or [])
    timeline.append({
        "stage": payload.status,
        "timestamp": datetime.utcnow().isoformat(),
        "note": payload.note or f"Moved to {payload.status.replace('_', ' ').title()} stage",
    })
    reg.timeline = timeline

    # Keep student placement status in sync
    student = db.query(Student).filter(Student.id == reg.student_id).first()
    if student:
        if payload.status in ("offer", "joined"):
            student.placement_status = PlacementStatus.PLACED
        elif payload.status in (
            "assessment", "technical", "hr"
        ) and student.placement_status == PlacementStatus.NOT_PLACED:
            student.placement_status = PlacementStatus.IN_PROCESS

    db.commit()
    db.refresh(reg)

    company = db.query(Company).filter(Company.id == reg.company_id).first()
    if student and company:
        send_status_update(student.email, student.name, company.name, payload.status)
        # Personal in-app notification (visible when the student has a login account)
        if student.user_id:
            nice = payload.status.replace("_", " ").title()
            db.add(Notification(
                user_id=student.user_id,
                title=f"{company.name}: {nice}",
                message=f"Your application status for {company.name} moved to {nice}.",
                type=NotificationType.GENERAL,
            ))
            db.commit()
        log_action(db, "Registration Status Updated", f"{student.name} -> {payload.status.title()} ({company.name})", current_user.full_name, current_user.role.value.title())
    return reg


@router.delete("/{registration_id}", status_code=204)
def delete_registration(registration_id: str, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    reg = db.query(Registration).filter(Registration.id == registration_id).first()
    if not reg:
        raise HTTPException(status_code=404, detail="Registration not found")
    db.delete(reg)
    db.commit()


def _quick_page(title: str, message: str, ok: bool = True) -> str:
    color = "#059669" if ok else "#e11d48"
    icon = "&#10004;" if ok else "&#10008;"
    portal = _settings.FRONTEND_URL
    return f"""<!DOCTYPE html><html><head><title>{title}</title>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <style>body{{font-family:Arial,sans-serif;background:#f1f5f9;display:flex;align-items:center;
    justify-content:center;min-height:100vh;margin:0}}
    .card{{background:#fff;border-radius:16px;padding:40px;max-width:420px;text-align:center;
    box-shadow:0 10px 30px rgba(0,0,0,.08)}}
    .icon{{width:64px;height:64px;border-radius:50%;background:{color};color:#fff;font-size:30px;
    line-height:64px;margin:0 auto 16px}}
    .btn{{display:inline-block;margin-top:20px;padding:11px 24px;background:#4F46E5;color:#fff;
    text-decoration:none;border-radius:10px;font-size:13px;font-weight:bold}}</style></head>
    <body><div class="card"><div class="icon">{icon}</div>
    <h2 style="color:#0f172a;margin:0 0 8px">{title}</h2>
    <p style="color:#64748b;font-size:14px">{message}</p>
    <a class="btn" href="{portal}">Go to Placement Portal</a>
    <p style="font-size:11px;color:#94a3b8;margin-top:24px">CampusDrive AI - Placement Portal</p>
    </div></body></html>"""


@router.get("/quick-register", response_class=HTMLResponse)
def quick_register(token: str = Query(...), db: Session = Depends(get_db)):
    """One-click registration from the drive-alert email (no login needed;
    the signed token identifies the student + company)."""
    data = decode_token(token)
    if not data or data.get("type") != "quick_register":
        return _quick_page("Link Invalid or Expired", "This registration link is no longer valid. Please log in to the portal to register.", ok=False)

    student = db.query(Student).filter(Student.id == data.get("sub")).first()
    company = db.query(Company).filter(Company.id == data.get("cid")).first()
    if not student or not company:
        return _quick_page("Not Found", "The student or drive linked to this email could not be found.", ok=False)

    if getattr(student, "is_blocked", False):
        return _quick_page("Registration Blocked",
                           student.block_reason or "Your account is blocked from registering. Contact the placement office.",
                           ok=False)
    if company.deadline and company.deadline < datetime.utcnow():
        return _quick_page("Registration Closed", f"The registration deadline for {company.name} has passed.", ok=False)

    existing = db.query(Registration).filter(
        Registration.student_id == student.id,
        Registration.company_id == company.id,
    ).first()
    if existing:
        return _quick_page("Already Registered", f"{student.name}, you are already registered for the {company.name} drive. Good luck!", ok=True)

    now = datetime.utcnow()
    db.add(Registration(
        student_id=student.id, company_id=company.id,
        status="registered", applied_at=now,
        timeline=[{"stage": "registered", "timestamp": now.isoformat(),
                   "note": "Registered via email quick-link"}],
    ))
    db.commit()
    send_registration_confirmation(student.email, student.name, company.name, company.role, company.package)
    log_action(db, "Drive Registration", f"{student.name} registered for {company.name} via email link", student.name, "Student")
    return _quick_page("Registration Confirmed!", f"{student.name}, you are registered for the {company.name} drive ({company.role}, {company.package} LPA). A confirmation email is on its way.", ok=True)


# ---------------- Bulk operations (built for thousands of students) ----------------

def _apply_status_change(db: Session, reg: Registration, new_status: str, note: str | None = None,
                         by: str | None = None):
    """Set status + timeline + keep the student's placement status in sync.
    Does NOT commit - callers commit once for the whole batch."""
    reg.status = new_status
    timeline = list(reg.timeline or [])
    entry = {
        "stage": new_status,
        "timestamp": datetime.utcnow().isoformat(),
        "note": note or f"Moved to {new_status.replace('_', ' ').title()} stage",
    }
    if by:
        entry["by"] = by
    timeline.append(entry)
    reg.timeline = timeline

    student = db.query(Student).filter(Student.id == reg.student_id).first()
    if student:
        if new_status in ("offer", "joined"):
            student.placement_status = PlacementStatus.PLACED
        elif new_status not in ("eligible", "registered", "rejected") and \
                student.placement_status == PlacementStatus.NOT_PLACED:
            student.placement_status = PlacementStatus.IN_PROCESS
    return student


def _notify_status_batch(db: Session, updates: list, company: Company):
    """updates: list of (student, new_status). One email thread for the whole
    batch + personal in-app notifications. Safe for hundreds of students."""
    from app.services.email_service import _send, _wrap

    for student, new_status in updates:
        if student and student.user_id:
            nice = new_status.replace("_", " ").title()
            db.add(Notification(
                user_id=student.user_id,
                title=f"{company.name}: {nice}",
                message=f"Your application status for {company.name} moved to {nice}.",
                type=NotificationType.GENERAL,
            ))
    db.commit()

    payload = [(s.email, s.name, ns) for s, ns in updates if s]

    def _worker():
        for email, name, status_val in payload:
            nice = status_val.replace("_", " ").title()
            _send(
                email,
                f"Drive Update - {company.name}: {nice}",
                _wrap(
                    f"Status Update: {nice}",
                    f"<p>Hi <b>{name}</b>,</p>"
                    f"<p>Your application status for <b>{company.name}</b> has moved to <b>{nice}</b>.</p>"
                    + ("<p><b>Congratulations on your offer!</b></p>" if status_val in ("offer", "joined") else ""),
                ),
            )
    if payload:
        _threading.Thread(target=_worker, daemon=True).start()


class BulkStatusRequest(BaseModel):
    registration_ids: list[str]
    status: str | None = None            # target stage key (action=to_stage)
    action: str = "to_stage"             # to_stage | next | reject
    note: str | None = None


@router.post("/bulk-status")
def bulk_update_status(
    payload: BulkStatusRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_staff),
):
    """Move MANY registrations to a status in one call (multi-select in the UI)."""
    regs = db.query(Registration).filter(Registration.id.in_(payload.registration_ids)).all()
    if not regs:
        raise HTTPException(status_code=404, detail="No matching registrations found")

    company = db.query(Company).filter(Company.id == regs[0].company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    allowed = valid_statuses(company)

    updates = []
    for reg in regs:
        if payload.action == "next":
            target = next_stage(company, reg.status)
            if not target:
                continue  # already at the end / rejected
        elif payload.action == "reject":
            target = "rejected"
        elif payload.action == "no_show":
            target = "no_show"
        else:
            target = payload.status or ""
            if target not in allowed:
                raise HTTPException(
                    status_code=400,
                    detail=f"'{target}' is not a stage of this drive. Valid: {sorted(allowed)}",
                )
        student = _apply_status_change(db, reg, target, payload.note, by=current_user.full_name)
        updates.append((student, target))
    db.commit()

    if updates:
        _notify_status_batch(db, updates, company)
    summary = payload.action if payload.action != "to_stage" else stage_label(company, payload.status or "")
    log_action(db, "Bulk Status Update",
               f"{len(updates)} registrations -> {summary} ({company.name})",
               current_user.full_name, current_user.role.value.title())
    return {"updated": len(updates), "status": payload.status or payload.action}


@router.post("/shortlist-upload")
async def shortlist_upload(
    company_id: str = Form(...),
    target_status: str = Form(...),
    auto_reject: bool = Form(False),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_staff),
):
    """The real placement-cell workflow: upload the company's shortlist
    (CSV of roll numbers - a 'roll_number' column, or one roll per line).
    Every matched student's registration moves to target_status.
    If auto_reject=true, registered students NOT on the list (and not already
    offered/joined/rejected) are moved to Rejected."""
    company = db.query(Company).filter(Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    if target_status not in valid_statuses(company):
        raise HTTPException(
            status_code=400,
            detail=f"'{target_status}' is not a stage of this drive. Valid: "
                   f"{[s['key'] for s in full_pipeline(company)]}",
        )
    if not (file.filename or "").lower().endswith((".csv", ".txt")):
        raise HTTPException(status_code=400, detail="Upload a CSV or TXT file of roll numbers")

    raw = (await file.read()).decode("utf-8-sig", errors="ignore")

    # Parse roll numbers: try CSV with a roll_number-ish column, else one-per-line
    rolls: set[str] = set()
    try:
        reader = _csv.DictReader(_io.StringIO(raw))
        roll_col = None
        for col in (reader.fieldnames or []):
            if col and col.strip().lower().replace(" ", "_") in ("roll_number", "rollno", "roll", "roll_no"):
                roll_col = col
                break
        if roll_col:
            for row in reader:
                v = (row.get(roll_col) or "").strip()
                if v:
                    rolls.add(v.upper())
    except Exception:
        pass
    if not rolls:
        for line in raw.splitlines():
            v = line.strip().strip(",").upper()
            if v and v not in ("ROLL_NUMBER", "ROLLNO", "ROLL"):
                rolls.add(v)
    if not rolls:
        raise HTTPException(status_code=400, detail="No roll numbers found in the file")

    students = db.query(Student).filter(Student.roll_number.in_(rolls)).all()
    students_by_id = {s.id: s for s in students}
    found_rolls = {s.roll_number.upper() for s in students}
    not_found = sorted(rolls - found_rolls)

    regs = db.query(Registration).filter(Registration.company_id == company_id).all()
    regs_by_student = {r.student_id: r for r in regs}

    updates, no_registration = [], []
    for s in students:
        reg = regs_by_student.get(s.id)
        if not reg:
            no_registration.append(s.roll_number)
            continue
        _apply_status_change(db, reg, target_status, by=current_user.full_name)
        updates.append((s, target_status))

    rejected = []
    if auto_reject:
        protected = {"offer", "joined", "rejected"}
        matched_ids = {s.id for s in students}
        for reg in regs:
            if reg.student_id not in matched_ids and reg.status not in protected:
                student = _apply_status_change(db, reg, "rejected", "Not shortlisted for this round", by=current_user.full_name)
                rejected.append((student, "rejected"))
    db.commit()

    _notify_status_batch(db, updates + rejected, company)
    log_action(db, "Shortlist Uploaded",
               f"{company.name}: {len(updates)} -> {target_status.title()}, {len(rejected)} auto-rejected",
               current_user.full_name, current_user.role.value.title())

    return {
        "moved_to_status": len(updates),
        "target_status": target_status,
        "auto_rejected": len(rejected),
        "rolls_not_found_in_system": not_found,
        "rolls_without_registration": no_registration,
    }


def _ensure_not_blocked(student: Student):
    """Blocked students cannot create NEW registrations (existing ones untouched)."""
    if getattr(student, "is_blocked", False):
        raise HTTPException(
            status_code=403,
            detail=student.block_reason
            and f"Registration blocked: {student.block_reason}"
            or "Your account is currently blocked from registering. Contact the placement office.",
        )


# ---------------- Link tracking + external registration confirmation ----------------

@router.get("/track")
def track_click(token: str = Query(...), db: Session = Depends(get_db)):
    """Email buttons point here first: log the click, then redirect the student
    to the real destination (company site or portal). Invisible to the student."""
    data = decode_token(token)
    if not data or data.get("type") != "track":
        return RedirectResponse(_settings.FRONTEND_URL)

    student_id, company_id, dest = data.get("sub"), data.get("cid"), data.get("dest", "company")
    company = db.query(Company).filter(Company.id == company_id).first()

    try:
        db.add(LinkClick(student_id=student_id, company_id=company_id, destination=dest))
        db.commit()
    except Exception:
        db.rollback()

    if dest == "company" and company and company.registration_link:
        return RedirectResponse(company.registration_link)
    return RedirectResponse(_settings.FRONTEND_URL)


class ConfirmExternalRequest(BaseModel):
    student_id: str
    company_id: str
    company_reg_number: str | None = None
    proof_url: str | None = None
    form_responses: dict | None = None


def _do_confirm_external(db: Session, student: Student, company: Company,
                         company_reg_number: str | None = None, proof_url: str | None = None,
                         form_responses: dict | None = None):
    existing = db.query(Registration).filter(
        Registration.student_id == student.id,
        Registration.company_id == company.id,
    ).first()
    if existing:
        # allow attaching proof/answers to an existing registration
        if company_reg_number and not existing.company_reg_number:
            existing.company_reg_number = company_reg_number
        if proof_url and not existing.proof_url:
            existing.proof_url = proof_url
        if form_responses:
            existing.form_responses = form_responses
        db.commit()
        return existing, False
    now = datetime.utcnow()
    note = "Student confirmed completing the company's registration form"
    if company_reg_number:
        note += f" (Company Reg No: {company_reg_number})"
    if proof_url:
        note += " [proof attached]"
    reg = Registration(
        student_id=student.id, company_id=company.id,
        status="registered", applied_at=now,
        source="self_confirmed",
        company_reg_number=company_reg_number, proof_url=proof_url,
        form_responses=form_responses or {},
        timeline=[{"stage": "registered", "timestamp": now.isoformat(), "note": note}],
    )
    db.add(reg)
    db.commit()
    log_action(db, "External Registration Confirmed", f"{student.name} -> {company.name}", student.name, "Student")
    return reg, True


@router.post("/confirm-external", response_model=RegistrationOut)
def confirm_external(payload: ConfirmExternalRequest, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Student presses "I've completed the company registration" in the portal."""
    if current_user.role == UserRole.STUDENT:
        me = db.query(Student).filter(Student.user_id == current_user.id).first()
        if not me or me.id != payload.student_id:
            raise HTTPException(status_code=403, detail="You can only confirm your own registration")
    student = db.query(Student).filter(Student.id == payload.student_id).first()
    company = db.query(Company).filter(Company.id == payload.company_id).first()
    if not student or not company:
        raise HTTPException(status_code=404, detail="Student or company not found")
    _ensure_not_blocked(student)
    reg, _ = _do_confirm_external(db, student, company,
                                  payload.company_reg_number, payload.proof_url,
                                  payload.form_responses)
    return reg


@router.get("/confirm-external-link", response_class=HTMLResponse)
def confirm_external_link(token: str = Query(...), db: Session = Depends(get_db)):
    """One-click confirmation from a reminder email (signed token, no login)."""
    data = decode_token(token)
    if not data or data.get("type") != "quick_register":
        return _quick_page("Link Invalid or Expired", "Please log in to the portal to confirm your registration.", ok=False)
    student = db.query(Student).filter(Student.id == data.get("sub")).first()
    company = db.query(Company).filter(Company.id == data.get("cid")).first()
    if not student or not company:
        return _quick_page("Not Found", "The student or drive could not be found.", ok=False)
    reg, created = _do_confirm_external(db, student, company)
    if created:
        return _quick_page("Thanks for Confirming!", f"{student.name}, we've recorded that you completed the {company.name} registration.", ok=True)
    return _quick_page("Already Recorded", f"{student.name}, your {company.name} registration was already on record.", ok=True)


@router.post("/reconcile-upload")
async def reconcile_upload(
    company_id: str = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_staff),
):
    """Upload the COMPANY'S official applicant list (CSV of roll numbers).
    - Registrations found on the list -> verified=True
    - Portal-claimed but missing from the list -> flagged in the report
    - On the list but unknown to the portal -> registration auto-created (source=company_list)"""
    company = db.query(Company).filter(Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")

    raw = (await file.read()).decode("utf-8-sig", errors="ignore")
    rolls: set[str] = set()
    try:
        reader = _csv.DictReader(_io.StringIO(raw))
        roll_col = None
        for col in (reader.fieldnames or []):
            if col and col.strip().lower().replace(" ", "_") in ("roll_number", "rollno", "roll", "roll_no"):
                roll_col = col; break
        if roll_col:
            for row in reader:
                v = (row.get(roll_col) or "").strip()
                if v: rolls.add(v.upper())
    except Exception:
        pass
    if not rolls:
        for line in raw.splitlines():
            v = line.strip().strip(",").upper()
            if v and v not in ("ROLL_NUMBER", "ROLLNO", "ROLL"):
                rolls.add(v)
    if not rolls:
        raise HTTPException(status_code=400, detail="No roll numbers found in the file")

    regs = db.query(Registration).filter(Registration.company_id == company_id).all()
    students_by_id = {s.id: s for s in db.query(Student).all()}
    students_by_roll = {s.roll_number.upper(): s for s in students_by_id.values()}

    verified, claimed_missing, created_from_list, unknown_rolls = [], [], [], []
    company_student_ids = set()

    for roll in rolls:
        s = students_by_roll.get(roll)
        if not s:
            unknown_rolls.append(roll)
            continue
        company_student_ids.add(s.id)

    regs_by_student = {r.student_id: r for r in regs}
    now = datetime.utcnow()

    for sid in company_student_ids:
        s = students_by_id[sid]
        reg = regs_by_student.get(sid)
        if reg:
            reg.verified = True
            verified.append(s.roll_number)
        else:
            db.add(Registration(
                student_id=sid, company_id=company_id,
                status="registered", applied_at=now,
                source="company_list", verified=True,
                timeline=[{"stage": "registered", "timestamp": now.isoformat(),
                           "note": "Added from the company's official applicant list"}],
            ))
            created_from_list.append(s.roll_number)

    for reg in regs:
        if reg.student_id not in company_student_ids:
            s = students_by_id.get(reg.student_id)
            claimed_missing.append({
                "roll_number": s.roll_number if s else "?",
                "name": s.name if s else "?",
                "source": reg.source,
            })

    db.commit()
    log_action(db, "Reconciliation Upload",
               f"{company.name}: {len(verified)} verified, {len(created_from_list)} added from list, {len(claimed_missing)} mismatches",
               current_user.full_name, current_user.role.value.title())

    return {
        "verified": len(verified),
        "created_from_company_list": created_from_list,
        "claimed_but_missing_from_list": claimed_missing,
        "rolls_not_in_system": unknown_rolls,
    }


@router.get("/pipeline/{company_id}")
def drive_pipeline_view(company_id: str, db: Session = Depends(get_db),
                        current_user: User = Depends(require_staff)):
    """The drive's dynamic pipeline: ordered stages, each with its students."""
    company = db.query(Company).filter(Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")

    regs = db.query(Registration).filter(Registration.company_id == company_id).all()
    students = {s.id: s for s in db.query(Student).filter(
        Student.id.in_([r.student_id for r in regs])
    ).all()} if regs else {}

    stages = full_pipeline(company) + [{"key": "rejected", "label": "Rejected"}]
    by_stage = {s["key"]: [] for s in stages}
    for r in regs:
        st = students.get(r.student_id)
        if not st:
            continue
        by_stage.setdefault(r.status, []).append({
            "registration_id": r.id, "student_id": st.id, "name": st.name,
            "roll_number": st.roll_number, "department": st.department,
            "cgpa": st.cgpa, "source": r.source, "verified": bool(r.verified),
        })

    return {
        "company": {"id": company.id, "name": company.name, "roles": company.roles or [company.role]},
        "stages": [
            {"key": s["key"], "label": s["label"],
             "count": len(by_stage.get(s["key"], [])),
             "students": sorted(by_stage.get(s["key"], []), key=lambda x: x["roll_number"])}
            for s in stages
        ],
    }
