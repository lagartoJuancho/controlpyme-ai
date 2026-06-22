from fastapi import FastAPI

from controlpyme_api.api.source_documents import router as source_documents_router


def create_app() -> FastAPI:
    app = FastAPI(title="ControlPyme AI API")
    app.include_router(source_documents_router)
    return app


app = create_app()
