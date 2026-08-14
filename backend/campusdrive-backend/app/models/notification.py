import enum
from datetime import datetime
from sqlalchemy import Column, String, DateTime, Enum, Boolean, ForeignKey
from app.core.database import Base
from app.models.user import gen_uuid


class NotificationType(str, enum.Enum):
    COMPANY_ALERT = "company_alert"
    DEADLINE_ALERT = "deadline_alert"
    REMINDER = "reminder"
    GENERAL = "general"


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(String, primary_key=True, default=gen_uuid)
    user_id = Column(String, ForeignKey("users.id"), nullable=True)  # null = broadcast to all
    title = Column(String, nullable=False)
    message = Column(String, nullable=False)
    type = Column(Enum(NotificationType), default=NotificationType.GENERAL)
    is_read = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
