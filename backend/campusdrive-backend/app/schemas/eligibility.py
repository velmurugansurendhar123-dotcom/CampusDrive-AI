from datetime import datetime
from typing import Literal, Any
from pydantic import BaseModel


class RuleCondition(BaseModel):
    field: str
    operator: Literal[">=", "<=", ">", "<", "==", "!=", "IN", "NOT_IN"]
    value: Any
    logic: Literal["AND", "OR"] = "AND"


class EligibilityRuleCreate(BaseModel):
    name: str = "Untitled Rule"
    company_id: str | None = None
    conditions: list[RuleCondition]


class EligibilityRuleOut(BaseModel):
    id: str
    name: str
    company_id: str | None
    conditions: list[RuleCondition]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class AdHocEvaluateRequest(BaseModel):
    conditions: list[RuleCondition]


class EligibilityCalculateResult(BaseModel):
    company_id: str | None = None
    total_students: int
    eligible_count: int
    not_eligible_count: int
    eligibility_percentage: float
    eligible_students: list[dict]
    not_eligible_students: list[dict]
