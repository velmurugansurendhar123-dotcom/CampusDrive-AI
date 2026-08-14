from datetime import datetime
from sqlalchemy import Column, String, Integer, DateTime, JSON, ForeignKey
from app.core.database import Base
from app.models.user import gen_uuid


class ResumeScore(Base):
    """Parsed resume analysis for a student (latest upload)."""
    __tablename__ = "resume_scores"

    id = Column(String, primary_key=True, default=gen_uuid)
    student_id = Column(String, ForeignKey("students.id"), unique=True, nullable=False)
    score = Column(Integer, default=0)                 # 0-100
    found_sections = Column(JSON, default=list)        # ["Contact Email", "Skills", ...]
    missing_sections = Column(JSON, default=list)
    suggestions = Column(JSON, default=list)
    word_count = Column(Integer, default=0)
    analyzed_at = Column(DateTime, default=datetime.utcnow)
