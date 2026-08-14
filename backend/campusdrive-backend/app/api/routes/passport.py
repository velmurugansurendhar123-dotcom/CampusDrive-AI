"""
Placement Passport - the complete, permanent placement journey of a student
on one endpoint, plus global search and downloadable reports.
"""
import io
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.student import Student
from app.models.company import Company, DriveStatus
from app.models.registration import Registration
from app.models.eligibility import EligibilityRule
from app.models.email_log import EmailLog
from app.models.link_click import LinkClick
from app.models.resume_score import ResumeScore
from app.models.user import User
from app.api.deps import get_current_user, require_staff
from app.services.eligibility_engine import evaluate_students
from app.services.pipeline import stage_label

router = APIRouter(prefix="/passport", tags=["Placement Passport"])


# ---------------------------------------------------------------- search
@router.get("/search")
def global_search(q: str = Query(..., min_length=1), db: Session = Depends(get_db),
                  current_user: User = Depends(require_staff)):
    """Global search: roll number, register number, student name/email, or company name."""
    like = f"%{q.strip()}%"
    students = (
        db.query(Student)
        .filter(
            (Student.roll_number.ilike(like))
            | (Student.register_number.ilike(like))
            | (Student.name.ilike(like))
            | (Student.email.ilike(like))
        )
        .limit(8)
        .all()
    )
    companies = db.query(Company).filter(Company.name.ilike(like)).limit(5).all()
    return {
        "students": [
            {
                "id": s.id, "name": s.name, "roll_number": s.roll_number,
                "register_number": s.register_number, "department": s.department,
                "batch": s.batch, "placement_status": s.placement_status.value,
            } for s in students
        ],
        "companies": [
            {"id": c.id, "name": c.name, "role": c.role, "status": c.status}
            for c in companies
        ],
    }


# ---------------------------------------------------------------- passport core
def _rejection_round(timeline: list) -> str | None:
    """The round the student was rejected IN = the stage right before 'rejected'."""
    if not timeline:
        return None
    stages = [t.get("stage") for t in timeline]
    if "rejected" not in stages:
        return None
    idx = stages.index("rejected")
    return stages[idx - 1] if idx > 0 else "registered"


