"""
Resume parser & scorer.

Honest scope: this is a structured section/keyword analyzer, not an AI reader.
It checks a resume for the sections a placement cell expects and produces a
0-100 score with concrete improvement suggestions.

Supports PDF (pypdf) and DOCX (python-docx). Never raises - returns a result
even for unreadable files (score 0 with an explanation).
"""
import io
import re


def _extract_text(content: bytes, filename: str) -> str:
    name = (filename or "").lower()
    try:
        if name.endswith(".pdf"):
            from pypdf import PdfReader
            reader = PdfReader(io.BytesIO(content))
            return "\n".join((page.extract_text() or "") for page in reader.pages)
        if name.endswith(".docx"):
            import docx
            document = docx.Document(io.BytesIO(content))
            return "\n".join(p.text for p in document.paragraphs)
        if name.endswith(".doc"):
            # Legacy .doc is a binary format; best-effort latin-1 salvage
            return content.decode("latin-1", errors="ignore")
    except Exception:
        return ""
    return ""


KNOWN_SKILLS = [
    "python", "java", "c++", "javascript", "typescript", "react", "node",
    "sql", "mongodb", "html", "css", "machine learning", "deep learning",
    "data structures", "aws", "docker", "git", "linux", "fastapi", "django",
    "spring", "flutter", "kotlin", "tensorflow", "pandas", "excel",
]


def analyze_resume(content: bytes, filename: str) -> dict:
    text = _extract_text(content, filename)
    clean = re.sub(r"\s+", " ", text).strip()
    lower = clean.lower()
    words = len(clean.split())

    if words < 30:
        return {
            "score": 0,
            "found_sections": [],
            "missing_sections": ["Readable text"],
            "suggestions": [
                "We couldn't read text from this file. If it's a scanned image PDF, "
                "export your resume as a text-based PDF instead."
            ],
            "word_count": words,
        }

    found, missing, suggestions = [], [], []
    score = 0

    # Contact details (20)
    if re.search(r"[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+", clean):
        score += 10
        found.append("Contact Email")
    else:
        missing.append("Contact Email")
        suggestions.append("Add a professional email address at the top.")
    if re.search(r"(\+91[\s-]?)?[6-9]\d{9}", clean):
        score += 10
        found.append("Phone Number")
    else:
        missing.append("Phone Number")
        suggestions.append("Include a reachable phone number.")

    # Education (15)
    if re.search(r"\b(education|b\.?e\b|b\.?tech|cgpa|university|college|hsc|sslc|12th|10th)\b", lower):
        score += 15
        found.append("Education")
    else:
        missing.append("Education")
        suggestions.append("Add an Education section with degree, college, and CGPA.")

    # Skills (15)
    skill_hits = [s for s in KNOWN_SKILLS if s in lower]
    if "skill" in lower or len(skill_hits) >= 3:
        score += 15
        found.append(f"Skills ({len(skill_hits)} recognized)")
    else:
        missing.append("Skills")
        suggestions.append("Add a Skills section listing your technical skills.")

    # Projects (15)
    if "project" in lower:
        score += 15
        found.append("Projects")
    else:
        missing.append("Projects")
        suggestions.append("Recruiters expect 2-3 projects with what YOU built and the tech used.")

    # Experience / internships (10)
    if re.search(r"\b(experience|internship|intern)\b", lower):
        score += 10
        found.append("Experience / Internships")
    else:
        missing.append("Experience / Internships")
        suggestions.append("Add internships, freelance work, or club responsibilities if any.")

    # Links (10)
    if "github.com" in lower or "linkedin.com" in lower:
        score += 10
        found.append("GitHub / LinkedIn link")
    else:
        missing.append("GitHub / LinkedIn link")
        suggestions.append("Add your GitHub and LinkedIn URLs - recruiters check them.")

    # Length (15)
    if 150 <= words <= 1200:
        score += 15
        found.append(f"Good length ({words} words)")
    elif words < 150:
        score += 5
        missing.append("Sufficient detail")
        suggestions.append("Your resume is very short - expand projects and skills.")
    else:
        score += 8
        missing.append("Concise length")
        suggestions.append("Your resume is long - trim it toward 1-2 pages.")

    return {
        "score": min(score, 100),
        "found_sections": found,
        "missing_sections": missing,
        "suggestions": suggestions,
        "word_count": words,
    }
