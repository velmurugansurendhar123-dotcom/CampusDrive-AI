"""Small helper to record system activity. Never raises."""
from sqlalchemy.orm import Session
from app.models.audit_log import AuditLog


def _infer_module(action: str) -> str:
    a = action.lower()
    if "student" in a or "import" in a or "academics" in a or "block" in a or "password" in a:
        return "Students"
    if "drive" in a or "company" in a or "shortlist" in a:
        return "Drives"
    if "login" in a or "logout" in a or "auth" in a:
        return "Auth"
    if "report" in a or "download" in a:
        return "Reports"
    if "email" in a or "campaign" in a or "reminder" in a:
        return "Email"
    if "round" in a or "status" in a or "registration" in a:
        return "Registrations"
    return "General"


def log_action(
    db: Session,
    action: str,
    details: str = "",
    user_name: str = "System",
    user_role: str = "System",
    status: str = "Success",
    ip_address: str | None = None,
    module: str | None = None,
) -> None:
    try:
        db.add(AuditLog(
            action=action,
            details=details[:500],
            user_name=user_name,
            user_role=user_role,
            status=status,
            ip_address=ip_address,
            module=module or _infer_module(action),
        ))
        db.commit()
    except Exception:
        db.rollback()
