from datetime import datetime
from pydantic import BaseModel
from app.models.notification import NotificationType


class NotificationCreate(BaseModel):
    user_id: str | None = None
    title: str
    message: str
    type: NotificationType = NotificationType.GENERAL


class NotificationOut(BaseModel):
    id: str
    user_id: str | None
    title: str
    message: str
    type: NotificationType
    is_read: bool
    created_at: datetime

    class Config:
        from_attributes = True
