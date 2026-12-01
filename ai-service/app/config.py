# NaraVisi · ai-service/app/config.py
# Fungsi   : Membaca pengaturan layanan AI dari .env (provider, model, batas waktu).
# Kebutuhan: PF-04, PF-13
# Terkait  : main.py, .env.example
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

PROVIDERS = {"gemini", "blip", "mock"}
APP_ENVS = {"development", "production"}
FALLBACKS = PROVIDERS - {"gemini"} | {"none"}
# [PF-13] Cadangan AI cloud gratis — nama yang boleh dipakai di CAPTION_CHAIN (urutan = urutan dicoba)
CHAIN_PROVIDERS = {"gemini", "openrouter", "hf", "blip", "mock"}

DEFAULT_FEWSHOT_PATH = Path(__file__).resolve().parent.parent / "eval" / "data" / "fewshot.json"
DEFAULT_ENV_PATH = Path(__file__).resolve().parent.parent / ".env"


def load_env_file(path: Path = DEFAULT_ENV_PATH) -> None:
    """Muat KEY=VALUE dari .env ke os.environ tanpa menimpa yang sudah ada (sama seperti --env-file uvicorn).

    Tanpa ini, `uvicorn app.main:app` tanpa --env-file diam-diam memakai bawaan (blip, cadangan: none).
    """
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        value = value.strip()
        if len(value) >= 2 and value[0] in "\"'" and value[-1] == value[0]:
            value = value[1:-1]
        os.environ.setdefault(key.strip(), value)


class ConfigError(ValueError):
    """Konfigurasi production belum lengkap; `problems` = daftar yang harus diperbaiki."""

    def __init__(self, problems: list[str]):
        self.problems = problems
        super().__init__("Konfigurasi production belum lengkap:\n" + "\n".join(f"  - {p}" for p in problems))


def app_env() -> str:
    raw = os.getenv("APP_ENV", "").strip().lower() or "development"
    if raw not in APP_ENVS:
        raise ValueError(f"APP_ENV harus 'development' atau 'production', didapat '{raw}'")
    return raw


def blip_enabled() -> bool:
    """ENABLE_BLIP_FALLBACK=false: image Docker tanpa torch/transformers (VM kecil) — BLIP tidak bisa dimuat."""
    return os.getenv("ENABLE_BLIP_FALLBACK", "").strip().lower() not in ("false", "0", "no", "tidak")


# [PF-04] Cadangan AI Gemini → BLIP — production wajib Gemini + kunci + cadangan BLIP; provider mock hanya untuk development/tes
def production_problems() -> list[str]:
    problems = []
    provider = os.getenv("CAPTION_PROVIDER", "").strip().lower()
    if provider != "gemini":
        problems.append(f"CAPTION_PROVIDER harus 'gemini' (didapat '{provider or 'kosong'}').")
    if not os.getenv("GEMINI_API_KEY", "").strip():
        problems.append("GEMINI_API_KEY kosong — buat kunci gratis di https://aistudio.google.com/apikey")
    if not os.getenv("GEMINI_MODEL", "").strip() and not parse_models(os.getenv("GEMINI_MODELS", "")):
        problems.append("GEMINI_MODELS dan GEMINI_MODEL kosong — pilih model Flash/Flash-Lite gratis di Google AI Studio.")
    chain = parse_chain(os.getenv("CAPTION_CHAIN", ""))
    if chain:
        if chain[0] != "gemini":
            problems.append(f"CAPTION_CHAIN harus diawali 'gemini' di production (didapat '{','.join(chain)}').")
        if blip_enabled() and "blip" not in chain:
            problems.append("CAPTION_CHAIN harus memuat 'blip' agar tetap menjawab saat semua AI cloud gagal "
                            "(atau set ENABLE_BLIP_FALLBACK=false untuk image tanpa BLIP).")
        if not blip_enabled() and "blip" in chain:
            problems.append("CAPTION_CHAIN memuat 'blip' padahal ENABLE_BLIP_FALLBACK=false (image tanpa BLIP) — hapus 'blip'.")
        if "mock" in chain:
            problems.append("CAPTION_CHAIN tidak boleh memuat 'mock' di production.")
        return problems
    if not blip_enabled():
        fallback = os.getenv("FALLBACK_PROVIDER", "").strip().lower() or "none"
        if fallback != "none":
            problems.append(f"FALLBACK_PROVIDER harus 'none' bila ENABLE_BLIP_FALLBACK=false (didapat '{fallback}'); "
                            "pakai CAPTION_CHAIN=gemini,openrouter,hf untuk cadangan cloud.")
        return problems
    fallback = os.getenv("FALLBACK_PROVIDER", "").strip().lower() or "blip"
    if fallback != "blip":
        problems.append(f"FALLBACK_PROVIDER harus 'blip' agar tetap menjawab saat kuota Gemini habis (didapat '{fallback}').")
    return problems


