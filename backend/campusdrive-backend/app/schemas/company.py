from datetime import datetime
from pydantic import BaseModel
from app.models.company import DriveStatus


class CompanyBase(BaseModel):
    name: str
    role: str
    package: float
    location: str | None = None
    description: str | None = None
    job_description: str | None = None
    registration_link: str | None = None
    confirmation_form_url: str | None = None
    confirmation_fields: list[dict] | None = []
    roles: list[str] | None = None
    pipeline_stages: list[dict] | None = None  # [{key,label}] custom stages
    deadline: datetime | None = None
    drive_date: datetime | None = None
    status: DriveStatus = DriveStatus.UPCOMING
    logo_url: str | None = None


class CompanyCreate(CompanyBase):
    pass


class CompanyUpdate(BaseModel):
    name: str | None = None
    role: str | None = None
    package: float | None = None
    location: str | None = None
    description: str | None = None
    job_description: str | None = None
    registration_link: str | None = None
    confirmation_form_url: str | None = None
    confirmation_fields: list[dict] | None = []
    roles: list[str] | None = None
    pipeline_stages: list[dict] | None = None
    deadline: datetime | None = None
    drive_date: datetime | None = None
    status: DriveStatus | None = None
    logo_url: str | None = None


class CompanyOut(CompanyBase):
    id: str
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
