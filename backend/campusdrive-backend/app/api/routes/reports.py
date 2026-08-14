from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.student import Student, PlacementStatus
from app.models.company import Company
from app.models.registration import Registration
from app.models.eligibility import EligibilityResult, EligibilityRule
from app.models.user import User
from app.api.deps import require_staff
from app.services.report_generator import (
    generate_excel_report, generate_pdf_report, generate_csv_report,
)
from app.services.eligibility_engine import evaluate_students
from app.services.pipeline import stage_label, full_pipeline
from app.services.audit import log_action

router = APIRouter(prefix="/reports", tags=["Reports"])

STUDENT_HEADERS = ["Roll Number", "Register No", "Name", "Email", "Department", "Section",
                   "Batch", "CGPA", "Arrears", "Placement Status"]


def _pstatus(s):
    return s.placement_status.value if hasattr(s.placement_status, "value") else s.placement_status


def _student_rows(students):
    return [
        [s.roll_number, s.register_number or "-", s.name, s.email, s.department,
         s.section, s.batch, s.cgpa, s.standing_arrears, _pstatus(s)]
        for s in students
    ]


def _active_students(db):
    return db.query(Student).filter(
        (Student.is_deleted == False) | (Student.is_deleted.is_(None))
    )


def _stream(buffer, filename: str, fmt: str):
    ext = {"pdf": "pdf", "excel": "xlsx", "csv": "csv"}[fmt]
    media = {
        "pdf": "application/pdf",
        "excel": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "csv": "text/csv",
    }[fmt]
    return StreamingResponse(
        buffer, media_type=media,
        headers={"Content-Disposition": f"attachment; filename={filename}.{ext}"},
    )


def _generate(title: str, headers: list, rows: list, fmt: str):
    if fmt == "pdf":
        return generate_pdf_report(title, headers, rows)
    if fmt == "csv":
        return generate_csv_report(title, headers, rows)
    return generate_excel_report(title, headers, rows)


FMT = Query("excel", pattern="^(excel|pdf|csv)$")


# ---- report catalog (drives the frontend UI) ----
@router.get("/types")
def report_types(current_user: User = Depends(require_staff)):
    return [
        {"key": "placed", "label": "Placed Students Report", "filters": ["department", "batch"]},
        {"key": "eligible", "label": "Eligible Students Report", "filters": ["company_id"]},
        {"key": "drive_registration", "label": "Drive Registration Report", "filters": ["company_id"]},
        {"key": "company_wise", "label": "Company-wise Report", "filters": []},
        {"key": "department_wise", "label": "Department-wise Report", "filters": []},
        {"key": "round_wise", "label": "Round-wise Report", "filters": ["company_id"]},
        {"key": "student_history", "label": "Student History Report", "filters": ["department", "batch"]},
    ]


def _apply_common_filters(q, department: str | None, batch: str | None):
    if department and department != "All":
        q = q.filter(Student.department == department)
    if batch and batch != "All":
        q = q.filter(Student.batch == batch)
    return q


