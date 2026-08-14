import enum
from datetime import datetime
from sqlalchemy import Column, String, DateTime, Enum, ForeignKey, JSON, Boolean
from app.core.database import Base
from app.models.user import gen_uuid


class RegistrationStatus(str, enum.Enum):
    ELIGIBLE = "eligible"
    REGISTERED = "registered"
    NOT_REGISTERED = "not_registered"
    ASSESSMENT = "assessment"
    TECHNICAL = "technical"
    HR = "hr"
    OFFER = "offer"
    JOINED = "joined"
    REJECTED = "rejected"


class Registration(Base):
    __tablename__ = "registrations"

    id = Column(String, primary_key=True, default=gen_uuid)
    student_id = Column(String, ForeignKey("students.id"), nullable=False)
    company_id = Column(String, ForeignKey("companies.id"), nullable=False)

    # Dynamic pipeline: fixed system states are 'eligible', 'registered',
    # 'selected', 'offer', 'joined', 'rejected'. Everything between
    # 'registered' and 'selected' is defined per-drive in Company.pipeline_stages.
    status = Column(String, default="eligible", index=True)
    source = Column(String, default="portal")   # portal | self_confirmed | company_list
    verified = Column(Boolean, default=False)   # confirmed against the company's own list
    company_reg_number = Column(String, nullable=True)   # student's registration no. on company site
    proof_url = Column(String, nullable=True)            # uploaded screenshot/PDF proof
    form_responses = Column(JSON, default=dict)         # answers to the drive's custom confirmation fields
    # timeline: [{"stage": "registered", "timestamp": "...", "note": "..."}]
    timeline = Column(JSON, default=list)

    applied_at = Column(DateTime, nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    created_at = Column(DateTime, default=datetime.utcnow)