def _build_passport(db: Session, student: Student) -> dict:
    now = datetime.utcnow()

    regs = db.query(Registration).filter(Registration.student_id == student.id).all()
    companies = {c.id: c for c in db.query(Company).all()}
    rules_by_company: dict[str, EligibilityRule] = {}
    for r in db.query(EligibilityRule).order_by(EligibilityRule.created_at).all():
        if r.company_id:
            rules_by_company[r.company_id] = r  # latest wins

    # --- eligibility across ALL drives (live evaluation, incl. never-applied) ---
    eligibility = []
    for cid, rule in rules_by_company.items():
        comp = companies.get(cid)
        if not comp:
            continue
        eligible, _ = evaluate_students([student], rule.conditions or [])
        eligibility.append({
            "company_id": cid, "company": comp.name, "role": comp.role,
            "package": comp.package, "status": comp.status,
            "deadline": comp.deadline.isoformat() + "Z" if comp.deadline else None,
            "eligible": len(eligible) == 1,
        })

    reg_company_ids = {r.company_id for r in regs}
    upcoming = [
        e for e in eligibility
        if e["eligible"] and e["company_id"] not in reg_company_ids
        and e["status"] in ("active", "upcoming")
        and (e["deadline"] is None or e["deadline"] > now.isoformat())
    ]

    # --- registrations with round-wise detail ---
    applications = []
    for r in sorted(regs, key=lambda x: x.applied_at or now):
        comp = companies.get(r.company_id)
        applications.append({
            "registration_id": r.id,
            "company_id": r.company_id,
            "status_label": stage_label(comp, r.status) if comp else str(r.status).title(),
            "company": comp.name if comp else "?",
            "role": comp.role if comp else "?",
            "package": comp.package if comp else 0,
            "status": r.status,
            "source": r.source,
            "verified": bool(r.verified),
            "applied_at": (r.applied_at.isoformat() + "Z") if r.applied_at else None,
            "rejected_in_round": _rejection_round(r.timeline or []),
            "timeline": [
                {
                    "stage": t.get("stage"),
                    "stage_label": stage_label(comp, t.get("stage")) if comp else str(t.get("stage")).title(),
                    "by": t.get("by"),
                    "timestamp": (t.get("timestamp") + "Z") if t.get("timestamp") and not str(t.get("timestamp")).endswith("Z") else t.get("timestamp"),
                    "note": t.get("note", ""),
                } for t in (r.timeline or [])
            ],
        })

    # --- emails + clicks ---
    emails = [
        {
            "company": companies.get(l.company_id).name if companies.get(l.company_id) else "?",
            "kind": l.kind, "email": l.email, "status": l.status, "error": l.error,
            "at": l.created_at.isoformat() + "Z",
        }
        for l in db.query(EmailLog).filter(EmailLog.student_id == student.id)
        .order_by(EmailLog.created_at.desc()).all()
    ]
    clicks = [
        {
            "company": companies.get(c.company_id).name if companies.get(c.company_id) else "?",
            "destination": c.destination, "at": c.clicked_at.isoformat() + "Z",
        }
        for c in db.query(LinkClick).filter(LinkClick.student_id == student.id)
        .order_by(LinkClick.clicked_at.desc()).all()
    ]

    score = db.query(ResumeScore).filter(ResumeScore.student_id == student.id).first()

    attended = [a for a in applications if a["status"] != "registered"]
    rejected = [a for a in applications if a["status"] == "rejected"]
    offers_apps = [a for a in applications if a["status"] in ("offer", "joined")]

    return {
        "student": {
            "id": student.id, "name": student.name,
            "roll_number": student.roll_number, "register_number": student.register_number,
            "email": student.email, "phone": student.phone,
            "department": student.department, "section": student.section, "batch": student.batch,
            "cgpa": student.cgpa, "tenth_percentage": student.tenth_percentage,
            "twelfth_percentage": student.twelfth_percentage,
            "standing_arrears": student.standing_arrears, "history_arrears": student.history_arrears,
            "skills": student.skills or [], "certificates": student.certificates or [],
            "placement_status": student.placement_status.value,
            "offers": [
                (o if isinstance(o, str)
                 else f"{o.get('company', '?')} ({o.get('package', '?')} LPA)" if isinstance(o, dict)
                 else str(o))
                for o in (student.placement_history or [])
            ],
            "resume_url": student.resume_url,
        },
        "resume_score": {
            "score": score.score, "missing_sections": score.missing_sections,
            "analyzed_at": score.analyzed_at.isoformat() + "Z",
        } if score else None,
        "stats": {
            "eligible_drives_total": len([e for e in eligibility if e["eligible"]]),
            "drives_applied": len(applications),
            "drives_attended": len(attended),
            "rejections": len(rejected),
            "offers": len(offers_apps),
            "emails_received": len(emails),
            "link_clicks": len(clicks),
        },
        "upcoming_drives": upcoming,
        "eligibility": eligibility,
        "applications": applications,
        "emails": emails,
        "clicks": clicks,
    }


@router.get("/{student_id}")
def get_passport(student_id: str, db: Session = Depends(get_db),
                 current_user: User = Depends(require_staff)):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    return _build_passport(db, student)


# ---------------------------------------------------------------- downloads
STAGE_NICE = {
    "registered": "Registered", "assessment": "Aptitude/Assessment",
    "technical": "Technical", "hr": "HR", "offer": "Offer",
    "joined": "Joined", "rejected": "Rejected", "eligible": "Eligible",
}


