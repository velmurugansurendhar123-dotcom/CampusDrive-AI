from datetime import datetime
from pydantic import BaseModel


class RegistrationCreate(BaseModel):
    student_id: str
    company_id: str


class RegistrationStatusUpdate(BaseModel):
    status: str
    note: str | None = None


class TimelineEntry(BaseModel):
    stage: str
    timestamp: datetime
    note: str | None = None


class RegistrationOut(BaseModel):
    id: str
    student_id: str
    company_id: str
    status: str
    source: str = "portal"
    verified: bool = False
    company_reg_number: str | None = None
    proof_url: str | None = None
    form_responses: dict | None = None
    timeline: list[dict] = []
    applied_at: datetime | None = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
