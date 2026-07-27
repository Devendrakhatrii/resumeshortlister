from __future__ import annotations

import logging
import re
import smtplib
from email.message import EmailMessage

from app.core.config import get_settings

logger = logging.getLogger(__name__)

_PLACEHOLDER = re.compile(r"\{\{\s*(\w+)\s*\}\}")

DEFAULT_SUBJECT = "Your application for {{job_title}}"

DEFAULT_BODY = """Hi {{candidate_name}},

Thank you for applying for the {{job_title}} role at {{company}}.

We have reviewed your application and would like to move forward with you to the
next stage. Someone from our team will be in touch shortly to arrange a
conversation.

Best regards,
{{recruiter_name}}
{{company}}
"""


def render(template: str, context: dict[str, str]) -> str:
    """Deliberately not Jinja: templates are recruiter-authored and only ever need
    placeholder substitution. Handing user input to a real template engine would
    expose far more than that."""
    return _PLACEHOLDER.sub(lambda match: context.get(match.group(1), match.group(0)), template)


def send(to_email: str, subject: str, body: str) -> None:
    """Raises on failure so the caller can record it against the delivery row."""
    settings = get_settings()

    message = EmailMessage()
    message["From"] = f"{settings.email_from_name} <{settings.email_from}>"
    message["To"] = to_email
    message["Subject"] = subject
    message.set_content(body)

    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=30) as server:
        if settings.smtp_use_tls:
            server.starttls()
        if settings.smtp_username:
            server.login(settings.smtp_username, settings.smtp_password)
        server.send_message(message)

    logger.info("Sent '%s' to %s", subject, to_email)