@router.get("/{student_id}/download")
def download_passport(student_id: str, fmt: str = Query("pdf", pattern="^(pdf|excel)$"),
                      db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    p = _build_passport(db, student)
    fname = f"passport_{student.roll_number}"

    if fmt == "excel":
        from openpyxl import Workbook
        from openpyxl.styles import Font
        wb = Workbook()

        ws = wb.active
        ws.title = "Profile"
        bold = Font(bold=True)
        rows = [
            ("Name", p["student"]["name"]), ("Roll Number", p["student"]["roll_number"]),
            ("Register Number", p["student"]["register_number"] or "-"),
            ("Department", f"{p['student']['department']} - {p['student']['section']}"),
            ("Batch", p["student"]["batch"]), ("Email", p["student"]["email"]),
            ("CGPA", p["student"]["cgpa"]), ("10th %", p["student"]["tenth_percentage"]),
            ("12th %", p["student"]["twelfth_percentage"]),
            ("Standing Arrears", p["student"]["standing_arrears"]),
            ("Placement Status", p["student"]["placement_status"]),
            ("Offers", ", ".join(p["student"]["offers"]) or "-"),
            ("Resume Score", p["resume_score"]["score"] if p["resume_score"] else "-"),
            ("", ""),
            ("Eligible Drives", p["stats"]["eligible_drives_total"]),
            ("Drives Applied", p["stats"]["drives_applied"]),
            ("Drives Attended", p["stats"]["drives_attended"]),
            ("Rejections", p["stats"]["rejections"]),
        ]
        for k, v in rows:
            ws.append([k, v])
            ws.cell(row=ws.max_row, column=1).font = bold
        ws.column_dimensions["A"].width = 22
        ws.column_dimensions["B"].width = 40

        ws2 = wb.create_sheet("Applications")
        headers = ["Company", "Role", "Package (LPA)", "Current Status", "Source",
                   "Verified", "Applied At", "Rejected In Round"]
        ws2.append(headers)
        for c in ws2[1]:
            c.font = bold
        for a in p["applications"]:
            ws2.append([
                a["company"], a["role"], a["package"], STAGE_NICE.get(a["status"], a["status"]),
                a["source"], "Yes" if a["verified"] else "No",
                (a["applied_at"] or "")[:10], STAGE_NICE.get(a["rejected_in_round"] or "", "-"),
            ])
        for col, w in zip("ABCDEFGH", (22, 24, 14, 18, 16, 10, 12, 18)):
            ws2.column_dimensions[col].width = w

        ws3 = wb.create_sheet("Round Timeline")
        ws3.append(["Company", "Round/Stage", "Date", "Remarks"])
        for c in ws3[1]:
            c.font = bold
        for a in p["applications"]:
            for t in a["timeline"]:
                ws3.append([a["company"], STAGE_NICE.get(t["stage"], t["stage"]),
                            (t["timestamp"] or "")[:16].replace("T", " "), t["note"]])
        for col, w in zip("ABCD", (22, 20, 18, 50)):
            ws3.column_dimensions[col].width = w

        ws4 = wb.create_sheet("Emails")
        ws4.append(["Company", "Type", "Status", "Sent At", "Error"])
        for c in ws4[1]:
            c.font = bold
        for e in p["emails"]:
            ws4.append([e["company"], e["kind"], e["status"], e["at"][:16].replace("T", " "), e["error"] or ""])
        for col, w in zip("ABCDE", (22, 16, 10, 18, 40)):
            ws4.column_dimensions[col].width = w

        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)
        return StreamingResponse(
            buf, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f'attachment; filename="{fname}.xlsx"'},
        )

    # ---- PDF ----
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.units import mm
    from reportlab.lib import colors
    from reportlab.platypus import (SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle)
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, topMargin=16 * mm, bottomMargin=14 * mm)
    styles = getSampleStyleSheet()
    h1 = ParagraphStyle("h1", parent=styles["Title"], fontSize=16, spaceAfter=2)
    sub = ParagraphStyle("sub", parent=styles["Normal"], fontSize=9, textColor=colors.HexColor("#64748b"))
    h2 = ParagraphStyle("h2", parent=styles["Heading2"], fontSize=11, spaceBefore=10, spaceAfter=4,
                        textColor=colors.HexColor("#4338ca"))
    small = ParagraphStyle("small", parent=styles["Normal"], fontSize=8)

    story = [
        Paragraph("Placement Passport", h1),
        Paragraph(f"Generated {datetime.utcnow():%d %b %Y} · CampusDrive AI", sub),
        Spacer(1, 6),
    ]

    s = p["student"]
    profile = [
        ["Name", s["name"], "Roll / Register No", f"{s['roll_number']} / {s['register_number'] or '-'}"],
        ["Department", f"{s['department']} - {s['section']} ({s['batch']})", "Email", s["email"]],
        ["CGPA", str(s["cgpa"]), "10th / 12th %", f"{s['tenth_percentage']} / {s['twelfth_percentage']}"],
        ["Standing Arrears", str(s["standing_arrears"]), "Placement Status", s["placement_status"]],
        ["Offers", ", ".join(s["offers"]) or "-", "Resume Score",
         str(p["resume_score"]["score"]) + "/100" if p["resume_score"] else "-"],
    ]
    t = Table(profile, colWidths=[30 * mm, 60 * mm, 34 * mm, 56 * mm])
    t.setStyle(TableStyle([
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("TEXTCOLOR", (0, 0), (0, -1), colors.HexColor("#64748b")),
        ("TEXTCOLOR", (2, 0), (2, -1), colors.HexColor("#64748b")),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("LINEBELOW", (0, 0), (-1, -2), 0.25, colors.HexColor("#e2e8f0")),
    ]))
    story += [t]

    st = p["stats"]
    story += [Paragraph("Journey Summary", h2)]
    stats_tbl = Table([[
        f"Eligible: {st['eligible_drives_total']}", f"Applied: {st['drives_applied']}",
        f"Attended: {st['drives_attended']}", f"Rejections: {st['rejections']}",
        f"Offers: {st['offers']}", f"Emails: {st['emails_received']}",
    ]], colWidths=[30 * mm] * 6)
    stats_tbl.setStyle(TableStyle([
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#eef2ff")),
        ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#c7d2fe")),
        ("TOPPADDING", (0, 0), (-1, -1), 6), ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    story += [stats_tbl]

    story += [Paragraph("Applications & Round-wise Status", h2)]
    if p["applications"]:
        data = [["Company", "Role", "LPA", "Status", "Source", "Rejected In"]]
        for a in p["applications"]:
            data.append([
                a["company"], a["role"][:24], str(a["package"]),
                STAGE_NICE.get(a["status"], a["status"]),
                ("✓ verified" if a["verified"] else a["source"]),
                STAGE_NICE.get(a["rejected_in_round"] or "", "-"),
            ])
        t = Table(data, colWidths=[32 * mm, 44 * mm, 12 * mm, 26 * mm, 26 * mm, 26 * mm], repeatRows=1)
        t.setStyle(TableStyle([
            ("FONTSIZE", (0, 0), (-1, -1), 7.5),
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#4338ca")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
            ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#e2e8f0")),
            ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ]))
        story += [t]
    else:
        story += [Paragraph("No applications yet.", small)]

    story += [Paragraph("Detailed Round Timeline", h2)]
    tl_rows = [["Company", "Round", "Date", "Remarks"]]
    for a in p["applications"]:
        for tstep in a["timeline"]:
            tl_rows.append([
                a["company"], STAGE_NICE.get(tstep["stage"], tstep["stage"]),
                (tstep["timestamp"] or "")[:16].replace("T", " "),
                (tstep["note"] or "")[:60],
            ])
    if len(tl_rows) > 1:
        t = Table(tl_rows, colWidths=[32 * mm, 28 * mm, 28 * mm, 78 * mm], repeatRows=1)
        t.setStyle(TableStyle([
            ("FONTSIZE", (0, 0), (-1, -1), 7),
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0e7490")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
            ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#e2e8f0")),
            ("TOPPADDING", (0, 0), (-1, -1), 2.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 2.5),
        ]))
        story += [t]
    else:
        story += [Paragraph("No timeline events yet.", small)]

    if p["upcoming_drives"]:
        story += [Paragraph("Upcoming Eligible Drives (not yet applied)", h2)]
        for u in p["upcoming_drives"]:
            story += [Paragraph(
                f"• {u['company']} — {u['role']} ({u['package']} LPA), deadline "
                f"{(u['deadline'] or 'TBA')[:10]}", small)]

    doc.build(story)
    buf.seek(0)
    return StreamingResponse(
        buf, media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{fname}.pdf"'},
    )
