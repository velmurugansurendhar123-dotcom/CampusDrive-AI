from datetime import datetime
from sqlalchemy import Column, String, DateTime
from app.core.database import Base
from app.models.user import gen_uuid


class AuditLog(Base):
    """System activity log shown in the Admin panel."""
    __tablename__ = "audit_logs"

    id = Column(String, primary_key=True, default=gen_uuid)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)
    user_name = Column(String, default="System")
    user_role = Column(String, default="System")
    action = Column(String, nullable=False)
    details = Column(String, default="")
    status = Column(String, default="Success")  # Success | Warning | Error
    ip_address = Column(String, nullable=True)
    module = Column(String, default="General", index=True)  # Students, Drives, Auth, Reports, etc.