@router.get("/placed")
def placed_report(department: str | None = None, batch: str | None = None,
                  fmt: str = FMT, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    q = _apply_common_filters(_active_students(db).filter(Student.placement_status == PlacementStatus.PLACED),
                              department, batch)
    students = q.all()
    log_action(db, "Report Downloaded", f"Placed Students ({fmt}, {len(students)} rows)",
               current_user.full_name, current_user.role.value.title())
    return _stream(_generate("Placed Students Report", STUDENT_HEADERS, _student_rows(students), fmt),
                   "placed_students", fmt)


@router.get("/eligible")
def eligible_report(company_id: str, fmt: str = FMT,
                    db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    company = db.query(Company).filter(Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    rule = db.query(EligibilityRule).filter(EligibilityRule.company_id == company_id)\
        .order_by(EligibilityRule.created_at.desc()).first()
    students = _active_students(db).all()
    if rule:
        eligible, _ = evaluate_students(students, rule.conditions or [])
    else:
        eligible = students
    log_action(db, "Report Downloaded", f"Eligible Students - {company.name} ({fmt})",
               current_user.full_name, current_user.role.value.title())
    return _stream(_generate(f"Eligible Students - {company.name}", STUDENT_HEADERS,
                             _student_rows(eligible), fmt), f"eligible_{company.name}", fmt)


@router.get("/drive-registration")
def drive_registration_report(company_id: str, fmt: str = FMT,
                              db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    company = db.query(Company).filter(Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    regs = db.query(Registration).filter(Registration.company_id == company_id).all()
    smap = {s.id: s for s in db.query(Student).all()}
    # dynamic columns for the drive's custom confirmation fields
    cfields = company.confirmation_fields or []
    field_labels = [f.get("label", f.get("key", "")) for f in cfields]
    field_keys = [f.get("key") for f in cfields]
    headers = (["Roll Number", "Name", "Department", "CGPA", "Current Stage",
                "Reg Number", "Source", "Verified", "Applied At"] + field_labels)
    rows = []
    for r in regs:
        s = smap.get(r.student_id)
        if not s:
            continue
        responses = r.form_responses or {}
        base = [s.roll_number, s.name, s.department, s.cgpa,
                stage_label(company, r.status), r.company_reg_number or "-", r.source,
                "Yes" if r.verified else "No",
                r.applied_at.strftime("%d %b %Y") if r.applied_at else "-"]
        base += [str(responses.get(k, "")) for k in field_keys]
        rows.append(base)
    rows.sort(key=lambda x: x[0])
    log_action(db, "Report Downloaded", f"Drive Registration - {company.name} ({fmt})",
               current_user.full_name, current_user.role.value.title())
    return _stream(_generate(f"Drive Registration - {company.name}", headers, rows, fmt),
                   f"drive_registration_{company.name}", fmt)


@router.get("/company-wise")
def company_wise_report(fmt: str = FMT, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    companies = db.query(Company).all()
    headers = ["Company", "Role", "Package (LPA)", "Location", "Status",
               "Registered", "Selected", "Rejected", "Deadline"]
    rows = []
    for c in companies:
        regs = db.query(Registration).filter(Registration.company_id == c.id).all()
        registered = len(regs)
        selected = len([r for r in regs if r.status in ("selected", "offer", "joined")])
        rejected = len([r for r in regs if r.status == "rejected"])
        rows.append([c.name, c.role, c.package, c.location or "-",
                     c.status.value if hasattr(c.status, "value") else c.status,
                     registered, selected, rejected,
                     c.deadline.strftime("%d %b %Y") if c.deadline else "-"])
    log_action(db, "Report Downloaded", f"Company-wise ({fmt})",
               current_user.full_name, current_user.role.value.title())
    return _stream(_generate("Company-wise Report", headers, rows, fmt), "company_wise", fmt)


@router.get("/department-wise")
def department_wise_report(fmt: str = FMT, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    students = _active_students(db).all()
    depts = {}
    for s in students:
        d = depts.setdefault(s.department, {"total": 0, "placed": 0, "packages": []})
        d["total"] += 1
        if _pstatus(s) == "placed":
            d["placed"] += 1
    headers = ["Department", "Total Students", "Placed", "Not Placed", "Placement %"]
    rows = []
    for dept, v in sorted(depts.items()):
        rate = round(v["placed"] / v["total"] * 100, 1) if v["total"] else 0
        rows.append([dept, v["total"], v["placed"], v["total"] - v["placed"], f"{rate}%"])
    log_action(db, "Report Downloaded", f"Department-wise ({fmt})",
               current_user.full_name, current_user.role.value.title())
    return _stream(_generate("Department-wise Placement Report", headers, rows, fmt), "department_wise", fmt)


@router.get("/round-wise")
def round_wise_report(company_id: str, fmt: str = FMT,
                      db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    company = db.query(Company).filter(Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    regs = db.query(Registration).filter(Registration.company_id == company_id).all()
    counts = {}
    for r in regs:
        counts[r.status] = counts.get(r.status, 0) + 1
    stages = full_pipeline(company) + [{"key": "rejected", "label": "Rejected"}, {"key": "no_show", "label": "No Show"}]
    headers = ["Round/Stage", "Students", "% of Registered"]
    total_reg = len(regs) or 1
    rows = [[s["label"], counts.get(s["key"], 0), f"{round(counts.get(s['key'], 0) / total_reg * 100, 1)}%"]
            for s in stages]
    log_action(db, "Report Downloaded", f"Round-wise - {company.name} ({fmt})",
               current_user.full_name, current_user.role.value.title())
    return _stream(_generate(f"Round-wise Report - {company.name}", headers, rows, fmt),
                   f"round_wise_{company.name}", fmt)


@router.get("/student-history")
def student_history_report(department: str | None = None, batch: str | None = None,
                           fmt: str = FMT, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    q = _apply_common_filters(_active_students(db), department, batch)
    students = q.all()
    regs_all = db.query(Registration).all()
    cmap = {c.id: c for c in db.query(Company).all()}
    regs_by_student = {}
    for r in regs_all:
        regs_by_student.setdefault(r.student_id, []).append(r)
    headers = ["Roll Number", "Name", "Department", "Drives Applied", "Attended", "Rejections", "Offers", "Placement Status"]
    rows = []
    for s in students:
        sregs = regs_by_student.get(s.id, [])
        attended = len([r for r in sregs if r.status not in ("registered", "eligible")])
        rejections = len([r for r in sregs if r.status == "rejected"])
        offers = len([r for r in sregs if r.status in ("offer", "joined")])
        rows.append([s.roll_number, s.name, s.department, len(sregs), attended, rejections, offers, _pstatus(s)])
    rows.sort(key=lambda x: x[0])
    log_action(db, "Report Downloaded", f"Student History ({fmt}, {len(rows)} rows)",
               current_user.full_name, current_user.role.value.title())
    return _stream(_generate("Student History Report", headers, rows, fmt), "student_history", fmt)
