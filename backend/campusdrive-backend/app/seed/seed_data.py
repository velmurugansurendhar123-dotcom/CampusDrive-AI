"""
Seed the database with realistic demo data.
Run:  python -m app.seed.seed_data
Safe to re-run: it skips seeding if users already exist.

Seeded logins:
  Admin       -> admin@campusdrive.ai / Admin@123
  Coordinator -> coordinator@campusdrive.ai / Coord@123
  Student     -> arjun.kumar@student.college.edu / Student@123
"""
import random
from datetime import datetime, timedelta

from app.core.database import Base, engine, SessionLocal
from app.core.security import hash_password
from app.core.config import settings
import app.models  # noqa: F401
from app.models.user import User, UserRole
from app.models.student import Student, Gender, PlacementStatus
from app.models.company import Company, DriveStatus
from app.models.eligibility import EligibilityRule
from app.models.registration import Registration
from app.models.notification import Notification, NotificationType

random.seed(42)

DEPARTMENTS = ["CSE", "AI&ML", "IT", "ECE", "EEE", "MECH"]
SECTIONS = ["A", "B", "C"]
BATCH = "2022-2026"

FIRST_NAMES = [
    "Arjun", "Priya", "Karthik", "Divya", "Suresh", "Meena", "Vijay", "Lakshmi",
    "Rahul", "Ananya", "Deepak", "Kavya", "Manoj", "Sneha", "Ramesh", "Pooja",
    "Ganesh", "Nithya", "Santhosh", "Keerthana", "Ajay", "Swathi", "Bharath", "Ishwarya",
    "Dinesh", "Ramya", "Gokul", "Harini", "Prakash", "Janani", "Naveen", "Sandhya",
    "Vishnu", "Aishwarya", "Kiran", "Pavithra", "Surya", "Gayathri", "Hari", "Monika",
]
LAST_NAMES = ["Kumar", "Raj", "Sharma", "Krishnan", "Subramanian", "Reddy", "Nair", "Iyer", "Pillai", "Menon"]

SKILLS_POOL = [
    "Python", "Java", "C++", "JavaScript", "TypeScript", "React", "Node.js",
    "SQL", "MongoDB", "Machine Learning", "Data Structures", "AWS", "Docker",
    "FastAPI", "Django", "Spring Boot", "Flutter", "Git", "Linux", "TensorFlow",
]

COMPANIES = [
    dict(name="TCS", role="Assistant System Engineer", package=3.6, location="Chennai", status=DriveStatus.CLOSED, days=-60),
    dict(name="Infosys", role="Systems Engineer", package=4.0, location="Bengaluru", status=DriveStatus.CLOSED, days=-45),
    dict(name="Zoho", role="Member Technical Staff", package=7.2, location="Chennai", status=DriveStatus.CLOSED, days=-30),
    dict(name="Cognizant", role="Programmer Analyst", package=4.5, location="Chennai", status=DriveStatus.ACTIVE, days=5),
    dict(name="Wipro", role="Project Engineer", package=3.8, location="Hyderabad", status=DriveStatus.ACTIVE, days=8),
    dict(name="Amazon", role="SDE-1", package=18.0, location="Bengaluru", status=DriveStatus.UPCOMING, days=20),
    dict(name="Freshworks", role="Software Engineer", package=9.5, location="Chennai", status=DriveStatus.UPCOMING, days=15),
    dict(name="Accenture", role="Associate Software Engineer", package=4.5, location="Pune", status=DriveStatus.UPCOMING, days=25),
]


