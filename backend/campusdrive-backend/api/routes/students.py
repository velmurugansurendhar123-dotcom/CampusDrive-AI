import math
import io
import csv
from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import or_

from app.core.database import get_db
from app.models.student import Student, PlacementStatus, Gender
from app.models.user import User
from app.schemas.student import (
    StudentCreate, StudentUpdate, StudentOut, PaginatedStudents, BulkDeleteRequest,
)
from app.api.deps import require_staff, get_current_user
from app.services.audit import log_action

router = APIRouter(prefix="/students", tags=["Students"])


@router.get("", response_model=PaginatedStudents)
def list_students(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    search: str | None = None,
    department: str | None = None,
    section: str | None = None,
    batch: str | None = None,
    gender: Gender | None = None,
    min_cgpa: float | None = None,
    max_cgpa: float | None = None,
    standing_arrears: int | None = None,
    history_arrears: int | None = None,
    resume_uploaded: bool | None = None,
    placement_status: PlacementStatus | None = None,
    sort_by: str = "name",
    sort_order: str = Query("asc", pattern="^(asc|desc)$"),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=1000),
):
    query = db.query(Student)

    if search:
        like = f"%{search}%"
        query = query.filter(
            or_(Student.name.ilike(like), Student.roll_number.ilike(like), Student.email.ilike(like))
        )
    if department:
        query = query.filter(Student.department == department)
    if section:
        query = query.filter(Student.section == section)
    if batch:
        query = query.filter(Student.batch == batch)
    if gender:
        query = query.filter(Student.gender == gender)
    if min_cgpa is not None:
        query = query.filter(Student.cgpa >= min_cgpa)
    if max_cgpa is not None:
        query = query.filter(Student.cgpa <= max_cgpa)
    if standing_arrears is not None:
        query = query.filter(Student.standing_arrears == standing_arrears)
    if history_arrears is not None:
        query = query.filter(Student.history_arrears == history_arrears)
    if resume_uploaded is not None:
        query = query.filter(Student.resume_url.isnot(None) if resume_uploaded else Student.resume_url.is_(None))
    if placement_status:
        query = query.filter(Student.placement_status == placement_status)

    total = query.count()

    sort_column = getattr(Student, sort_by, Student.name)
    query = query.order_by(sort_column.desc() if sort_order == "desc" else sort_column.asc())

    items = query.offset((page - 1) * page_size).limit(page_size).all()
    total_pages = math.ceil(total / page_size) if total else 1

    return PaginatedStudents(items=items, total=total, page=page, page_size=page_size, total_pages=total_pages)


@router.get("/{student_id}", response_model=StudentOut)
def get_student(student_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    return student


@router.post("", response_model=StudentOut, status_code=201)
def create_student(payload: StudentCreate, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    if db.query(Student).filter(Student.roll_number == payload.roll_number).first():
        raise HTTPException(status_code=400, detail="A student with this roll number already exists")
    if db.query(Student).filter(Student.email == payload.email).first():
        raise HTTPException(status_code=400, detail="A student with this email already exists")

    student = Student(**payload.model_dump())
    db.add(student)
    db.commit()
    db.refresh(student)
    log_action(db, "Student Created", f"{student.name} ({student.roll_number})", current_user.full_name, current_user.role.value.title())
    return student


@router.put("/{student_id}", response_model=StudentOut)
def update_student(
    student_id: str, payload: StudentUpdate, db: Session = Depends(get_db), current_user: User = Depends(require_staff)
):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(student, field, value)

    db.commit()
    db.refresh(student)
    return student


@router.delete("/{student_id}", status_code=204)
def delete_student(student_id: str, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    name, roll = student.name, student.roll_number
    db.delete(student)
    db.commit()
    log_action(db, "Student Deleted", f"{name} ({roll})", current_user.full_name, current_user.role.value.title(), "Warning")


@router.post("/bulk-delete", status_code=200)
def bulk_delete_students(payload: BulkDeleteRequest, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    deleted = db.query(Student).filter(Student.id.in_(payload.ids)).delete(synchronize_session=False)
    db.commit()
    log_action(db, "Bulk Delete Students", f"{deleted} students removed", current_user.full_name, current_user.role.value.title(), "Warning")
    return {"deleted_count": deleted}


@router.post("/bulk-import", status_code=201)
async def bulk_import_students(
    file: UploadFile = File(...), db: Session = Depends(get_db), current_user: User = Depends(require_staff)
):
    """Accepts a CSV file with columns matching StudentCreate fields."""
    if not file.filename.endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only CSV files are supported for bulk import")

    content = (await file.read()).decode("utf-8")
    reader = csv.DictReader(io.StringIO(content))

    created, skipped, errors = 0, 0, []
    for i, row in enumerate(reader, start=2):
        try:
            if db.query(Student).filter(Student.roll_number == row["roll_number"]).first():
                skipped += 1
                continue
            student = Student(
                roll_number=row["roll_number"],
                name=row["name"],
                email=row["email"],
                phone=row.get("phone"),
                department=row["department"],
                section=row.get("section"),
                batch=row["batch"],
                gender=row.get("gender") or None,
                cgpa=float(row.get("cgpa") or 0),
                tenth_percentage=float(row.get("tenth_percentage") or 0),
                twelfth_percentage=float(row.get("twelfth_percentage") or 0),
                standing_arrears=int(row.get("standing_arrears") or 0),
                history_arrears=int(row.get("history_arrears") or 0),
            )
            db.add(student)
            created += 1
        except Exception as e:
            errors.append({"row": i, "error": str(e)})

    db.commit()
    return {"created": created, "skipped": skipped, "errors": errors}


@router.get("/bulk-export/csv")
def bulk_export_students(db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    students = db.query(Student).all()
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow([
        "roll_number", "name", "email", "phone", "department", "section", "batch",
        "gender", "cgpa", "tenth_percentage", "twelfth_percentage",
        "standing_arrears", "history_arrears", "placement_status",
    ])
    for s in students:
        writer.writerow([
            s.roll_number, s.name, s.email, s.phone, s.department, s.section, s.batch,
            s.gender.value if s.gender else "", s.cgpa, s.tenth_percentage, s.twelfth_percentage,
            s.standing_arrears, s.history_arrears, s.placement_status.value,
        ])
    buffer.seek(0)
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=students_export.csv"},
    )
