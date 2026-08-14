import enum
from datetime import datetime
from sqlalchemy import JSON, Column, String, Float, DateTime, Enum, Text
from app.core.database import Base
from app.models.user import gen_uuid


class DriveStatus(str, enum.Enum):
    UPCOMING = "upcoming"
    ACTIVE = "active"
    CLOSED = "closed"


class Company(Base):
    __tablename__ = "companies"

    id = Column(String, primary_key=True, default=gen_uuid)
    name = Column(String, nullable=False, index=True)
    logo_url = Column(String, nullable=True)
    role = Column(String, nullable=False)
    package = Column(Float, nullable=False)  # LPA
    location = Column(String, nullable=True)
    description = Column(Text, nullable=True)
    job_description = Column(Text, nullable=True)
    registration_link = Column(String, nullable=True)
    confirmation_form_url = Column(String, nullable=True)   # (legacy) external form URL
    confirmation_fields = Column(JSON, default=list)        # in-portal custom form fields
    # each field: {"key","label","type":"text|number|select|checkbox","required":bool,"options":[...]}
    roles = Column(JSON, default=list)                      # multiple job roles ["SWE", "Data Analyst"]
    # Ordered CUSTOM stages between Registered and Selected, e.g.
    # [{"key": "oa", "label": "Online Assessment"}, {"key": "tech_1", "label": "Technical Round 1"}]
    pipeline_stages = Column(JSON, default=list)

    deadline = Column(DateTime, nullable=True)
    drive_date = Column(DateTime, nullable=True)
    status = Column(Enum(DriveStatus), default=DriveStatus.UPCOMING)

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
