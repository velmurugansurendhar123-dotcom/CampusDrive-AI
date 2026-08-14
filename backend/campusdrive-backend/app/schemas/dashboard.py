from pydantic import BaseModel


class DashboardStats(BaseModel):
    total_students: int
    total_companies: int
    active_drives: int
    upcoming_drives: int
    eligible_students: int
    registered_students: int
    placed_students: int
    highest_package: float
    average_package: float


class ChartPoint(BaseModel):
    label: str
    value: float


class DashboardCharts(BaseModel):
    placement_trend: list[ChartPoint]
    department_wise_placement: list[ChartPoint]
    company_wise_hiring: list[ChartPoint]
    cgpa_distribution: list[ChartPoint]
    registration_status: list[ChartPoint]
