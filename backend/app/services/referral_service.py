import json
from datetime import datetime, timezone
from typing import Any, Dict, Optional, Tuple

from sqlalchemy.orm import Session

from app.models import AppSetting, Referral, ReferralActivity


def get_setting(db: Session, key: str, default: str = "") -> str:
    row = db.query(AppSetting).filter(AppSetting.key == key).first()
    return row.value if row and row.value is not None else default


def get_all_settings_dict(db: Session) -> Dict[str, str]:
    rows = db.query(AppSetting).all()
    return {r.key: (r.value or "") for r in rows}


def generate_referral_code(db: Session) -> str:
    prefix = (get_setting(db, "referral_id_prefix", "REF") or "REF").strip().upper()
    year = datetime.now(timezone.utc).year
    pattern = f"{prefix}-{year}-%"
    existing = (
        db.query(Referral.referral_code)
        .filter(Referral.referral_code.like(pattern))
        .all()
    )
    max_seq = 0
    for (code,) in existing:
        try:
            seq = int(code.rsplit("-", 1)[-1])
            if seq < 9000 and seq > max_seq:
                max_seq = seq
        except ValueError:
            continue
    next_seq = max_seq + 1
    candidate = f"{prefix}-{year}-{next_seq:04d}"
    while db.query(Referral).filter(Referral.referral_code == candidate).first():
        next_seq += 1
        candidate = f"{prefix}-{year}-{next_seq:04d}"
    return candidate


def calculate_commission_amounts(
    sales_price: float,
    commission_rate_pct: float,
    referral_pct: float,
) -> Tuple[float, float]:
    gross = round((sales_price or 0.0) * ((commission_rate_pct or 0.0) / 100.0), 2)
    fee = round(gross * ((referral_pct or 0.0) / 100.0), 2)
    return gross, fee


def log_activity(
    db: Session,
    referral_id: int,
    user_id: Optional[int],
    action_type: str,
    description: str,
    metadata: Optional[Dict[str, Any]] = None,
) -> ReferralActivity:
    act = ReferralActivity(
        referral_id=referral_id,
        user_id=user_id,
        action_type=action_type,
        description=description,
        metadata_json=json.dumps(metadata) if metadata else None,
    )
    db.add(act)
    return act
