from datetime import datetime
from sqlalchemy import Column, String, DateTime, ForeignKey
from app.core.database import Base
from app.models.user import gen_uuid


class EmailLog(Base):
    """One row per student per campaign send. Powers sent/failed counts,
    retry, and double-send protection."""
    __tablename__ = "email_logs"

    id = Column(String, primary_key=True, default=gen_uuid)
    kind = Column(String, default="drive_alert", index=True)
    company_id = Column(String, ForeignKey("companies.id"), index=True, nullable=False)
    student_id = Column(String, ForeignKey("students.id"), index=True, nullable=False)
    email = Column(String, nullable=False)
    status = Column(String, default="pending", index=True)  # pending | sent | failed
    error = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
