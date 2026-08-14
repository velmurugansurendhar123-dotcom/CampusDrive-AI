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
from app.services.resume_parser import analyze_resume
from app.models.resume_score import ResumeScore
from datetime import datetime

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

    # read once: save to disk AND analyze
    content = await file.read()
    await file.seek(0)
    url = await _save_file(file, "resumes", ALLOWED_RESUME_TYPES)
    student.resume_url = url

    analysis = analyze_resume(content, file.filename or "")
    record = db.query(ResumeScore).filter(ResumeScore.student_id == student_id).first()
    if record:
        record.score = analysis["score"]
        record.found_sections = analysis["found_sections"]
        record.missing_sections = analysis["missing_sections"]
        record.suggestions = analysis["suggestions"]
        record.word_count = analysis["word_count"]
        record.analyzed_at = datetime.utcnow()
    else:
        db.add(ResumeScore(student_id=student_id, **{
            "score": analysis["score"],
            "found_sections": analysis["found_sections"],
            "missing_sections": analysis["missing_sections"],
            "suggestions": analysis["suggestions"],
            "word_count": analysis["word_count"],
        }))
    db.commit()
    log_action(db, "Resume Uploaded", f"{student.name} ({student.roll_number}) - score {analysis['score']}/100", current_user.full_name, current_user.role.value.title())
    return {"resume_url": url, "resume_score": analysis}


@router.get("/resume-score/{student_id}")
def get_resume_score(student_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    record = db.query(ResumeScore).filter(ResumeScore.student_id == student_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="No resume analysis yet. Upload a resume first.")
    return {
        "score": record.score,
        "found_sections": record.found_sections,
        "missing_sections": record.missing_sections,
        "suggestions": record.suggestions,
        "word_count": record.word_count,
        "analyzed_at": record.analyzed_at.isoformat() + "Z",
    }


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


@router.post("/user-photo")
async def upload_user_photo(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Profile photo for the logged-in user (any role)."""
    url = await _save_file(file, "photos", ALLOWED_IMAGE_TYPES)
    current_user.photo_url = url
    db.commit()
    log_action(db, "Profile Photo Updated", current_user.email, current_user.full_name, current_user.role.value.title())
    return {"photo_url": url}


@router.post("/registration-proof")
async def upload_registration_proof(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Screenshot / PDF proof that a student completed a company's external form."""
    url = await _save_file(file, "proofs", ALLOWED_IMAGE_TYPES | {"application/pdf"})
    return {"proof_url": url}
