import logging
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr

from app.core.config import settings

log = logging.getLogger(__name__)


def send_contact_email(*, name: str, email: str, phone: str, category: str, message: str = "") -> bool:
    """Email a contact form submission to the owner over SMTP. False if not set up or it failed."""
    to, sender = settings.contact_recipient, settings.mail_from or settings.smtp_username
    if not (settings.smtp_host and settings.smtp_username and settings.smtp_password and to):
        log.warning("contact email not sent: SMTP settings or recipient are missing")
        return False
    try:
        msg = EmailMessage()
        msg["From"] = formataddr((settings.mail_from_name, sender))
        msg["To"] = to
        msg["Reply-To"] = email
        msg["Subject"] = f"New enquiry from {name}" + (f" ({category})" if category else "")
        msg.set_content(f"Name: {name}\nEmail: {email}\nPhone: {phone}\nCategory: {category or '-'}\n\n{message or '(no description)'}\n")

        context = ssl.create_default_context()
        implicit_tls = settings.smtp_port == 465
        options = {"context": context} if implicit_tls else {}
        with (smtplib.SMTP_SSL if implicit_tls else smtplib.SMTP)(
            settings.smtp_host, settings.smtp_port, timeout=15, **options
        ) as server:
            if not implicit_tls:
                server.starttls(context=context)
            server.login(settings.smtp_username, settings.smtp_password)
            server.send_message(msg)
    except (smtplib.SMTPException, OSError, ValueError) as exc:
        log.error("contact email failed: %s", exc)
        return False
    return True
