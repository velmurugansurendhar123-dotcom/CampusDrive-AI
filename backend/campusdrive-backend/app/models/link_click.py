from datetime import datetime
from sqlalchemy import Column, String, DateTime, ForeignKey
from app.core.database import Base
from app.models.user import gen_uuid


class LinkClick(Base):
    """A student clicking a tracked link from a drive-alert email."""
    __tablename__ = "link_clicks"

    id = Column(String, primary_key=True, default=gen_uuid)
    student_id = Column(String, ForeignKey("students.id"), index=True, nullable=False)
    company_id = Column(String, ForeignKey("companies.id"), index=True, nullable=False)
    destination = Column(String, default="company")  # company | portal
    clicked_at = Column(DateTime, default=datetime.utcnow)
