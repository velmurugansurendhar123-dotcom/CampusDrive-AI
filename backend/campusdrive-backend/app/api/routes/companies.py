from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.company import Company, DriveStatus
from app.models.user import User
from app.schemas.company import CompanyCreate, CompanyUpdate, CompanyOut
from app.services.pipeline import normalize_stages
from app.api.deps import require_staff, get_current_user
from app.services.audit import log_action

router = APIRouter(prefix="/companies", tags=["Companies"])



def _auto_expire_drives(db: Session):
    """Mark drives as CLOSED once their registration deadline has passed.
    Data is preserved -- the drive just moves out of the students' view."""
    from datetime import datetime as _dt
    now = _dt.utcnow()
    expired = db.query(Company).filter(
        Company.deadline != None,
        Company.deadline < now,
        Company.status != DriveStatus.CLOSED,
    ).all()
    changed = False
    for c in expired:
        c.status = DriveStatus.CLOSED
        changed = True
    if changed:
        db.commit()
    return len(expired)

@router.get("", response_model=list[CompanyOut])
def list_companies(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    status: DriveStatus | None = None,
    search: str | None = None,
    include_closed: bool = False,
):
    _auto_expire_drives(db)  # flip past-deadline drives to CLOSED first
    query = db.query(Company)
    if status:
        query = query.filter(Company.status == status)
    elif not include_closed:
        # by default, hide expired/closed drives (toggle to show them)
        query = query.filter(Company.status != DriveStatus.CLOSED)
    if search:
        query = query.filter(Company.name.ilike(f"%{search}%"))
    return query.order_by(Company.created_at.desc()).all()


@router.get("/{company_id}", response_model=CompanyOut)
def get_company(company_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    company = db.query(Company).filter(Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    return company


@router.post("", response_model=CompanyOut, status_code=201)
def create_company(payload: CompanyCreate, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    data = payload.model_dump()
    data["pipeline_stages"] = normalize_stages(data.get("pipeline_stages"))
    data["roles"] = [r.strip() for r in (data.get("roles") or []) if r and r.strip()]
    if not data["roles"] and data.get("role"):
        data["roles"] = [data["role"]]
    if data["roles"]:
        data["role"] = data["roles"][0]
    company = Company(**data)
    db.add(company)
    db.commit()
    db.refresh(company)
    log_action(db, "Company Created", f"{company.name} - {company.role} ({company.package} LPA)", current_user.full_name, current_user.role.value.title())
    return company


@router.put("/{company_id}", response_model=CompanyOut)
def update_company(company_id: str, payload: CompanyUpdate, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    company = db.query(Company).filter(Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    updates = payload.model_dump(exclude_unset=True)
    if "pipeline_stages" in updates:
        updates["pipeline_stages"] = normalize_stages(updates["pipeline_stages"])
    if "roles" in updates and updates["roles"] is not None:
        updates["roles"] = [r.strip() for r in updates["roles"] if r and r.strip()]
        if updates["roles"]:
            updates["role"] = updates["roles"][0]
    for field, value in updates.items():
        setattr(company, field, value)
    db.commit()
    db.refresh(company)
    return company


@router.delete("/{company_id}", status_code=204)
def delete_company(company_id: str, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    company = db.query(Company).filter(Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    name = company.name

    # Cascade cleanup so nothing orphaned remains (keeps student counts accurate).
    from app.models.eligibility import EligibilityRule, EligibilityResult
    from app.models.registration import Registration
    from app.models.email_log import EmailLog
    from app.models.link_click import LinkClick

    deleted_regs = db.query(Registration).filter(Registration.company_id == company_id).delete(synchronize_session=False)
    db.query(EligibilityRule).filter(EligibilityRule.company_id == company_id).delete(synchronize_session=False)
    try:
        db.query(EligibilityResult).filter(EligibilityResult.company_id == company_id).delete(synchronize_session=False)
    except Exception:
        pass
    try:
        db.query(EmailLog).filter(EmailLog.company_id == company_id).delete(synchronize_session=False)
        db.query(LinkClick).filter(LinkClick.company_id == company_id).delete(synchronize_session=False)
    except Exception:
        pass

    db.delete(company)
    db.commit()
    log_action(db, "Company Deleted",
               f"{name} (+ {deleted_regs} registrations and its eligibility rules cleaned up)",
               current_user.full_name, current_user.role.value.title(), "Warning")
