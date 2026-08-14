from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel, EmailStr

from app.core.database import get_db
from app.core.security import hash_password
from app.models.user import User
from app.models.student import Student
from app.models.user import UserRole
from app.schemas.auth import UserOut
from app.api.deps import require_staff, require_admin
from app.models.audit_log import AuditLog
from app.services.audit import log_action

router = APIRouter(prefix="/admin", tags=["Admin"])

DEPARTMENTS = ["CSE", "AI&ML", "IT", "ECE", "EEE", "MECH", "CIVIL"]


class UserCreateRequest(BaseModel):
    full_name: str
    email: EmailStr
    password: str
    role: UserRole
    phone: str | None = None
    department: str | None = None


class UserUpdateRequest(BaseModel):
    full_name: str | None = None
    role: UserRole | None = None
    phone: str | None = None
    department: str | None = None
    is_active: bool | None = None


@router.get("/users", response_model=list[UserOut])
def list_users(db: Session = Depends(get_db), current_user: User = Depends(require_admin)):
    return db.query(User).order_by(User.created_at.desc()).all()


@router.post("/users", response_model=UserOut, status_code=201)
def create_user(payload: UserCreateRequest, db: Session = Depends(get_db), current_user: User = Depends(require_admin)):
    if db.query(User).filter(User.email == payload.email).first():
        raise HTTPException(status_code=400, detail="A user with this email already exists")
    user = User(
        full_name=payload.full_name,
        email=payload.email,
        hashed_password=hash_password(payload.password),
        role=payload.role,
        phone=payload.phone,
        department=payload.department,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.put("/users/{user_id}", response_model=UserOut)
def update_user(user_id: str, payload: UserUpdateRequest, db: Session = Depends(get_db), current_user: User = Depends(require_admin)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(user, field, value)
    db.commit()
    db.refresh(user)
    return user


@router.delete("/users/{user_id}", status_code=204)
def delete_user(user_id: str, db: Session = Depends(get_db), current_user: User = Depends(require_admin)):
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="You cannot delete your own account")
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    db.delete(user)
    db.commit()


@router.get("/departments")
def list_departments(current_user: User = Depends(require_admin)):
    return {"departments": DEPARTMENTS}


def _filtered_logs(db, user, module, action_type, date_from, date_to, limit=1000):
    from datetime import datetime as _dt
    q = db.query(AuditLog)
    if user and user != "All":
        q = q.filter(AuditLog.user_name == user)
    if module and module != "All":
        q = q.filter(AuditLog.module == module)
    if action_type and action_type != "All":
        q = q.filter(AuditLog.action == action_type)
    if date_from:
        try:
            q = q.filter(AuditLog.timestamp >= _dt.fromisoformat(date_from))
        except ValueError:
            pass
    if date_to:
        try:
            end = _dt.fromisoformat(date_to)
            end = end.replace(hour=23, minute=59, second=59)
            q = q.filter(AuditLog.timestamp <= end)
        except ValueError:
            pass
    return q.order_by(AuditLog.timestamp.desc()).limit(min(limit, 2000)).all()


@router.get("/logs")
def list_system_logs(
    limit: int = 200,
    user: str | None = None,
    module: str | None = None,
    action_type: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    logs = _filtered_logs(db, user, module, action_type, date_from, date_to, limit)
    return [
        {
            "id": l.id,
            "timestamp": l.timestamp.isoformat(),
            "user": l.user_name,
            "role": l.user_role,
            "action": l.action,
            "module": l.module or "General",
            "ip_address": l.ip_address or "-",
            "details": l.details,
            "status": l.status,
        }
        for l in logs
    ]


@router.get("/logs/filters")
def log_filter_options(db: Session = Depends(get_db), current_user: User = Depends(require_admin)):
    """Distinct users / modules / action types to populate filter dropdowns."""
    users = [r[0] for r in db.query(AuditLog.user_name).distinct().all() if r[0]]
    modules = [r[0] for r in db.query(AuditLog.module).distinct().all() if r[0]]
    actions = [r[0] for r in db.query(AuditLog.action).distinct().all() if r[0]]
    return {"users": sorted(users), "modules": sorted(modules), "action_types": sorted(actions)}


@router.get("/logs/export")
def export_logs(
    fmt: str = Query("excel", pattern="^(excel|pdf|csv)$"),
    user: str | None = None,
    module: str | None = None,
    action_type: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    from fastapi.responses import StreamingResponse
    from app.services.report_generator import (
        generate_excel_report, generate_pdf_report, generate_csv_report,
    )
    logs = _filtered_logs(db, user, module, action_type, date_from, date_to, limit=2000)
    headers = ["Timestamp", "User", "Role", "Module", "Action", "IP Address", "Status", "Details"]
    rows = [
        [l.timestamp.strftime("%Y-%m-%d %H:%M:%S"), l.user_name, l.user_role,
         l.module or "General", l.action, l.ip_address or "-", l.status, l.details]
        for l in logs
    ]
    if fmt == "pdf":
        buf = generate_pdf_report("System Audit Log", headers, rows)
        media, ext = "application/pdf", "pdf"
    elif fmt == "csv":
        buf = generate_csv_report("System Audit Log", headers, rows)
        media, ext = "text/csv", "csv"
    else:
        buf = generate_excel_report("System Audit Log", headers, rows)
        media = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        ext = "xlsx"
    log_action(db, "Reports Downloaded", f"Audit log export ({fmt}, {len(rows)} entries)",
               current_user.full_name, "Admin", module="Reports")
    return StreamingResponse(buf, media_type=media,
                             headers={"Content-Disposition": f"attachment; filename=audit_log.{ext}"})


# ---------------- Admin dashboard + student control ----------------

@router.get("/dashboard")
def admin_dashboard(db: Session = Depends(get_db), current_user: User = Depends(require_admin)):
    from app.models.company import Company
    from app.models.registration import Registration
    from app.models.audit_log import AuditLog

    students = db.query(Student).filter((Student.is_deleted == False) | (Student.is_deleted.is_(None))).all()
    total = len(students)
    placed = len([s for s in students if (s.placement_status.value if hasattr(s.placement_status, "value") else s.placement_status) == "placed"])
    blocked = len([s for s in students if s.is_blocked])
    companies = db.query(Company).count()
    active_drives = db.query(Company).filter(Company.status.in_(["active", "upcoming"])).count()
    regs = db.query(Registration).count()
    users = db.query(User).count()

    return {
        "total_students": total,
        "placed_students": placed,
        "placement_rate": round(placed / total * 100, 1) if total else 0,
        "blocked_students": blocked,
        "total_companies": companies,
        "active_drives": active_drives,
        "total_registrations": regs,
        "total_users": users,
    }


class BlockRequest(BaseModel):
    reason: str


@router.post("/students/{student_id}/block")
def block_student(student_id: str, payload: BlockRequest, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    student.is_blocked = True
    student.block_reason = payload.reason
    hist = list(student.block_history or [])
    hist.append({"action": "blocked", "reason": payload.reason, "by": current_user.full_name,
                 "at": datetime.utcnow().isoformat() + "Z"})
    student.block_history = hist
    db.commit()
    log_action(db, "Student Blocked", f"{student.name} ({student.roll_number}): {payload.reason}",
               current_user.full_name, current_user.role.value.title())
    return {"is_blocked": True, "reason": payload.reason}


@router.post("/students/{student_id}/unblock")
def unblock_student(student_id: str, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    student.is_blocked = False
    prev = student.block_reason
    student.block_reason = None
    hist = list(student.block_history or [])
    hist.append({"action": "unblocked", "reason": prev, "by": current_user.full_name,
                 "at": datetime.utcnow().isoformat() + "Z"})
    student.block_history = hist
    db.commit()
    log_action(db, "Student Unblocked", f"{student.name} ({student.roll_number})",
               current_user.full_name, current_user.role.value.title())
    return {"is_blocked": False}


class ResetPasswordRequest(BaseModel):
    new_password: str


@router.post("/students/{student_id}/reset-password")
def reset_student_password(student_id: str, payload: ResetPasswordRequest, db: Session = Depends(get_db), current_user: User = Depends(require_admin)):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student or not student.user_id:
        raise HTTPException(status_code=404, detail="Student or linked account not found")
    if len(payload.new_password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    user = db.query(User).filter(User.id == student.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Linked user account not found")
    user.hashed_password = hash_password(payload.new_password)
    db.commit()
    log_action(db, "Password Reset", f"Reset password for {student.name} ({student.roll_number})",
               current_user.full_name, "Admin")
    return {"message": "Password reset successfully"}


@router.get("/students/{student_id}/control")
def student_control_panel(student_id: str, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    user = db.query(User).filter(User.id == student.user_id).first() if student.user_id else None
    coordinators = db.query(User).filter(User.role == "coordinator").all()
    return {
        "student": {
            "id": student.id, "name": student.name, "roll_number": student.roll_number,
            "register_number": student.register_number, "email": student.email,
            "department": student.department, "section": student.section, "batch": student.batch,
            "cgpa": student.cgpa, "tenth_percentage": student.tenth_percentage,
            "twelfth_percentage": student.twelfth_percentage,
            "standing_arrears": student.standing_arrears, "history_arrears": student.history_arrears,
            "placement_status": student.placement_status.value if hasattr(student.placement_status, "value") else student.placement_status,
            "is_blocked": student.is_blocked, "block_reason": student.block_reason,
            "portal_access": student.portal_access if student.portal_access is not None else True,
            "block_history": student.block_history or [],
            "coordinator_id": student.coordinator_id,
            "has_login": bool(user),
            "last_login": user.last_login.isoformat() + "Z" if user and user.last_login else None,
        },
        "coordinators": [{"id": c.id, "name": c.full_name, "department": c.department} for c in coordinators],
    }


class StudentAcademicUpdate(BaseModel):
    cgpa: float | None = None
    tenth_percentage: float | None = None
    twelfth_percentage: float | None = None
    standing_arrears: int | None = None
    history_arrears: int | None = None
    department: str | None = None
    section: str | None = None
    coordinator_id: str | None = None


@router.put("/students/{student_id}/academics")
def admin_update_academics(student_id: str, payload: StudentAcademicUpdate, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    updates = payload.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(student, k, v)
    db.commit()
    log_action(db, "Student Academics Updated",
               f"{student.name} ({student.roll_number}): {', '.join(updates.keys())}",
               current_user.full_name, current_user.role.value.title())
    return {"message": "Updated", "fields": list(updates.keys())}


@router.post("/students/{student_id}/soft-delete")
def soft_delete_student(student_id: str, db: Session = Depends(get_db), current_user: User = Depends(require_admin)):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    student.is_deleted = True
    db.commit()
    log_action(db, "Student Archived (soft delete)", f"{student.name} ({student.roll_number})",
               current_user.full_name, "Admin")
    return {"message": "Student archived (history preserved)"}


@router.post("/students/{student_id}/portal-access")
def set_portal_access(student_id: str, enabled: bool = Query(...), db: Session = Depends(get_db),
                      current_user: User = Depends(require_staff)):
    """Enable/disable a student's ability to log in to the portal (data preserved)."""
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    student.portal_access = enabled
    db.commit()
    log_action(db, "Portal Access " + ("Enabled" if enabled else "Disabled"),
               f"{student.name} ({student.roll_number})",
               current_user.full_name, current_user.role.value.title(), module="Students")
    return {"portal_access": enabled}