# [PF-13] Cadangan AI cloud gratis — "gemini,openrouter,hf,blip" → ('gemini', 'openrouter', 'hf', 'blip')
def parse_chain(raw: str) -> tuple[str, ...]:
    names = [n.strip().lower() for n in (raw or "").split(",") if n.strip()]
    unknown = [n for n in names if n not in CHAIN_PROVIDERS]
    if unknown:
        raise ValueError(f"CAPTION_CHAIN berisi provider tidak dikenal: {', '.join(unknown)} "
                         f"(pilihan: {', '.join(sorted(CHAIN_PROVIDERS))})")
    out: list[str] = []
    for n in names:
        if n not in out:
            out.append(n)
    return tuple(out)


# [PF-13] Cadangan AI cloud gratis — "gemini-3.5-flash-lite, models/gemma-4-31b-it" → urutan model Gemini (kuota per model)
def parse_models(raw: str) -> tuple[str, ...]:
    out: list[str] = []
    for item in (raw or "").split(","):
        name = item.strip()
        if name.startswith("models/"):
            name = name[len("models/"):]
        if name and name not in out:
            out.append(name)
    return tuple(out)


@dataclass(frozen=True)
class Settings:
    provider: str
    blip_model: str
    translation_model: str
    max_image_side: int
    # repr=False: kunci tidak pernah ikut tercetak bila objek Settings di-log.
    gemini_api_key: str = field(default="", repr=False)
    gemini_model: str = ""
    # [PF-13] Cadangan AI cloud gratis — GEMINI_MODELS (urutan prioritas); kosong = hanya GEMINI_MODEL (perilaku lama)
    gemini_models: tuple[str, ...] = ()
    gemini_timeout_seconds: float = 15.0
    gemini_max_output_tokens: int = 4096
    gemini_thinking_budget: int | None = None
    fallback_provider: str = "blip"
    fewshot_path: str = str(DEFAULT_FEWSHOT_PATH)
    app_env: str = "development"
    # "en" = keluaran BLIP berbahasa Inggris lalu diterjemahkan; "id" = model hasil fine-tune (Tahap 5) sudah berbahasa Indonesia.
    blip_lang: str = "en"
    # [PF-13] Cadangan AI cloud gratis — rantai provider; kosong = dari CAPTION_PROVIDER + FALLBACK_PROVIDER (perilaku lama)
    chain: tuple[str, ...] = ()
    openrouter_api_key: str = field(default="", repr=False)
    openrouter_model: str = ""
    hf_token: str = field(default="", repr=False)
    hf_model: str = ""
    cloud_timeout_seconds: float = 20.0

    @property
    def effective_chain(self) -> tuple[str, ...]:
        if self.chain:
            return self.chain
        return (self.provider,) + ((self.fallback_provider,) if self.fallback_provider != "none" else ())

    @property
    def gemini_model_list(self) -> tuple[str, ...]:
        if self.gemini_models:
            return self.gemini_models
        return (self.gemini_model,) if self.gemini_model else ()

    @property
    def secrets(self) -> list[str]:
        return [s for s in (self.gemini_api_key, self.openrouter_api_key, self.hf_token) if s]


