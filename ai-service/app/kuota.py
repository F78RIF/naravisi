# NaraVisi · ai-service/app/kuota.py
# Fungsi   : Membaca lama "istirahat" penyedia AI setelah 429/RESOURCE_EXHAUSTED: RetryInfo.retryDelay Gemini, kuota
#            harian (…PerDay… → sampai tengah malam waktu Pasifik, saat kuota harian Gemini direset), header
#            Retry-After / X-RateLimit-Reset (OpenRouter). Tanpa petunjuk → 60 dtk (batas per menit).
# Kebutuhan: PF-13 (tahan kuota habis)
# Terkait  : gemini.py, cloud.py, service.py (CaptionRouter.istirahat)
from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone
from typing import Any, Mapping

DEFAULT_COOLDOWN = 60.0  # batas per menit (RPM) pulih ±1 menit
MAX_COOLDOWN = 26 * 3600.0  # jaga-jaga: jangan pernah lebih dari ±1 hari
_DURATION = re.compile(r"^\s*([0-9]+(?:\.[0-9]+)?)\s*s\s*$")
_RETRY_IN = re.compile(r"retry in ([0-9]+(?:\.[0-9]+)?)\s*s", re.IGNORECASE)


def _clamp(seconds: float) -> float:
    return max(1.0, min(float(seconds), MAX_COOLDOWN))


def seconds_until_pacific_midnight(now: datetime | None = None) -> float:
    """Kuota harian (RPD) Gemini direset tengah malam waktu Pasifik (America/Los_Angeles)."""
    now = now or datetime.now(timezone.utc)
    try:
        from zoneinfo import ZoneInfo

        local = now.astimezone(ZoneInfo("America/Los_Angeles"))
    except Exception:  # noqa: BLE001 — tanpa basis data zona waktu (tzdata): perkiraan UTC-8
        local = now.astimezone(timezone(timedelta(hours=-8)))
    besok = (local + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    return _clamp((besok - local).total_seconds() + 5)


def _walk(node: Any):
    """Semua dict di dalam struktur JSON (details galat Google bisa bersarang)."""
    if isinstance(node, dict):
        yield node
        for v in node.values():
            yield from _walk(v)
    elif isinstance(node, list):
        for v in node:
            yield from _walk(v)


# [PF-13] Cadangan AI cloud gratis — 429 Gemini → berapa lama Gemini diistirahatkan
def retry_after_from_gemini(exc: Any, now: datetime | None = None) -> float:
    details = getattr(exc, "details", None)
    text = f"{getattr(exc, 'message', '')} {exc}"
    per_day = "perday" in text.replace("_", "").lower()
    delay = None
    for node in _walk(details):
        quota_id = str(node.get("quotaId", "")) + str(node.get("quotaMetric", ""))
        if "perday" in quota_id.replace("_", "").lower():
            per_day = True
        m = _DURATION.match(str(node.get("retryDelay", "")))
        if m:
            delay = float(m.group(1))
    if delay is None:
        m = _RETRY_IN.search(text)
        if m:
            delay = float(m.group(1))
    if per_day:
        return seconds_until_pacific_midnight(now)
    return _clamp(delay) if delay is not None else DEFAULT_COOLDOWN


# [PF-13] Cadangan AI cloud gratis — 429 OpenRouter/HF → Retry-After (detik) atau X-RateLimit-Reset (epoch ms/dtk)
def retry_after_from_headers(headers: Mapping[str, str] | None, now: datetime | None = None) -> float:
    headers = {str(k).lower(): str(v) for k, v in (headers or {}).items()}
    raw = headers.get("retry-after", "").strip()
    if raw:
        try:
            return _clamp(float(raw))
        except ValueError:
            pass
    reset = headers.get("x-ratelimit-reset", "").strip()
    if reset:
        try:
            value = float(reset)
            if value > 1e12:  # milidetik sejak epoch
                value /= 1000.0
            now_ts = (now or datetime.now(timezone.utc)).timestamp()
            if value > 1e9:  # detik sejak epoch
                return _clamp(value - now_ts)
            return _clamp(value)
        except ValueError:
            pass
    return DEFAULT_COOLDOWN
