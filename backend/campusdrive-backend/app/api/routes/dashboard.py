from datetime import datetime
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.core.database import get_db
from app.models.student import Student, PlacementStatus
from app.models.company import Company, DriveStatus
from app.models.registration import Registration
from app.models.eligibility import EligibilityResult
from app.models.user import User
from app.schemas.dashboard import DashboardStats, DashboardCharts, ChartPoint
from app.api.deps import get_current_user

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/stats", response_model=DashboardStats)
def get_stats(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    total_students = db.query(Student).count()
    total_companies = db.query(Company).count()
    active_drives = db.query(Company).filter(Company.status == DriveStatus.ACTIVE).count()
    upcoming_drives = db.query(Company).filter(Company.status == DriveStatus.UPCOMING).count()

    # Distinct students that appear in any cached eligibility result
    eligible_ids: set[str] = set()
    for result in db.query(EligibilityResult).all():
        eligible_ids.update(result.eligible_student_ids or [])

    registered_students = db.query(Registration.student_id).distinct().count()
    placed_students = db.query(Student).filter(Student.placement_status == PlacementStatus.PLACED).count()

    # Packages of companies where at least one student reached offer/joined
    placed_regs = db.query(Registration).filter(
        Registration.status.in_(["offer", "joined"])
    ).all()
    placed_company_ids = {r.company_id for r in placed_regs}
    packages = [
        c.package for c in db.query(Company).filter(Company.id.in_(placed_company_ids)).all()
    ] if placed_company_ids else []

    return DashboardStats(
        total_students=total_students,
        total_companies=total_companies,
        active_drives=active_drives,
        upcoming_drives=upcoming_drives,
        eligible_students=len(eligible_ids),
        registered_students=registered_students,
        placed_students=placed_students,
        highest_package=max(packages) if packages else 0.0,
        average_package=round(sum(packages) / len(packages), 2) if packages else 0.0,
    )


@router.get("/charts", response_model=DashboardCharts)
def get_charts(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    # Placement trend by month (based on offer/joined timeline updates this year)
    month_names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    trend_counts = {m: 0 for m in month_names}
    placed_regs = db.query(Registration).filter(
        Registration.status.in_(["offer", "joined"])
    ).all()
    for reg in placed_regs:
        for entry in (reg.timeline or []):
            if entry.get("stage") in ("offer", "joined"):
                try:
                    dt = datetime.fromisoformat(entry["timestamp"])
                    trend_counts[month_names[dt.month - 1]] += 1
                    break
                except (ValueError, KeyError):
                    pass
    placement_trend = [ChartPoint(label=m, value=trend_counts[m]) for m in month_names]

    # Department-wise placed students
    dept_rows = (
        db.query(Student.department, func.count(Student.id))
        .filter(Student.placement_status == PlacementStatus.PLACED)
        .group_by(Student.department)
        .all()
    )
    department_wise = [ChartPoint(label=d or "Unknown", value=c) for d, c in dept_rows]

    # Company-wise hiring (offers + joined per company)
    company_counts: dict[str, int] = {}
    for reg in placed_regs:
        company_counts[reg.company_id] = company_counts.get(reg.company_id, 0) + 1
    companies = {c.id: c.name for c in db.query(Company).all()}
    company_wise = [
        ChartPoint(label=companies.get(cid, "Unknown"), value=count)
        for cid, count in sorted(company_counts.items(), key=lambda x: -x[1])[:10]
    ]

    # CGPA distribution buckets
    buckets = [("<6", 0, 6), ("6-7", 6, 7), ("7-8", 7, 8), ("8-9", 8, 9), ("9-10", 9, 10.01)]
    cgpa_distribution = []
    for label, lo, hi in buckets:
        count = db.query(Student).filter(Student.cgpa >= lo, Student.cgpa < hi).count()
        cgpa_distribution.append(ChartPoint(label=label, value=count))

    # Registration status breakdown
    status_rows = (
        db.query(Registration.status, func.count(Registration.id))
        .group_by(Registration.status)
        .all()
    )
    registration_status = [
        ChartPoint(label=str(s).replace("_", " ").title(), value=c) for s, c in status_rows
    ]

    return DashboardCharts(
        placement_trend=placement_trend,
        department_wise_placement=department_wise,
        company_wise_hiring=company_wise,
        cgpa_distribution=cgpa_distribution,
        registration_status=registration_status,
    )
