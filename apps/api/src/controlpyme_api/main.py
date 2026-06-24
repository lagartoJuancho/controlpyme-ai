from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import ValidationError

from controlpyme_api.api.source_documents import router as source_documents_router
from controlpyme_api.config.settings import Settings, get_settings

CORS_ALLOWED_METHODS = ["GET", "POST", "DELETE", "OPTIONS"]
CORS_ALLOWED_HEADERS = ["Authorization", "Content-Type"]


def get_optional_settings() -> Settings | None:
    try:
        return get_settings()
    except ValidationError:
        return None


def configure_cors(app: FastAPI, settings: Settings | None) -> None:
    allowed_origins = settings.cors_allowed_origin_list if settings else []
    if not allowed_origins:
        return

    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins,
        allow_credentials=True,
        allow_methods=CORS_ALLOWED_METHODS,
        allow_headers=CORS_ALLOWED_HEADERS,
    )


def create_app(settings: Settings | None = None) -> FastAPI:
    app = FastAPI(title="ControlPyme AI API")
    configure_cors(app, settings or get_optional_settings())
    app.include_router(source_documents_router)
    return app


app = create_app()