def seed():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if db.query(User).count() > 0:
            print("Database already seeded. Delete campusdrive.db to reseed from scratch.")
            return

        now = datetime.utcnow()

        # ---------- Users ----------
        admin = User(
            full_name="System Admin", email=settings.FIRST_ADMIN_EMAIL,
            hashed_password=hash_password(settings.FIRST_ADMIN_PASSWORD),
            role=UserRole.ADMIN, department="Placement Cell", phone="9000000001",
        )
        coordinator = User(
            full_name="Placement Coordinator", email="coordinator@campusdrive.ai",
            hashed_password=hash_password("Coord@123"),
            role=UserRole.COORDINATOR, department="Placement Cell", phone="9000000002",
        )
        db.add_all([admin, coordinator])
        db.flush()

        # ---------- Students ----------
        students: list[Student] = []
        used_names = set()
        for i in range(120):
            while True:
                name = f"{random.choice(FIRST_NAMES)} {random.choice(LAST_NAMES)}"
                if name not in used_names:
                    used_names.add(name)
                    break
            dept = random.choice(DEPARTMENTS)
            cgpa = round(random.uniform(5.5, 9.8), 2)
            standing = random.choices([0, 1, 2], weights=[80, 15, 5])[0]
            email_slug = name.lower().replace(" ", ".")
            sem_history = [
                {"semester": s, "gpa": round(min(10, max(5, cgpa + random.uniform(-0.6, 0.6))), 2)}
                for s in range(1, 8)
            ]
            student = Student(
                roll_number=f"22{dept.replace('&','')[:2].upper()}{str(i+1).zfill(3)}",
                name=name,
                email=f"{email_slug}@student.college.edu",
                phone=f"9{random.randint(100000000, 999999999)}",
                department=dept,
                section=random.choice(SECTIONS),
                batch=BATCH,
                gender=random.choice([Gender.MALE, Gender.FEMALE]),
                cgpa=cgpa,
                tenth_percentage=round(random.uniform(60, 98), 1),
                twelfth_percentage=round(random.uniform(60, 98), 1),
                standing_arrears=standing,
                history_arrears=random.choices([0, 1, 2, 3], weights=[70, 15, 10, 5])[0],
                skills=random.sample(SKILLS_POOL, k=random.randint(3, 7)),
                semester_history=sem_history,
                resume_url="/uploads/resumes/sample_resume.pdf" if random.random() > 0.25 else None,
            )
            students.append(student)
        db.add_all(students)
        db.flush()

        # First student gets a login account (student portal demo)
        first = students[0]
        student_user = User(
            full_name=first.name, email=first.email,
            hashed_password=hash_password("Student@123"),
            role=UserRole.STUDENT, department=first.department, phone=first.phone,
        )
        db.add(student_user)
        db.flush()
        first.user_id = student_user.id

        # ---------- Companies ----------
        companies: list[Company] = []
        for c in COMPANIES:
            drive_date = now + timedelta(days=c["days"])
            company = Company(
                name=c["name"], role=c["role"], package=c["package"], location=c["location"],
                status=c["status"], drive_date=drive_date, deadline=drive_date - timedelta(days=3),
                description=f"{c['name']} campus recruitment drive for {BATCH} batch.",
                job_description=(
                    f"Role: {c['role']}\nPackage: {c['package']} LPA\nLocation: {c['location']}\n\n"
                    "Responsibilities include software development, testing and collaboration "
                    "with cross-functional teams. Strong fundamentals in programming and "
                    "problem-solving are expected."
                ),
                registration_link=f"https://careers.{c['name'].lower().replace(' ', '')}.com/campus",
            )
            companies.append(company)
        db.add_all(companies)
        db.flush()

        # ---------- Eligibility rules ----------
        def rule(company, cgpa, arrears=0, depts=None):
            conditions = [
                {"field": "cgpa", "operator": ">=", "value": cgpa, "logic": "AND"},
                {"field": "tenth_percentage", "operator": ">=", "value": 60, "logic": "AND"},
                {"field": "twelfth_percentage", "operator": ">=", "value": 60, "logic": "AND"},
                {"field": "standing_arrears", "operator": "==", "value": arrears, "logic": "AND"},
            ]
            if depts:
                conditions.append({"field": "department", "operator": "IN", "value": depts, "logic": "AND"})
            return EligibilityRule(name=f"{company.name} Criteria", company_id=company.id, conditions=conditions)

        db.add_all([
            rule(companies[0], 6.0),                                   # TCS
            rule(companies[1], 6.5),                                   # Infosys
            rule(companies[2], 7.0, depts=["CSE", "AI&ML", "IT"]),     # Zoho
            rule(companies[3], 6.0),                                   # Cognizant
            rule(companies[4], 6.0),                                   # Wipro
            rule(companies[5], 8.0, depts=["CSE", "AI&ML", "IT"]),     # Amazon
            rule(companies[6], 7.5, depts=["CSE", "AI&ML", "IT"]),     # Freshworks
            rule(companies[7], 6.0),                                   # Accenture
        ])
        db.flush()

        # ---------- Registrations for the 3 closed drives ----------
        stage_flow = [
            "registered", "assessment",
            "technical", "hr",
            "offer", "joined",
        ]
        for company in companies[:3]:
            sample = random.sample(students, k=random.randint(30, 45))
            for s in sample:
                # how far did this student get?
                depth = random.choices([1, 2, 3, 4, 5, 6], weights=[25, 25, 20, 15, 10, 5])[0]
                reached = stage_flow[:depth]
                final = reached[-1]
                base_time = company.drive_date - timedelta(days=10)
                timeline = [
                    {
                        "stage": st,
                        "timestamp": (base_time + timedelta(days=idx * 2)).isoformat(),
                        "note": f"Moved to {st.replace('_',' ').title()} stage",
                    }
                    for idx, st in enumerate(reached)
                ]
                # some who stalled mid-way were rejected
                if final not in ("offer", "joined") and random.random() < 0.5:
                    final = "rejected"
                    timeline.append({
                        "stage": "rejected",
                        "timestamp": (base_time + timedelta(days=depth * 2)).isoformat(),
                        "note": "Not selected",
                    })
                db.add(Registration(
                    student_id=s.id, company_id=company.id, status=final,
                    applied_at=base_time, timeline=timeline,
                ))
                if final in ("offer", "joined"):
                    s.placement_status = PlacementStatus.PLACED
                    history = list(s.placement_history or [])
                    history.append({
                        "company": company.name, "role": company.role,
                        "package": company.package,
                        "date": company.drive_date.strftime("%Y-%m-%d"),
                    })
                    s.placement_history = history
                elif final != "rejected" and s.placement_status == PlacementStatus.NOT_PLACED:
                    s.placement_status = PlacementStatus.IN_PROCESS

        # A few registrations for the active Cognizant drive
        for s in random.sample([x for x in students if x.placement_status != PlacementStatus.PLACED], k=20):
            db.add(Registration(
                student_id=s.id, company_id=companies[3].id,
                status="registered", applied_at=now - timedelta(days=1),
                timeline=[{"stage": "registered", "timestamp": (now - timedelta(days=1)).isoformat(),
                           "note": "Student registered for the drive"}],
            ))

        # ---------- Notifications ----------
        db.add_all([
            Notification(title="Amazon drive announced!",
                         message="Amazon SDE-1 drive (18 LPA) scheduled. Check eligibility and register before the deadline.",
                         type=NotificationType.COMPANY_ALERT),
            Notification(title="Cognizant registration closing soon",
                         message="Only 2 days left to register for the Cognizant Programmer Analyst drive.",
                         type=NotificationType.DEADLINE_ALERT),
            Notification(title="Update your resume",
                         message="Students without uploaded resumes will not be considered for upcoming drives.",
                         type=NotificationType.REMINDER),
            Notification(title="Freshworks pre-placement talk",
                         message="Pre-placement talk on Friday at 10 AM in the main auditorium.",
                         type=NotificationType.COMPANY_ALERT),
            Notification(title="Zoho results declared",
                         message="Zoho drive results have been published. Check your placement status.",
                         type=NotificationType.GENERAL),
        ])

        db.commit()
        placed = db.query(Student).filter(Student.placement_status == PlacementStatus.PLACED).count()
        print("Seeding complete!")
        print(f"   Users: {db.query(User).count()} | Students: {db.query(Student).count()} "
              f"| Companies: {db.query(Company).count()} | Placed: {placed}")
        print("\n   Logins:")
        print(f"   Admin       -> {settings.FIRST_ADMIN_EMAIL} / {settings.FIRST_ADMIN_PASSWORD}")
        print("   Coordinator -> coordinator@campusdrive.ai / Coord@123")
        print(f"   Student     -> {first.email} / Student@123")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
