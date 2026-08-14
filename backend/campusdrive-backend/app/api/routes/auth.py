from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import (
    verify_password, hash_password, create_access_token,
    create_refresh_token, decode_token,
)
from app.models.user import User
from app.models.student import Student
from app.schemas.auth import (
    LoginRequest, TokenResponse, ForgotPasswordRequest, ResetPasswordRequest,
    ChangePasswordRequest, RefreshRequest, UserOut,
)
from app.api.deps import get_current_user
from app.services.audit import log_action
from app.services.email_service import send_password_reset

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    identifier = payload.email.strip()
    student = None
    if "@" in identifier:
        user = db.query(User).filter(User.email == identifier).first()
        if user:
            student = db.query(Student).filter(Student.user_id == user.id).first()
    else:
        # Login by ROLL NUMBER or REGISTER NUMBER (case-insensitive), then linked user.
        up = identifier.upper()
        student = db.query(Student).filter(
            (Student.roll_number == up) | (Student.register_number == identifier) | (Student.register_number == up)
        ).first()
        user = db.query(User).filter(User.id == student.user_id).first() if student and student.user_id else None
    if not user or not verify_password(payload.password, user.hashed_password):
        log_action(db, "Login Failed", f"Invalid credentials for {payload.email}", payload.email, "Unknown", "Warning")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="This account has been deactivated")
    # Portal access toggle: students with access disabled cannot log in (data preserved).
    if student is not None and not getattr(student, "portal_access", True):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN,
                            detail="Your portal access has been disabled. Please contact the placement office.")

    expires = 60 * 24 * 30 if payload.remember_me else None  # 30 days if "remember me"
    from datetime import datetime as _dt
    user.last_login = _dt.utcnow()
    db.commit()
    _ip = request.client.host if request and request.client else None
    from app.services.audit import log_action as _log
    _log(db, f"{user.role.value.title()} Login", f"{user.full_name} logged in",
         user.full_name, user.role.value.title(), ip_address=_ip, module="Auth")
    access_token = create_access_token(user.id, user.role.value, expires_minutes=expires)
    refresh_token = create_refresh_token(user.id)
    log_action(db, "Login", f"{user.email} signed in", user.full_name, user.role.value.title())

    return TokenResponse(access_token=access_token, refresh_token=refresh_token, user=UserOut.model_validate(user))


@router.post("/refresh", response_model=TokenResponse)
def refresh(payload: RefreshRequest, db: Session = Depends(get_db)):
    data = decode_token(payload.refresh_token)
    if not data or data.get("type") != "refresh":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")

    user = db.query(User).filter(User.id == data["sub"]).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found or inactive")

    access_token = create_access_token(user.id, user.role.value)
    new_refresh = create_refresh_token(user.id)
    return TokenResponse(access_token=access_token, refresh_token=new_refresh, user=UserOut.model_validate(user))


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email).first()
    # Always return a generic success message (don't leak whether email exists)
    if user:
        reset_token = create_access_token(user.id, user.role.value, expires_minutes=30)
        send_password_reset(user.email, reset_token)
        log_action(db, "Password Reset Requested", f"Reset email sent to {user.email}", user.full_name, user.role.value.title())
    return {"message": "If that email exists, a password reset link has been sent."}


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    data = decode_token(payload.token)
    if not data:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired reset token")
    user = db.query(User).filter(User.id == data["sub"]).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    user.hashed_password = hash_password(payload.new_password)
    db.commit()
    return {"message": "Password has been reset successfully"}


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not verify_password(payload.old_password, current_user.hashed_password):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Old password is incorrect")
    current_user.hashed_password = hash_password(payload.new_password)
    db.commit()
    return {"message": "Password changed successfully"}


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.post("/logout")
def logout():
    # JWT is stateless; client just discards the token.
    # For real revocation, maintain a token blocklist (e.g. Redis) keyed by jti.
    return {"message": "Logged out successfully"}


class UpdateProfileRequest(BaseModel):
    full_name: str | None = None
    phone: str | None = None
    department: str | None = None
    photo_url: str | None = None


@router.put("/me", response_model=UserOut)
def update_me(
    payload: UpdateProfileRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(current_user, field, value)
    db.commit()
    db.refresh(current_user)
    return current_user
