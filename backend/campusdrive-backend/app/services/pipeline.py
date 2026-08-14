"""
Dynamic recruitment pipeline helpers.

Fixed system states: eligible, registered, selected, offer, joined, rejected.
Custom stages (per drive) live between 'registered' and 'selected' in
Company.pipeline_stages as [{"key": ..., "label": ...}].
"""
import re

FIXED_PRE = ["eligible", "registered"]
FIXED_POST = ["selected", "offer", "joined"]
TERMINAL = ["rejected", "no_show"]
FIXED_ALL = FIXED_PRE + FIXED_POST + TERMINAL

DEFAULT_STAGES = [
    {"key": "assessment", "label": "Assessment"},
    {"key": "technical", "label": "Technical"},
    {"key": "hr", "label": "HR"},
]

FIXED_LABELS = {
    "eligible": "Eligible", "registered": "Registered", "selected": "Selected",
    "offer": "Offer", "joined": "Joined", "rejected": "Rejected", "no_show": "No Show",
}


def slugify(label: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "_", label.strip().lower()).strip("_")
    return s or "stage"


def normalize_stages(raw: list | None) -> list[dict]:
    """Validate coordinator-supplied stages: unique keys, no clashes with fixed states."""
    stages, seen = [], set()
    for item in raw or []:
        label = (item.get("label") or "").strip() if isinstance(item, dict) else str(item).strip()
        if not label:
            continue
        key = slugify(item.get("key") or label) if isinstance(item, dict) else slugify(label)
        base = key
        i = 2
        while key in seen or key in FIXED_ALL:
            key = f"{base}_{i}"
            i += 1
        seen.add(key)
        stages.append({"key": key, "label": label[:40]})
    return stages


def drive_stages(company) -> list[dict]:
    """The drive's custom middle stages (default classic trio when unset)."""
    return company.pipeline_stages if getattr(company, "pipeline_stages", None) else list(DEFAULT_STAGES)


def full_pipeline(company) -> list[dict]:
    """Complete ordered pipeline for a drive: registered -> customs -> selected -> offer -> joined."""
    return (
        [{"key": "registered", "label": "Registered"}]
        + drive_stages(company)
        + [{"key": k, "label": FIXED_LABELS[k]} for k in FIXED_POST]
    )


def valid_statuses(company) -> set[str]:
    return {s["key"] for s in full_pipeline(company)} | set(TERMINAL) | {"eligible"}


def stage_label(company, key: str) -> str:
    for s in full_pipeline(company):
        if s["key"] == key:
            return s["label"]
    return FIXED_LABELS.get(key, key.replace("_", " ").title())


def next_stage(company, current: str) -> str | None:
    """Resolve 'Move to Next Round' against THIS drive's pipeline."""
    pipe = [s["key"] for s in full_pipeline(company)]
    if current in ("rejected",):
        return None
    if current == "eligible":
        return "registered"
    try:
        idx = pipe.index(current)
    except ValueError:
        return None
    return pipe[idx + 1] if idx + 1 < len(pipe) else None
