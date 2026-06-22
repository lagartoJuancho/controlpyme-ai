from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=None, extra="ignore")

    database_url: str = Field(alias="DATABASE_URL")
    environment: str = Field(default="production", alias="ENVIRONMENT")
    dev_bootstrap_enabled: bool = Field(default=False, alias="DEV_BOOTSTRAP_ENABLED")
    dev_bootstrap_clerk_user_id: str = Field(
        default="local_dev_user",
        alias="DEV_BOOTSTRAP_CLERK_USER_ID",
    )
    dev_bootstrap_user_email: str = Field(
        default="local@example.local",
        alias="DEV_BOOTSTRAP_USER_EMAIL",
    )
    dev_bootstrap_company_name: str = Field(
        default="ControlPyme Local Company",
        alias="DEV_BOOTSTRAP_COMPANY_NAME",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
