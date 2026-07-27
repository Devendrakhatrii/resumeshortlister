from __future__ import annotations

import base64

import fitz


class PDFParseError(Exception):
    pass


def extract_from_bytes(pdf_bytes: bytes) -> tuple[str, int]:
    try:
        with fitz.open(stream=pdf_bytes, filetype="pdf") as document:
            text = "\n".join(page.get_text("text") for page in document).strip()
            return text, document.page_count
    except Exception as exc:  # noqa: BLE001 - surfaced to the caller as a 422
        raise PDFParseError(f"Could not read the PDF: {exc}") from exc


def extract_from_base64(payload: str) -> tuple[str, int]:
    try:
        raw = base64.b64decode(payload, validate=True)
    except Exception as exc:  # noqa: BLE001
        raise PDFParseError("Uploaded content is not valid base64.") from exc
    return extract_from_bytes(raw)


def extract_from_path(pdf_path: str) -> tuple[str, int]:
    with open(pdf_path, "rb") as handle:
        return extract_from_bytes(handle.read())
