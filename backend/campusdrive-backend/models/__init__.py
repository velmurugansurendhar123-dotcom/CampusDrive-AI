"""Import all models here so Base.metadata sees them for create_all()."""
from app.models.user import User, UserRole
from app.models.student import Student, Gender, PlacementStatus
from app.models.company import Company, DriveStatus
from app.models.eligibility import EligibilityRule, EligibilityResult
from app.models.registration import Registration, RegistrationStatus
from app.models.notification import Notification, NotificationType
from app.models.audit_log import AuditLog
