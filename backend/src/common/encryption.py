# ============================================================
# JUNO — AES-256 (Fernet) Encryption Utility
# Used for encrypting sensitive channel credentials at rest.
# © 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
# ============================================================
from __future__ import annotations

import base64

from cryptography.fernet import Fernet, InvalidToken

from src.config import settings


def _get_fernet() -> Fernet:
    key = settings.ENCRYPTION_KEY
    # Fernet key must be 32 url-safe base64-encoded bytes
    # If provided as raw hex or short string, pad/encode properly
    try:
        fernet_key = key.encode() if isinstance(key, str) else key
        # Validate it's proper base64 fernet key
        Fernet(fernet_key)
        return Fernet(fernet_key)
    except Exception:
        # Derive a valid Fernet key from whatever was provided
        raw = key.encode()[:32].ljust(32, b"0")
        return Fernet(base64.urlsafe_b64encode(raw))


def encrypt(plaintext: str) -> str:
    """Encrypt a string. Returns a URL-safe base64 Fernet token."""
    if not plaintext:
        return ""
    fernet = _get_fernet()
    return fernet.encrypt(plaintext.encode()).decode()


def decrypt(token: str) -> str:
    """Decrypt a Fernet token. Raises InvalidToken if tampered."""
    if not token:
        return ""
    fernet = _get_fernet()
    try:
        return fernet.decrypt(token.encode()).decode()
    except InvalidToken as exc:
        raise ValueError("Failed to decrypt value — token may be corrupted or key changed") from exc


def mask(value: str, visible: int = 4) -> str:
    """Return a masked version safe for API responses (never return raw tokens)."""
    if not value or len(value) <= visible:
        return "****"
    return value[:visible] + "****"
