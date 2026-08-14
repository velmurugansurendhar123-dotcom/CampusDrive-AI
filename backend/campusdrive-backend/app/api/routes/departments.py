from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.department import Department
from app.models.user import User
from app.api.deps import require_staff, require_admin, get_current_user
from app.services.audit import log_action

router = APIRouter(prefix="/departments", tags=["Departments"])

DEFAULT_DEPARTMENTS = [
    ("AI&ML", "AM"), ("ADS", "AD"), ("CSE", "CS"), ("IT", "IT"),
    ("ECE", "EC"), ("EEE", "EE"), ("MECH", "ME"), ("CIVIL", "CE"),
]
DEFAULT_SECTIONS = ["A", "B", "C"]


def seed_departments(db: Session):
    """Seed the default departments once, if the table is empty."""
    if db.query(Department).count() == 0:
        for name, code in DEFAULT_DEPARTMENTS:
            db.add(Department(name=name, code=code, sections=list(DEFAULT_SECTIONS), enabled=True))
        db.commit()


class DepartmentCreate(BaseModel):
    name: str
    code: str | None = None
    sections: list[str] = ["A", "B", "C"]
    enabled: bool = True


class DepartmentUpdate(BaseModel):
    name: str | None = None
    code: str | None = None
    sections: list[str] | None = None
    enabled: bool | None = None


def _out(d: Department):
    return {"id": d.id, "name": d.name, "code": d.code,
            "sections": d.sections or [], "enabled": d.enabled}


@router.get("")
def list_departments(
    only_enabled: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List departments. Drive-creation & import use only_enabled=true."""
    seed_departments(db)  # ensure defaults exist
    q = db.query(Department)
    if only_enabled:
        q = q.filter(Department.enabled == True)
    depts = q.order_by(Department.name).all()
    return [_out(d) for d in depts]


@router.post("", status_code=201)
def create_department(payload: DepartmentCreate, db: Session = Depends(get_db),
                      current_user: User = Depends(require_staff)):
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Department name is required")
    if db.query(Department).filter(Department.name == name).first():
        raise HTTPException(status_code=400, detail=f"Department '{name}' already exists")
    dept = Department(name=name, code=(payload.code or "").strip() or None,
                      sections=[s.strip() for s in payload.sections if s.strip()],
                      enabled=payload.enabled)
    db.add(dept)
    db.commit()
    db.refresh(dept)
    log_action(db, "Department Created", name, current_user.full_name,
               current_user.role.value.title(), module="Students")
    return _out(dept)


@router.put("/{dept_id}")
def update_department(dept_id: str, payload: DepartmentUpdate, db: Session = Depends(get_db),
                      current_user: User = Depends(require_staff)):
    dept = db.query(Department).filter(Department.id == dept_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")
    updates = payload.model_dump(exclude_unset=True)
    if "name" in updates and updates["name"]:
        new_name = updates["name"].strip()
        clash = db.query(Department).filter(Department.name == new_name, Department.id != dept_id).first()
        if clash:
            raise HTTPException(status_code=400, detail=f"Department '{new_name}' already exists")
        dept.name = new_name
    if "code" in updates:
        dept.code = (updates["code"] or "").strip() or None
    if "sections" in updates and updates["sections"] is not None:
        dept.sections = [s.strip() for s in updates["sections"] if s.strip()]
    if "enabled" in updates and updates["enabled"] is not None:
        dept.enabled = updates["enabled"]
    db.commit()
    db.refresh(dept)
    log_action(db, "Department Updated", dept.name, current_user.full_name,
               current_user.role.value.title(), module="Students")
    return _out(dept)


@router.delete("/{dept_id}", status_code=204)
def delete_department(dept_id: str, db: Session = Depends(get_db),
                      current_user: User = Depends(require_admin)):
    dept = db.query(Department).filter(Department.id == dept_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")
    name = dept.name
    db.delete(dept)
    db.commit()
    log_action(db, "Department Deleted", name, current_user.full_name, "Admin", module="Students")
