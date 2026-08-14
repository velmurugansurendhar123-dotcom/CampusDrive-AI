from datetime import datetime
from sqlalchemy import Column, String, DateTime, JSON, ForeignKey
from app.core.database import Base
from app.models.user import gen_uuid


class EligibilityRule(Base):
    """
    Named, reusable rules. company_id is optional (a rule can be
    saved standalone from the Rule Builder, or attached to a company).

    conditions example:
    [
      {"field": "cgpa", "operator": ">=", "value": 7.5, "logic": "AND"},
      {"field": "department", "operator": "IN", "value": ["CSE", "AI&ML", "IT"], "logic": "AND"}
    ]
    """
    __tablename__ = "eligibility_rules"

    id = Column(String, primary_key=True, default=gen_uuid)
    name = Column(String, nullable=False, default="Untitled Rule")
    company_id = Column(String, ForeignKey("companies.id"), nullable=True, index=True)
    conditions = Column(JSON, default=list)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class EligibilityResult(Base):
    """Cached result of the last time 'Calculate' was run for a company."""
    __tablename__ = "eligibility_results"

    id = Column(String, primary_key=True, default=gen_uuid)
    company_id = Column(String, ForeignKey("companies.id"), nullable=False, unique=True)
    eligible_student_ids = Column(JSON, default=list)
    not_eligible_student_ids = Column(JSON, default=list)
    eligibility_percentage = Column(String, default="0")
    calculated_at = Column(DateTime, default=datetime.utcnow)
