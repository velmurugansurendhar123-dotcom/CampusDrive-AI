import enum
from datetime import datetime
from sqlalchemy import Column, String, DateTime, Enum, ForeignKey, Text
from app.core.database import Base
from app.models.user import gen_uuid


class EventType(str, enum.Enum):
    DEADLINE = "deadline"
    DRIVE = "drive"
    TALK = "talk"          # pre-placement talk
    TEST = "test"          # aptitude/assessment
    RESULTS = "results"
    OTHER = "other"


class CalendarEvent(Base):
    """Custom placement-calendar events created by staff.
    (Drive deadlines/dates are merged in automatically from companies.)"""
    __tablename__ = "calendar_events"

    id = Column(String, primary_key=True, default=gen_uuid)
    title = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    event_type = Column(Enum(EventType), default=EventType.OTHER)
    start_at = Column(DateTime, nullable=False, index=True)
    company_id = Column(String, ForeignKey("companies.id"), nullable=True)
    created_by = Column(String, default="")
    created_at = Column(DateTime, default=datetime.utcnow)
