from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.registration import Registration, RegistrationStatus
from app.models.student import Student, PlacementStatus
from app.models.company import Company
from app.models.user import User, UserRole
from app.schemas.registration import RegistrationCreate, RegistrationStatusUpdate, RegistrationOut
from app.api.deps import require_staff, get_current_user
from app.services.audit import log_action
from app.services.email_service import send_registration_confirmation, send_status_update

router = APIRouter(prefix="/registrations", tags=["Registrations"])


@router.get("", response_model=list[RegistrationOut])
def list_registrations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    company_id: str | None = None,
    student_id: str | None = None,
    status: RegistrationStatus | None = None,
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

    if not db.query(Student).filter(Student.id == payload.student_id).first():
        raise HTTPException(status_code=404, detail="Student not found")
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
        status=RegistrationStatus.REGISTERED,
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
        "stage": payload.status.value,
        "timestamp": datetime.utcnow().isoformat(),
        "note": payload.note or f"Moved to {payload.status.value.replace('_', ' ').title()} stage",
    })
    reg.timeline = timeline

    # Keep student placement status in sync
    student = db.query(Student).filter(Student.id == reg.student_id).first()
    if student:
        if payload.status in (RegistrationStatus.OFFER, RegistrationStatus.JOINED):
            student.placement_status = PlacementStatus.PLACED
        elif payload.status in (
            RegistrationStatus.ASSESSMENT, RegistrationStatus.TECHNICAL, RegistrationStatus.HR
        ) and student.placement_status == PlacementStatus.NOT_PLACED:
            student.placement_status = PlacementStatus.IN_PROCESS

    db.commit()
    db.refresh(reg)

    company = db.query(Company).filter(Company.id == reg.company_id).first()
    if student and company:
        send_status_update(student.email, student.name, company.name, payload.status.value)
        log_action(db, "Registration Status Updated", f"{student.name} -> {payload.status.value.title()} ({company.name})", current_user.full_name, current_user.role.value.title())
    return reg


@router.delete("/{registration_id}", status_code=204)
def delete_registration(registration_id: str, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    reg = db.query(Registration).filter(Registration.id == registration_id).first()
    if not reg:
        raise HTTPException(status_code=404, detail="Registration not found")
    db.delete(reg)
    db.commit()
