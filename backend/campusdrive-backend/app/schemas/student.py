from datetime import datetime
from pydantic import BaseModel, EmailStr, Field
from app.models.student import Gender, PlacementStatus


class StudentBase(BaseModel):
    roll_number: str
    register_number: str | None = None
    is_blocked: bool = False
    block_reason: str | None = None
    name: str
    email: EmailStr
    phone: str | None = None
    department: str
    section: str | None = None
    batch: str
    gender: Gender | None = None
    cgpa: float = Field(0.0, ge=0, le=10)
    tenth_percentage: float = Field(0.0, ge=0, le=100)
    twelfth_percentage: float = Field(0.0, ge=0, le=100)
    standing_arrears: int = 0
    history_arrears: int = 0


class StudentCreate(StudentBase):
    pass


class StudentUpdate(BaseModel):
    name: str | None = None
    phone: str | None = None
    department: str | None = None
    section: str | None = None
    batch: str | None = None
    gender: Gender | None = None
    cgpa: float | None = None
    tenth_percentage: float | None = None
    twelfth_percentage: float | None = None
    standing_arrears: int | None = None
    history_arrears: int | None = None
    skills: list[str] | None = None
    certificates: list[dict] | None = None
    semester_history: list[dict] | None = None
    placement_history: list[dict] | None = None
    placement_status: PlacementStatus | None = None
    resume_url: str | None = None
    photo_url: str | None = None


class StudentOut(StudentBase):
    id: str
    user_id: str | None = None
    resume_url: str | None = None
    photo_url: str | None = None
    skills: list[str] = []
    certificates: list[dict] = []
    semester_history: list[dict] = []
    placement_history: list[dict] = []
    placement_status: PlacementStatus
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class PaginatedStudents(BaseModel):
    items: list[StudentOut]
    total: int
    page: int
    page_size: int
    total_pages: int


class BulkDeleteRequest(BaseModel):
    ids: list[str]
