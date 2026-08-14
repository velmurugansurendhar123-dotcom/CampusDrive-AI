"""
SMTP email sender. Fail-safe by design:
- If SMTP is not configured in .env, emails are printed to the console instead.
- Sending happens in a background thread so API responses are never delayed.

Gmail setup (in .env):
  SMTP_HOST=smtp.gmail.com
  SMTP_PORT=587
  SMTP_USER=youraddress@gmail.com
  SMTP_PASSWORD=<16-char Google App Password>   # NOT your normal password
  SMTP_FROM=CampusDrive AI <youraddress@gmail.com>

Create an App Password at: Google Account -> Security -> 2-Step Verification -> App passwords
"""
import smtplib
import threading
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from app.core.config import settings


def _send(to_email: str, subject: str, html_body: str) -> None:
    if not settings.SMTP_USER or not settings.SMTP_PASSWORD:
        print(f"[EMAIL - not configured, would send] To: {to_email} | Subject: {subject}")
        return
    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = settings.SMTP_FROM or settings.SMTP_USER
        msg["To"] = to_email
        msg.attach(MIMEText(html_body, "html"))

        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20) as server:
            server.starttls()
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.sendmail(msg["From"], [to_email], msg.as_string())
        print(f"[EMAIL sent] To: {to_email} | Subject: {subject}")
    except Exception as e:
        print(f"[EMAIL failed] To: {to_email} | {e}")


def send_email(to_email: str, subject: str, html_body: str) -> None:
    """Fire-and-forget email in a background thread."""
    threading.Thread(target=_send, args=(to_email, subject, html_body), daemon=True).start()


def _wrap(title: str, body: str) -> str:
    return f"""
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden">
      <div style="background:linear-gradient(90deg,#6366f1,#06b6d4);padding:18px 24px">
        <span style="color:#fff;font-size:18px;font-weight:bold">CampusDrive AI</span>
      </div>
      <div style="padding:24px;color:#0f172a;font-size:14px;line-height:1.6">
        <h2 style="margin-top:0;font-size:16px">{title}</h2>
        {body}
        <p style="color:#64748b;font-size:12px;margin-top:24px">
          This is an automated message from the Placement Cell. Please do not reply.
        </p>
      </div>
    </div>
    """


def send_registration_confirmation(to_email: str, student_name: str, company_name: str, role: str, package: float) -> None:
    send_email(
        to_email,
        f"Registration Confirmed — {company_name}",
        _wrap(
            "Registration Confirmed ✅",
            f"<p>Hi <b>{student_name}</b>,</p>"
            f"<p>Your registration for the <b>{company_name}</b> drive "
            f"(<b>{role}</b>, {package} LPA) has been recorded successfully.</p>"
            f"<p>Watch your notifications for assessment schedules and updates.</p>",
        ),
    )


def send_status_update(to_email: str, student_name: str, company_name: str, new_status: str) -> None:
    nice = new_status.replace("_", " ").title()
    send_email(
        to_email,
        f"Drive Update — {company_name}: {nice}",
        _wrap(
            f"Status Update: {nice}",
            f"<p>Hi <b>{student_name}</b>,</p>"
            f"<p>Your application status for <b>{company_name}</b> has moved to <b>{nice}</b>.</p>"
            + ("<p>🎉 <b>Congratulations on your offer!</b></p>" if new_status in ("offer", "joined") else ""),
        ),
    )


def send_password_reset(to_email: str, reset_token: str) -> None:
    send_email(
        to_email,
        "Password Reset — CampusDrive AI",
        _wrap(
            "Reset Your Password",
            f"<p>A password reset was requested for your account.</p>"
            f"<p>Use this token in the reset form (valid for 30 minutes):</p>"
            f"<p style='background:#f1f5f9;padding:12px;border-radius:8px;word-break:break-all;font-family:monospace;font-size:11px'>{reset_token}</p>"
            f"<p>If you didn't request this, you can safely ignore this email.</p>",
        ),
    )


def _button(url: str, label: str, color: str = "#4F46E5") -> str:
    return (
        f'<a href="{url}" style="display:inline-block;background:{color};color:#ffffff;'
        f'padding:11px 22px;border-radius:10px;text-decoration:none;font-weight:bold;'
        f'font-size:13px;margin:4px 8px 4px 0">{label}</a>'
    )


def send_drive_alerts_bulk(items: list, company_name: str, role: str, package: float,
                           deadline_text: str, description: str = "") -> None:
    """Email eligible students about a new drive - ONE background thread for all.
    items: list of dicts {email, name, quick_register_url, portal_url}."""
    desc_html = ""
    if description:
        short = description.strip()
        if len(short) > 400:
            short = short[:400].rsplit(" ", 1)[0] + "..."
        desc_html = (
            '<p style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;'
            f'padding:12px;font-size:12px;color:#334155">{short}</p>'
        )

    def _worker():
        for it in items:
            buttons = _button(it["quick_register_url"], "One-Click Register ->", "#059669")
            buttons += _button(it["portal_url"], "Open Placement Portal")
            _send(
                it["email"],
                f"You're eligible: {company_name} drive announced!",
                _wrap(
                    f"New Drive: {company_name}",
                    f"<p>Hi <b>{it['name']}</b>,</p>"
                    f"<p>You meet the eligibility criteria for the <b>{company_name}</b> drive.</p>"
                    f"<p><b>Role:</b> {role} &nbsp;|&nbsp; <b>Package:</b> {package} LPA<br>"
                    f"<b>Registration deadline:</b> {deadline_text}</p>"
                    + desc_html +
                    f"<p style='margin-top:16px'>{buttons}</p>"
                    "<p style='font-size:11px;color:#94a3b8'>One-Click Register instantly submits "
                    "your registration for this drive. The link is personal - please don't forward it.</p>",
                ),
            )
    threading.Thread(target=_worker, daemon=True).start()


