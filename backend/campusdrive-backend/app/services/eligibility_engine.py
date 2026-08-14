"""
Evaluates a student against a list of dynamic rule conditions.

Robust by design:
- Accepts field names in snake_case OR camelCase (standingArrears == standing_arrears)
- Coerces types automatically ("7.5" vs 7.5, "0" vs 0) so values coming
  from HTML form inputs (always strings) still compare correctly.

Conditions are combined left-to-right using each condition's `logic`
field (AND/OR), which connects it to the PREVIOUS condition:

  CGPA >= 7.5 AND Standing Arrear == 0 AND Department IN [CSE, IT]

Supported operators: >=, <=, >, <, ==, !=, IN, NOT_IN
"""
from typing import Any

# Map every accepted alias -> actual Student model attribute
FIELD_ALIASES: dict[str, str] = {
    "cgpa": "cgpa",
    "tenth_percentage": "tenth_percentage",
    "tenthpercentage": "tenth_percentage",
    "tenthpercent": "tenth_percentage",
    "tenthmarks": "tenth_percentage",
    "tenth": "tenth_percentage",
    "twelfth_percentage": "twelfth_percentage",
    "twelfthpercentage": "twelfth_percentage",
    "twelfthpercent": "twelfth_percentage",
    "twelfthmarks": "twelfth_percentage",
    "twelfth": "twelfth_percentage",
    "standing_arrears": "standing_arrears",
    "standingarrears": "standing_arrears",
    "standingarrear": "standing_arrears",
    "history_arrears": "history_arrears",
    "historyarrears": "history_arrears",
    "historyarrear": "history_arrears",
    "department": "department",
    "dept": "department",
    "section": "section",
    "batch": "batch",
    "gender": "gender",
    "placement_status": "placement_status",
    "placementstatus": "placement_status",
}


def _resolve_field(field: str) -> str:
    """Normalize any reasonable field spelling to the model attribute name."""
    key = field.strip().lower().replace(" ", "").replace("-", "").replace("_", "")
    # try the fully-squashed key first, then the raw lowercase (handles snake_case)
    return FIELD_ALIASES.get(key, FIELD_ALIASES.get(field.strip().lower(), field))


def _get_student_value(student: Any, field: str):
    attr = _resolve_field(field)
    value = getattr(student, attr, None)
    # Enum columns (gender, placement_status) -> compare by their string value
    if value is not None and hasattr(value, "value"):
        value = value.value
    return value


def _coerce_pair(student_value: Any, rule_value: Any) -> tuple[Any, Any]:
    """
    Make the two sides comparable:
    - If the student value is numeric, try to parse the rule value as a number.
    - Otherwise compare as case-insensitive trimmed strings.
    """
    if isinstance(student_value, (int, float)) and not isinstance(student_value, bool):
        try:
            return float(student_value), float(rule_value)
        except (TypeError, ValueError):
            return student_value, rule_value
    if isinstance(student_value, str) and rule_value is not None:
        return student_value.strip().lower(), str(rule_value).strip().lower()
    return student_value, rule_value


def _norm_list(student_value: Any, rule_value: Any) -> tuple[Any, list]:
    """Normalize IN / NOT_IN comparisons (case-insensitive for strings)."""
    values = rule_value if isinstance(rule_value, list) else [rule_value]
    if isinstance(student_value, str):
        return student_value.strip().lower(), [str(v).strip().lower() for v in values]
    # numeric membership: try to parse list items as numbers
    if isinstance(student_value, (int, float)) and not isinstance(student_value, bool):
        parsed = []
        for v in values:
            try:
                parsed.append(float(v))
            except (TypeError, ValueError):
                parsed.append(v)
        return float(student_value), parsed
    return student_value, values


def _evaluate_condition(student_value: Any, operator: str, rule_value: Any) -> bool:
    if student_value is None:
        return False

    try:
        if operator in ("IN", "NOT_IN"):
            sval, values = _norm_list(student_value, rule_value)
            found = sval in values
            return found if operator == "IN" else not found

        sval, rval = _coerce_pair(student_value, rule_value)

        if operator == ">=":
            return sval >= rval
        if operator == "<=":
            return sval <= rval
        if operator == ">":
            return sval > rval
        if operator == "<":
            return sval < rval
        if operator == "==":
            return sval == rval
        if operator == "!=":
            return sval != rval
    except (TypeError, ValueError):
        # Incomparable types after best-effort coercion -> condition fails safely
        return False

    raise ValueError(f"Unsupported operator: {operator}")


def is_student_eligible(student: Any, conditions: list[dict]) -> bool:
    """Evaluate all conditions against a single student. Empty list => eligible."""
    if not conditions:
        return True

    result: bool | None = None
    for cond in conditions:
        outcome = _evaluate_condition(
            _get_student_value(student, cond["field"]),
            cond["operator"],
            cond["value"],
        )
        logic = cond.get("logic", "AND")

        if result is None:
            result = outcome
        elif logic == "OR":
            result = result or outcome
        else:
            result = result and outcome

    return bool(result)


def evaluate_students(students: list[Any], conditions: list[dict]) -> tuple[list, list]:
    """Split a list of Student ORM objects into (eligible, not_eligible)."""
    eligible, not_eligible = [], []
    for student in students:
        if is_student_eligible(student, conditions):
            eligible.append(student)
        else:
            not_eligible.append(student)
    return eligible, not_eligible
