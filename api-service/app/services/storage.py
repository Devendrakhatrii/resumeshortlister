from __future__ import annotations

import hashlib
from pathlib import Path

from app.core.config import get_settings

PDF_MAGIC = b"%PDF-"


class InvalidUpload(Exception):
    pass


def validate_pdf(filename: str, content: bytes) -> None:
    """content_type is supplied by the client and trivially spoofed, so the real
    check is the file's own magic bytes and size."""
    settings = get_settings()

    if not content:
        raise InvalidUpload("File is empty.")
    if len(content) > settings.max_upload_bytes:
        raise InvalidUpload(
            f"File is {len(content) / 1024 / 1024:.1f} MB, over the "
            f"{settings.max_upload_mb} MB limit."
        )
    if not content.startswith(PDF_MAGIC):
        raise InvalidUpload(f"{filename} is not a PDF.")


def content_hash(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


def _root() -> Path:
    return Path(get_settings().upload_dir)


def save(content: bytes, job_id: int, digest: str, suffix: str = ".pdf") -> str:
    """Content-addressed within a job directory: the same bytes always land on the
    same path, so a retried upload cannot create an orphan file."""
    directory = _root() / f"job_{job_id}"
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / f"{digest}{suffix}"
    if not path.exists():
        path.write_bytes(content)
    return str(path)


def read(stored_path: str) -> bytes:
    path = Path(stored_path)
    if not path.is_file():
        raise FileNotFoundError(stored_path)
    return path.read_bytes()


def delete(stored_path: str) -> None:
    Path(stored_path).unlink(missing_ok=True)
