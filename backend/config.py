"""
InstaLeads Pro — Configuration
"""

from pydantic_settings import BaseSettings
from typing import List


class Settings(BaseSettings):
    # App
    APP_NAME: str = "InstaLeads Pro API"
    DEBUG: bool = True

    # Database (stub — not connected)
    DATABASE_URL: str = "postgresql://user:password@localhost:5432/instaleads"

    # JWT
    JWT_SECRET_KEY: str = "dev-secret-key-change-in-production-instaleads-2024"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRATION_HOURS: int = 24

    # CORS
    CORS_ORIGINS: List[str] = [
        "chrome-extension://*",
        "http://localhost",
        "http://localhost:3000",
    ]

    class Config:
        env_file = ".env"
        extra = "allow"


settings = Settings()
