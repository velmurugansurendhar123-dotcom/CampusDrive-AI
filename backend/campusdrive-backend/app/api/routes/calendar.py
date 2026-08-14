from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel

from app.core.database import get_db
from app.models.calendar_event import CalendarEvent, EventType
from app.models.company import Company
from app.models.user import User
from app.api.deps import get_current_user, require_staff
from app.services.audit import log_action

router = APIRouter(prefix="/calendar", tags=["Calendar"])


class EventCreate(BaseModel):
    title: str
    description: str | None = None
    event_type: EventType = EventType.OTHER
    start_at: datetime
    company_id: str | None = None


@router.get("/events")
def list_events(
    year: int = Query(...),
    month: int = Query(..., ge=1, le=12),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """All events for a month: custom staff events MERGED with every drive's
    registration deadline and drive day (auto-generated, always in sync)."""
    from calendar import monthrange
    start = datetime(year, month, 1)
    end = datetime(year, month, monthrange(year, month)[1], 23, 59, 59)

    events = []

    for e in db.query(CalendarEvent).filter(
        CalendarEvent.start_at >= start, CalendarEvent.start_at <= end
    ).all():
        events.append({
            "id": e.id, "title": e.title, "description": e.description,
            "event_type": e.event_type.value, "start_at": e.start_at.isoformat() + "Z",
            "company_id": e.company_id, "custom": True,
        })

    for c in db.query(Company).all():
        if c.deadline and start <= c.deadline <= end:
            events.append({
                "id": f"deadline-{c.id}", "title": f"{c.name} — Registration Deadline",
                "description": f"{c.role} ({c.package} LPA)",
                "event_type": "deadline", "start_at": c.deadline.isoformat() + "Z",
                "company_id": c.id, "custom": False,
            })
        if c.drive_date and start <= c.drive_date <= end:
            events.append({
                "id": f"drive-{c.id}", "title": f"{c.name} — Drive Day",
                "description": f"{c.role} ({c.package} LPA)",
                "event_type": "drive", "start_at": c.drive_date.isoformat() + "Z",
                "company_id": c.id, "custom": False,
            })

    events.sort(key=lambda e: e["start_at"])
    return events


@router.post("/events", status_code=201)
def create_event(payload: EventCreate, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    if payload.company_id and not db.query(Company).filter(Company.id == payload.company_id).first():
        raise HTTPException(status_code=404, detail="Company not found")
    event = CalendarEvent(
        title=payload.title, description=payload.description,
        event_type=payload.event_type, start_at=payload.start_at,
        company_id=payload.company_id, created_by=current_user.full_name,
    )
    db.add(event)
    db.commit()
    db.refresh(event)
    log_action(db, "Calendar Event Created", f"{payload.title} on {payload.start_at:%d %b %Y}",
               current_user.full_name, current_user.role.value.title())
    return {"id": event.id, "title": event.title, "event_type": event.event_type.value,
            "start_at": event.start_at.isoformat() + "Z", "custom": True}


@router.delete("/events/{event_id}", status_code=204)
def delete_event(event_id: str, db: Session = Depends(get_db), current_user: User = Depends(require_staff)):
    event = db.query(CalendarEvent).filter(CalendarEvent.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found (auto-generated drive events can't be deleted here)")
    db.delete(event)
    db.commit()
