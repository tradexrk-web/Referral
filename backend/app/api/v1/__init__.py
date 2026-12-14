from fastapi import APIRouter

from app.api.v1 import (
    agents,
    ai,
    auth,
    commissions,
    dashboard,
    documents,
    emails,
    referrals,
    reports,
    settings,
    tasks,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(dashboard.router)
api_router.include_router(referrals.router)
api_router.include_router(agents.router)
api_router.include_router(documents.router)
api_router.include_router(emails.router)
api_router.include_router(commissions.router)
api_router.include_router(reports.router)
api_router.include_router(tasks.router)
api_router.include_router(ai.router)
api_router.include_router(settings.router)