def send_deadline_urgent_bulk(items: list, company_name: str, role: str, package: float,
                              deadline_text: str) -> None:
    """8-hour warning to ELIGIBLE students who have NOT registered yet.
    items: list of dicts {email, name, quick_register_url, portal_url}."""
    def _worker():
        for it in items:
            buttons = _button(it["quick_register_url"], "Register Now (1 click)", "#e11d48")
            buttons += _button(it["portal_url"], "Open Portal")
            _send(
                it["email"],
                f"Closing soon: {company_name} registration ends in a few hours!",
                _wrap(
                    f"Last Call: {company_name}",
                    f"<p>Hi <b>{it['name']}</b>,</p>"
                    f"<p>You are eligible for the <b>{company_name}</b> drive "
                    f"({role}, {package} LPA) but you have <b>not registered yet</b>.</p>"
                    f"<p><b>Registration closes:</b> {deadline_text}</p>"
                    f"<p style='margin-top:16px'>{buttons}</p>",
                ),
            )
    threading.Thread(target=_worker, daemon=True).start()


def send_sync(to_email: str, subject: str, html_body: str) -> tuple[bool, str]:
    """Send ONE email synchronously and report the outcome.
    Console mode (no SMTP creds) counts as success so the flow is testable."""
    if not settings.SMTP_USER or not settings.SMTP_PASSWORD:
        print(f"[EMAIL - console mode] To: {to_email} | Subject: {subject}")
        return True, ""
    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = settings.SMTP_FROM or settings.SMTP_USER
        msg["To"] = to_email
        msg.attach(MIMEText(html_body, "html"))
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20) as server:
            server.starttls()
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.sendmail(msg["From"], [to_email], msg.as_string())
        return True, ""
    except Exception as e:
        return False, str(e)[:300]


def build_drive_alert_email(student_name: str, company, deadline_text: str,
                            register_url: str, portal_url: str,
                            criteria_lines: list[str]) -> tuple[str, str]:
    """Returns (subject, html) for the drive-alert campaign email."""
    subject = f"Placement Drive: {company.name} - {company.role} ({company.package} LPA)"

    desc_html = ""
    desc = (company.job_description or company.description or "").strip()
    if desc:
        if len(desc) > 450:
            desc = desc[:450].rsplit(" ", 1)[0] + "..."
        desc_html = ('<p style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;'
                     f'padding:12px;font-size:12px;color:#334155">{desc}</p>')

    criteria_html = ""
    if criteria_lines:
        rows = "".join(f"<li style='margin:2px 0'>{c}</li>" for c in criteria_lines)
        criteria_html = (f"<p style='margin-bottom:4px'><b>Eligibility criteria you meet:</b></p>"
                         f"<ul style='font-size:12px;color:#334155;margin-top:0'>{rows}</ul>")

    step2 = ""
    if getattr(company, "registration_link", None):
        step2 = (
            "<p style='margin:14px 0 4px'><b>Step 2:</b> Complete the company's official application form:</p>"
            f"<p>{_button(register_url, 'Open Company Application Form', '#4F46E5')}</p>"
        )
        step1_url = portal_url
        step1_label = "Register on Placement Portal (1 click)"
    else:
        step1_url = register_url
        step1_label = "Register for this Drive (1 click)"

    html = _wrap(
        f"Campus Drive Announcement: {company.name}",
        f"<p>Dear <b>{student_name}</b>,</p>"
        f"<p>Greetings from the Placement Cell. We are pleased to inform you that "
        f"<b>{company.name}</b> is conducting a campus recruitment drive, and based on "
        f"your academic record, <b>you are eligible to participate</b>.</p>"
        f"<p><b>Role:</b> {company.role}<br>"
        f"<b>Package:</b> {company.package} LPA<br>"
        f"<b>Location:</b> {company.location or 'To be announced'}<br>"
        f"<b>Registration deadline:</b> {deadline_text}</p>"
        + criteria_html + desc_html +
        "<p style='margin:16px 0 4px'><b>Step 1:</b> Register on the placement portal "
        "(this is the official record used by the Placement Cell):</p>"
        f"<p>{_button(step1_url, step1_label, '#059669')}</p>"
        + step2 +
        "<p style='font-size:11px;color:#94a3b8'>These buttons are personalized "
        "for you - please do not forward this email.</p>"
        "<p style='font-size:12px;color:#334155'>Best wishes,<br><b>Placement Cell</b></p>",
    )
    return subject, html
