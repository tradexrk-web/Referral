import shutil
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.config import BASE_DIR, settings
from app.core.deps import get_current_user, require_roles
from app.database.init_db import seed_demo_data
from app.database.session import get_db
from app.models import AppSetting, User
from app.schemas.automation import SettingsUpdateRequest
from app.schemas.common import MessageResponse
from app.services.email_service import send_smtp_email
from app.services.referral_service import get_all_settings_dict

router = APIRouter(prefix="/settings", tags=["Settings"])

SENSITIVE_KEYS = {"smtp_password", "gemini_api_key"}


@router.get("")
def get_settings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    data: Dict[str, str] = get_all_settings_dict(db)
    for sk in SENSITIVE_KEYS:
        if data.get(sk):
            data[sk] = "********"
    return data


@router.put("", response_model=MessageResponse)
def update_settings(
    payload: SettingsUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "manager")),
):
    for key, value in payload.settings.items():
        if key in SENSITIVE_KEYS and value == "********":
            continue
        row = db.query(AppSetting).filter(AppSetting.key == key).first()
        if row:
            row.value = value
        else:
            db.add(AppSetting(key=key, value=value, value_type="string"))
    db.commit()
    return MessageResponse(message="Settings updated successfully")


@router.post("/logo", response_model=MessageResponse)
def upload_logo(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "manager")),
):
    ext = Path(file.filename or "logo.png").suffix.lower()
    if ext not in (".png", ".jpg", ".jpeg", ".webp"):
        raise HTTPException(status_code=400, detail="Only PNG, JPG, or WEBP logos are allowed")
    dest = settings.branding_path / f"company_logo{ext}"
    dest.write_bytes(file.file.read())

    row = db.query(AppSetting).filter(AppSetting.key == "company_logo_path").first()
    if row:
        row.value = str(dest)
    else:
        db.add(AppSetting(key="company_logo_path", value=str(dest), value_type="string"))
    db.commit()
    return MessageResponse(message="Company logo uploaded successfully")


@router.get("/logo")
def get_logo(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = db.query(AppSetting).filter(AppSetting.key == "company_logo_path").first()
    if not row or not row.value or not Path(row.value).exists():
        raise HTTPException(status_code=404, detail="No company logo uploaded")
    return FileResponse(row.value)


@router.post("/backup")
def create_database_backup(
    current_user: User = Depends(require_roles("admin")),
):
    if settings.DATABASE_URL.startswith("sqlite:///"):
        raw_path = settings.DATABASE_URL.replace("sqlite:///", "", 1)
        db_file = Path(raw_path)
        if not db_file.is_absolute():
            db_file = BASE_DIR / db_file
    else:
        db_file = BASE_DIR / "referral_crm.db"
    if not db_file.exists():
        raise HTTPException(status_code=404, detail="SQLite database file not found")
    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    backup_file = settings.backups_path / f"referral_crm_backup_{ts}.db"
    shutil.copy2(db_file, backup_file)
    return FileResponse(
        path=str(backup_file),
        media_type="application/octet-stream",
        filename=backup_file.name,
    )


@router.post("/test-smtp", response_model=MessageResponse)
def test_smtp(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "manager")),
):
    ok, _, err = send_smtp_email(
        db=db,
        to_email=current_user.email,
        subject="Sandra Rathe Team CRM — SMTP Test",
        body_html="<p>Your SMTP configuration is working properly.</p>",
    )
    if not ok:
        raise HTTPException(status_code=400, detail=err)
    return MessageResponse(message=f"Test email sent to {current_user.email}")


@router.post("/seed-demo")
def trigger_seed_demo(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    return seed_demo_data(db)
