from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.core.database import get_db
from app.models.student import Student, PlacementStatus
from app.models.company import Company
from app.models.registration import Registration
from app.models.user import User
from app.schemas.dashboard import ChartPoint
from app.api.deps import get_current_user
from datetime import datetime

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get("/company-wise-placement", response_model=list[ChartPoint])
def company_wise_placement(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    placed = db.query(Registration).filter(
        Registration.status.in_(["offer", "joined"])
    ).all()
    counts: dict[str, int] = {}
    for r in placed:
        counts[r.company_id] = counts.get(r.company_id, 0) + 1
    names = {c.id: c.name for c in db.query(Company).all()}
    return [ChartPoint(label=names.get(cid, "Unknown"), value=v) for cid, v in sorted(counts.items(), key=lambda x: -x[1])]


@router.get("/department-wise-placement", response_model=list[ChartPoint])
def department_wise_placement(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    rows = (
        db.query(Student.department, func.count(Student.id))
        .filter(Student.placement_status == PlacementStatus.PLACED)
        .group_by(Student.department)
        .all()
    )
    return [ChartPoint(label=d or "Unknown", value=c) for d, c in rows]


@router.get("/package-stats")
def package_stats(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    placed = db.query(Registration).filter(
        Registration.status.in_(["offer", "joined"])
    ).all()
    ids = {r.company_id for r in placed}
    packages = [c.package for c in db.query(Company).filter(Company.id.in_(ids)).all()] if ids else []
    return {
        "highest_package": max(packages) if packages else 0,
        "average_package": round(sum(packages) / len(packages), 2) if packages else 0,
        "lowest_package": min(packages) if packages else 0,
        "total_offers": len(placed),
    }


@router.get("/monthly-drive-stats", response_model=list[ChartPoint])
def monthly_drive_stats(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    month_names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    counts = {m: 0 for m in month_names}
    for company in db.query(Company).all():
        if company.drive_date:
            counts[month_names[company.drive_date.month - 1]] += 1
    return [ChartPoint(label=m, value=counts[m]) for m in month_names]


@router.get("/cgpa-vs-placement")
def cgpa_vs_placement(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Extra insight: placement rate per CGPA bucket."""
    buckets = [("<6", 0, 6), ("6-7", 6, 7), ("7-8", 7, 8), ("8-9", 8, 9), ("9-10", 9, 10.01)]
    out = []
    for label, lo, hi in buckets:
        total = db.query(Student).filter(Student.cgpa >= lo, Student.cgpa < hi).count()
        placed = db.query(Student).filter(
            Student.cgpa >= lo, Student.cgpa < hi,
            Student.placement_status == PlacementStatus.PLACED,
        ).count()
        out.append({
            "bucket": label,
            "total": total,
            "placed": placed,
            "placement_rate": round((placed / total) * 100, 1) if total else 0,
        })
    return out


@router.get("/overview")
def analytics_overview(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Consolidated real-data analytics for the dashboard - every metric the reports PDF asks for."""
    from app.models.company import Company
    from app.models.registration import Registration

    students = db.query(Student).filter((Student.is_deleted == False) | (Student.is_deleted.is_(None))).all()
    companies = db.query(Company).all()
    regs = db.query(Registration).all()

    def pstatus(s):
        return s.placement_status.value if hasattr(s.placement_status, "value") else s.placement_status

    total = len(students)
    placed = len([s for s in students if pstatus(s) == "placed"])

    # department placement %
    dept = {}
    for s in students:
        d = dept.setdefault(s.department, {"total": 0, "placed": 0})
        d["total"] += 1
        if pstatus(s) == "placed":
            d["placed"] += 1
    dept_perf = [
        {"label": k, "total": v["total"], "placed": v["placed"],
         "rate": round(v["placed"] / v["total"] * 100, 1) if v["total"] else 0}
        for k, v in sorted(dept.items())
    ]

    # company-wise hiring + success rate
    regs_by_company = {}
    for r in regs:
        regs_by_company.setdefault(r.company_id, []).append(r)
    company_perf = []
    for c in companies:
        cregs = regs_by_company.get(c.id, [])
        registered = len(cregs)
        selected = len([r for r in cregs if r.status in ("selected", "offer", "joined")])
        company_perf.append({
            "label": c.name, "registered": registered, "selected": selected,
            "success_rate": round(selected / registered * 100, 1) if registered else 0,
            "package": c.package,
        })
    company_perf.sort(key=lambda x: x["selected"], reverse=True)

    # package stats (from placed students' offers -> company packages)
    placed_packages = []
    for c in companies:
        cregs = regs_by_company.get(c.id, [])
        for r in cregs:
            if r.status in ("offer", "joined"):
                placed_packages.append(c.package)
    avg_pkg = round(sum(placed_packages) / len(placed_packages), 2) if placed_packages else 0
    high_pkg = max(placed_packages) if placed_packages else 0

    # round-wise conversion (aggregate across all drives, by stage name)
    stage_counts = {}
    for r in regs:
        stage_counts[r.status] = stage_counts.get(r.status, 0) + 1

    # monthly placement trend (offers/joins by month)
    monthly = {}
    for r in regs:
        if r.status in ("offer", "joined") and r.applied_at:
            key = r.applied_at.strftime("%Y-%m")
            monthly[key] = monthly.get(key, 0) + 1
    monthly_trend = [{"label": k, "value": v} for k, v in sorted(monthly.items())]

    participated = len(set(r.student_id for r in regs))
    selected_total = len([r for r in regs if r.status in ("selected", "offer", "joined")])
    rejected_total = len([r for r in regs if r.status == "rejected"])

    return {
        "summary": {
            "total_students": total, "placed": placed,
            "placement_rate": round(placed / total * 100, 1) if total else 0,
            "total_drives": len(companies),
            "students_participated": participated,
            "students_selected": selected_total,
            "students_rejected": rejected_total,
            "average_package": avg_pkg, "highest_package": high_pkg,
        },
        "department_performance": dept_perf,
        "company_performance": company_perf,
        "round_conversion": [{"label": k, "value": v} for k, v in stage_counts.items()],
        "monthly_trend": monthly_trend,
    }
