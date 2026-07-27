from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Literal

import bcrypt
import jwt

from app.core.config import get_settings

settings = get_settings()

TokenPurpose = Literal["access", "file"]


def hash_password(plain: str) -> str:
    return bcrypt.hashpw(plain.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except ValueError:
        return False


def create_token(
    subject: str | int,
    purpose: TokenPurpose = "access",
    expires_minutes: int | None = None,
    **claims: Any,
) -> str:
    if expires_minutes is None:
        expires_minutes = (
            settings.access_token_expire_minutes
            if purpose == "access"
            else settings.file_token_expire_minutes
        )
    now = datetime.now(timezone.utc)
    payload: dict[str, Any] = {
        "sub": str(subject),
        "purpose": purpose,
        "iat": now,
        "exp": now + timedelta(minutes=expires_minutes),
        **claims,
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def decode_token(token: str, expected_purpose: TokenPurpose = "access") -> dict[str, Any] | None:
    """Returns the payload, or None if the token is invalid, expired, or minted
    for a different purpose. A file token must never be usable as an access token."""
    try:
        payload = jwt.decode(
            token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm]
        )
    except jwt.PyJWTError:
        return None
    if payload.get("purpose") != expected_purpose:
        return None
    return payload
