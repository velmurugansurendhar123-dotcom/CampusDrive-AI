from sqlalchemy import Column, String, Boolean, JSON, DateTime
from datetime import datetime

from app.core.database import Base
from app.models.user import gen_uuid


class Department(Base):
    """Master configuration for departments + their sections.

    Nothing is hardcoded: the defaults (CSE, AI&ML, ...) are seeded once, then
    fully manageable from the Admin Panel. Works for any college structure.
    """
    __tablename__ = "departments"

    id = Column(String, primary_key=True, default=gen_uuid)
    name = Column(String, unique=True, nullable=False)   # e.g. "AI&ML"
    code = Column(String, nullable=True)                 # e.g. "AM"
    sections = Column(JSON, default=list)                # ["A", "B", "C"] - any custom names
    enabled = Column(Boolean, default=True)              # disable without deleting
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