def _int_or_none(name: str) -> int | None:
    raw = os.getenv(name, "").strip()
    return int(raw) if raw else None


def load_settings() -> Settings:
    env = app_env()
    if env == "production":
        problems = production_problems()
        if problems:
            raise ConfigError(problems)

    chain = parse_chain(os.getenv("CAPTION_CHAIN", ""))
    provider = os.getenv("CAPTION_PROVIDER", "blip").strip().lower()
    if chain:
        # Rantai menggantikan CAPTION_PROVIDER/FALLBACK_PROVIDER; provider tanpa kunci dilewati saat membangun layanan.
        provider = chain[0] if chain[0] in PROVIDERS else "gemini"
    if provider not in PROVIDERS:
        raise ValueError(f"CAPTION_PROVIDER harus 'gemini', 'blip', atau 'mock', didapat '{provider}'")

    fallback = os.getenv("FALLBACK_PROVIDER", "").strip().lower() or ("blip" if blip_enabled() else "none")
    if fallback not in FALLBACKS:
        raise ValueError(f"FALLBACK_PROVIDER harus 'blip', 'mock', atau 'none', didapat '{fallback}'")
    if provider != "gemini":
        fallback = "none"  # cadangan hanya untuk Gemini (butuh internet & kuota); BLIP/mock sudah lokal
    if chain:
        fallback = "blip" if "blip" in chain[1:] else "mock" if "mock" in chain[1:] else "none"

    gemini_api_key = os.getenv("GEMINI_API_KEY", "").strip()
    gemini_model = os.getenv("GEMINI_MODEL", "").strip()
    gemini_models = parse_models(os.getenv("GEMINI_MODELS", ""))
    if provider == "gemini" and not chain:
        if not gemini_api_key:
            raise ValueError("GEMINI_API_KEY wajib diisi di .env bila CAPTION_PROVIDER='gemini'")
        if not gemini_model and not gemini_models:
            raise ValueError(
                "GEMINI_MODEL wajib diisi di .env bila CAPTION_PROVIDER='gemini' "
                "(pilih model Flash/Flash-Lite gratis dari Google AI Studio)"
            )

    blip_lang = os.getenv("BLIP_LANG", "en").strip().lower()
    if blip_lang not in {"en", "id"}:
        raise ValueError(f"BLIP_LANG harus 'en' atau 'id', didapat '{blip_lang}'")

    return Settings(
        app_env=env,
        provider=provider,
        blip_model=os.getenv("BLIP_MODEL", "Salesforce/blip-image-captioning-base"),
        translation_model=os.getenv("TRANSLATION_MODEL", "Helsinki-NLP/opus-mt-en-id"),
        max_image_side=int(os.getenv("MAX_IMAGE_SIDE", "768")),
        gemini_api_key=gemini_api_key,
        gemini_model=gemini_models[0] if gemini_models else gemini_model,
        gemini_models=gemini_models,
        gemini_timeout_seconds=float(os.getenv("GEMINI_TIMEOUT_SECONDS", "15")),
        gemini_max_output_tokens=int(os.getenv("GEMINI_MAX_OUTPUT_TOKENS", "4096")),
        gemini_thinking_budget=_int_or_none("GEMINI_THINKING_BUDGET"),
        fallback_provider=fallback,
        fewshot_path=os.getenv("FEWSHOT_PATH", "").strip() or str(DEFAULT_FEWSHOT_PATH),
        blip_lang=blip_lang,
        chain=chain,
        openrouter_api_key=os.getenv("OPENROUTER_API_KEY", "").strip(),
        openrouter_model=os.getenv("OPENROUTER_MODEL", "").strip(),
        hf_token=os.getenv("HF_TOKEN", "").strip(),
        hf_model=os.getenv("HF_MODEL", "").strip(),
        cloud_timeout_seconds=float(os.getenv("CLOUD_TIMEOUT_SECONDS", "20")),
    )
