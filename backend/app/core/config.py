from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "Sandra Rathe Team Referral CRM"
    ENVIRONMENT: str = "development"
    SECRET_KEY: str = "sandra-rathe-crm-local-dev-secret-key-9f8e7d6c5b4a3210"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 720
    DATABASE_URL: str = f"sqlite:///{(BASE_DIR / 'referral_crm.db').as_posix()}"
    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"
    CORS_ORIGIN_REGEX: str = r"https://.*\.vercel\.app"

    UPLOAD_DIR: str = "uploads/referrals"
    REPORTS_DIR: str = "generated_reports"
    BRANDING_DIR: str = "uploads/branding"
    BACKUPS_DIR: str = "backups"
    MAX_UPLOAD_SIZE_MB: int = 20

    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"

    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = ""
    SMTP_FROM_NAME: str = "Sandra Rathe Team"
    SMTP_USE_TLS: bool = True

    INITIAL_ADMIN_EMAIL: str = "admin@sandraratheteam.com"
    INITIAL_ADMIN_PASSWORD: str = "ChangeMe123!"
    INITIAL_ADMIN_NAME: str = "Sandra Rathe Admin"

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @staticmethod
    def _resolve_dir(raw: str) -> Path:
        p = Path(raw)
        if not p.is_absolute():
            p = BASE_DIR / p
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def upload_path(self) -> Path:
        return self._resolve_dir(self.UPLOAD_DIR)

    @property
    def reports_path(self) -> Path:
        return self._resolve_dir(self.REPORTS_DIR)

    @property
    def branding_path(self) -> Path:
        return self._resolve_dir(self.BRANDING_DIR)

    @property
    def backups_path(self) -> Path:
        return self._resolve_dir(self.BACKUPS_DIR)


settings = Settings()
