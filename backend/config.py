"""Typed backend configuration loaded exclusively from environment / .env files."""

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_DIR = Path(__file__).resolve().parent
_ROOT_DIR = _BACKEND_DIR.parent


class Settings(BaseSettings):
    """All credentials, endpoints, bank IDs, and model names come from .env."""

    model_config = SettingsConfigDict(
        env_file=(_BACKEND_DIR / ".env", _ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Vectorize Hindsight persistent memory (confidential)
    HINDSIGHT_API_KEY: str = ""
    HINDSIGHT_BASE_URL: str
    HINDSIGHT_BANK_ID: str

    # Groq LLM inference (confidential)
    GROQ_API_KEY: str = ""
    GROQ_BASE_URL: str
    PRIMARY_MODEL: str
    FALLBACK_MODEL: str

    # Server / CORS
    BACKEND_PORT: int = 8000
    ALLOWED_ORIGINS: str = ""

    @property
    def allowed_origins(self) -> List[str]:
        return [origin.strip() for origin in self.ALLOWED_ORIGINS.split(",") if origin.strip()]

    @property
    def bank_id(self) -> str:
        return self.HINDSIGHT_BANK_ID.strip()

    @property
    def hindsight_configured(self) -> bool:
        return bool(
            self.HINDSIGHT_BASE_URL.strip()
            and self.HINDSIGHT_API_KEY.strip()
            and self.HINDSIGHT_API_KEY.strip() != "your_hindsight_api_key_here"
        )

    @property
    def groq_configured(self) -> bool:
        return bool(
            self.GROQ_BASE_URL.strip()
            and self.GROQ_API_KEY.strip()
            and self.GROQ_API_KEY.strip() != "your_groq_api_key_here"
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
