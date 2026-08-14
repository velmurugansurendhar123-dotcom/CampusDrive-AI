# -*- coding: utf-8 -*-
"""
CampusDrive AI - create a user account from the terminal.
Place in the campusdrive-backend folder and run:  python create_user.py
It will ask for the details interactively.
"""
from app.core.database import SessionLocal, Base, engine
from app.core.security import hash_password
from app.models.user import User, UserRole
import app.models  # noqa


def main():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        print("=== Create a new user ===")
        full_name = input("Full name: ").strip()
        email = input("Email: ").strip().lower()
        password = input("Password (min 6 chars): ").strip()
        role_in = input("Role (admin / coordinator / student) [coordinator]: ").strip().lower() or "coordinator"
        department = input("Department [Placement Cell]: ").strip() or "Placement Cell"

        if len(password) < 6:
            print("ERROR: password too short."); return
        if role_in not in ("admin", "coordinator", "student"):
            print("ERROR: invalid role."); return
        if db.query(User).filter(User.email == email).first():
            print(f"ERROR: a user with email {email} already exists."); return

        user = User(
            full_name=full_name, email=email,
            hashed_password=hash_password(password),
            role=UserRole(role_in), department=department,
        )
        db.add(user); db.commit()
        print()
        print(f"SUCCESS: {role_in} account created.")
        print(f"  Login: {email} / {password}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
