import enum
from datetime import datetime
from sqlalchemy import Column, String, Float, Integer, Boolean, DateTime, Enum, JSON, ForeignKey
from app.core.database import Base
from app.models.user import gen_uuid


class Gender(str, enum.Enum):
    MALE = "male"
    FEMALE = "female"
    OTHER = "other"


class PlacementStatus(str, enum.Enum):
    NOT_PLACED = "not_placed"
    IN_PROCESS = "in_process"
    PLACED = "placed"


class Student(Base):
    __tablename__ = "students"

    id = Column(String, primary_key=True, default=gen_uuid)
    user_id = Column(String, ForeignKey("users.id"), nullable=True, unique=True)

    roll_number = Column(String, unique=True, index=True, nullable=False)
    register_number = Column(String, index=True, nullable=True)  # university register no.
    name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    phone = Column(String, nullable=True)

    department = Column(String, nullable=False, index=True)
    section = Column(String, nullable=True)
    batch = Column(String, nullable=False, index=True)  # e.g. "2022-2026"
    gender = Column(Enum(Gender), nullable=True)

    cgpa = Column(Float, default=0.0)
    tenth_percentage = Column(Float, default=0.0)
    twelfth_percentage = Column(Float, default=0.0)
    standing_arrears = Column(Integer, default=0)
    history_arrears = Column(Integer, default=0)

    resume_url = Column(String, nullable=True)
    photo_url = Column(String, nullable=True)
    skills = Column(JSON, default=list)             # ["Python", "React", ...]
    certificates = Column(JSON, default=list)        # [{"name":..,"issuer":..,"url":..}]
    semester_history = Column(JSON, default=list)     # [{"semester":1,"gpa":8.2}, ...]
    placement_history = Column(JSON, default=list)    # [{"company":..,"role":..,"package":..,"date":..}]

    placement_status = Column(Enum(PlacementStatus), default=PlacementStatus.NOT_PLACED)
    is_blocked = Column(Boolean, default=False)
    block_reason = Column(String, nullable=True)
    block_history = Column(JSON, default=list)     # [{action, reason, by, at}]
    coordinator_id = Column(String, nullable=True) # assigned coordinator (dept scoping)
    is_deleted = Column(Boolean, default=False)    # soft delete (alumni/archived)
    portal_access = Column(Boolean, default=True)  # admin can disable login without deleting data

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
