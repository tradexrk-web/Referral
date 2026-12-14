import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import api_router
from app.core.config import settings
from app.database.init_db import init_core_data
from app.database.session import Base, SessionLocal, engine
from app.services.automation_service import run_reminder_checks


async def _reminder_loop():
    while True:
        try:
            db = SessionLocal()
            try:
                run_reminder_checks(db)
            finally:
                db.close()
        except Exception:
            pass
        await asyncio.sleep(3600)  # Run hourly


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        init_core_data(db)
    finally:
        db.close()

    task = asyncio.create_task(_reminder_loop())
    try:
        yield
    finally:
        task.cancel()


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="Production Referral Management CRM API for the Sandra Rathe Team",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_origin_regex=settings.CORS_ORIGIN_REGEX or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["Health"])
def health_check():
    return {"status": "ok", "app": settings.APP_NAME}


app.include_router(api_router, prefix="/api/v1")
