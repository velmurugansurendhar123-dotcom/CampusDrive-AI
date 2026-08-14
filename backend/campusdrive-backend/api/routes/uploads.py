import os
import uuid
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models.student import Student
from app.models.user import User
from app.api.deps import get_current_user
from app.services.audit import log_action

router = APIRouter(prefix="/uploads", tags=["Uploads"])

ALLOWED_RESUME_TYPES = {".pdf", ".doc", ".docx"}
ALLOWED_IMAGE_TYPES = {".png", ".jpg", ".jpeg", ".webp"}


async def _save_file(file: UploadFile, subdir: str, allowed: set[str]) -> str:
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in allowed:
        raise HTTPException(status_code=400, detail=f"File type {ext} not allowed. Allowed: {', '.join(sorted(allowed))}")

    content = await file.read()
    if len(content) > settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024:
        raise HTTPException(status_code=400, detail=f"File exceeds {settings.MAX_UPLOAD_SIZE_MB}MB limit")

    directory = os.path.join(settings.UPLOAD_DIR, subdir)
    os.makedirs(directory, exist_ok=True)
    filename = f"{uuid.uuid4().hex}{ext}"
    path = os.path.join(directory, filename)
    with open(path, "wb") as f:
        f.write(content)
    return f"/uploads/{subdir}/{filename}"


@router.post("/resume/{student_id}")
async def upload_resume(
    student_id: str, file: UploadFile = File(...),
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user),
):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    url = await _save_file(file, "resumes", ALLOWED_RESUME_TYPES)
    student.resume_url = url
    db.commit()
    log_action(db, "Resume Uploaded", f"{student.name} ({student.roll_number})", current_user.full_name, current_user.role.value.title())
    return {"resume_url": url}


@router.post("/photo/{student_id}")
async def upload_photo(
    student_id: str, file: UploadFile = File(...),
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user),
):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    url = await _save_file(file, "photos", ALLOWED_IMAGE_TYPES)
    student.photo_url = url
    db.commit()
    return {"photo_url": url}
