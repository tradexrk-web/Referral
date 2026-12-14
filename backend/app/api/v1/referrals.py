import math
from datetime import date, datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import asc, desc, or_
from sqlalchemy.orm import Session, joinedload

from app.core.deps import get_current_user, require_roles
from app.database.session import get_db
from app.models import (
    OutsideAgent,
    Referral,
    ReferralActivity,
    ReferralCommission,
    ReferralNote,
    User,
)
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.referral import (
    AGREEMENT_STATUSES,
    REFERRAL_STATUSES,
    ReferralActivityOut,
    ReferralCreate,
    ReferralNoteCreate,
    ReferralNoteOut,
    ReferralOut,
    ReferralUpdate,
    StatusPatchRequest,
)
from app.services.referral_service import (
    calculate_commission_amounts,
    generate_referral_code,
    log_activity,
)

router = APIRouter(prefix="/referrals", tags=["Referrals"])


def _to_referral_out(r: Referral) -> ReferralOut:
    out = ReferralOut.model_validate(r)
    out.assigned_user_name = r.assigned_user.full_name if r.assigned_user else None
    return out


@router.get("", response_model=PaginatedResponse[ReferralOut])
def list_referrals(
    direction: Optional[str] = Query(default=None, pattern="^(inbound|outbound)$"),
    referral_status: Optional[str] = Query(default=None),
    agreement_status: Optional[str] = Query(default=None),
    outside_agent_id: Optional[int] = Query(default=None),
    brokerage: Optional[str] = Query(default=None),
    assigned_user_id: Optional[int] = Query(default=None),
    date_from: Optional[date] = Query(default=None),
    date_to: Optional[date] = Query(default=None),
    search: Optional[str] = Query(default=None),
    include_drafts: bool = Query(default=True),
    sort_by: str = Query(default="created_at"),
    sort_dir: str = Query(default="desc", pattern="^(asc|desc)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Referral).options(
        joinedload(Referral.outside_agent),
        joinedload(Referral.assigned_user),
    )

    if not include_drafts:
        q = q.filter(Referral.is_draft.is_(False))
    if direction:
        q = q.filter(Referral.direction == direction)
    if referral_status:
        statuses = [s.strip() for s in referral_status.split(",") if s.strip()]
        q = q.filter(Referral.referral_status.in_(statuses))
    if agreement_status:
        agr_statuses = [s.strip() for s in agreement_status.split(",") if s.strip()]
        q = q.filter(Referral.agreement_status.in_(agr_statuses))
    if outside_agent_id:
        q = q.filter(Referral.outside_agent_id == outside_agent_id)
    if assigned_user_id:
        q = q.filter(Referral.assigned_user_id == assigned_user_id)
    if date_from:
        q = q.filter(Referral.referral_date >= date_from)
    if date_to:
        q = q.filter(Referral.referral_date <= date_to)
    if brokerage:
        q = q.join(OutsideAgent).filter(OutsideAgent.brokerage_name.ilike(f"%{brokerage.strip()}%"))
    if search:
        like = f"%{search.strip()}%"
        q = q.outerjoin(OutsideAgent, Referral.outside_agent_id == OutsideAgent.id).filter(
            or_(
                Referral.referral_code.ilike(like),
                Referral.client_full_name.ilike(like),
                Referral.client_email.ilike(like),
                Referral.target_city.ilike(like),
                OutsideAgent.full_name.ilike(like),
                OutsideAgent.brokerage_name.ilike(like),
                OutsideAgent.email.ilike(like),
            )
        )

    total = q.count()
    sort_col = getattr(Referral, sort_by, Referral.created_at)
    order_fn = asc if sort_dir == "asc" else desc
    items = (
        q.order_by(order_fn(sort_col))
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    total_pages = max(1, math.ceil(total / page_size))

    return PaginatedResponse(
        items=[_to_referral_out(r) for r in items],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.post("", response_model=ReferralOut, status_code=status.HTTP_201_CREATED)
def create_referral(
    payload: ReferralCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Resolve or create outside agent without duplicating
    agent_id = payload.outside_agent_id
    if not agent_id and payload.new_agent:
        if payload.new_agent.email:
            existing_agent = (
                db.query(OutsideAgent)
                .filter(OutsideAgent.email.ilike(payload.new_agent.email.strip()))
                .first()
            )
            if existing_agent:
                agent_id = existing_agent.id
        if not agent_id:
            new_agent = OutsideAgent(**payload.new_agent.model_dump())
            db.add(new_agent)
            db.flush()
            agent_id = new_agent.id
    else:
        if not db.query(OutsideAgent).filter(OutsideAgent.id == agent_id).first():
            raise HTTPException(status_code=404, detail="Selected outside agent not found")

    gross, fee = calculate_commission_amounts(
        payload.expected_sales_price,
        payload.estimated_commission_rate,
        payload.referral_percentage,
    )
    est_gross = payload.estimated_gross_commission if payload.estimated_gross_commission is not None else gross
    est_fee = payload.estimated_referral_fee if payload.estimated_referral_fee is not None else fee

    ref_code = generate_referral_code(db)
    data = payload.model_dump(
        exclude={
            "outside_agent_id",
            "new_agent",
            "assigned_user_id",
            "estimated_gross_commission",
            "estimated_referral_fee",
        }
    )
    referral = Referral(
        **data,
        referral_code=ref_code,
        outside_agent_id=agent_id,
        assigned_user_id=payload.assigned_user_id or current_user.id,
        estimated_gross_commission=est_gross,
        estimated_referral_fee=est_fee,
        created_by_id=current_user.id,
    )
    db.add(referral)
    db.flush()

    # Initialize commission record
    db.add(
        ReferralCommission(
            referral_id=referral.id,
            direction_type="payable" if referral.direction == "inbound" else "receivable",
            expected_sales_price=referral.expected_sales_price,
            commission_percentage=referral.estimated_commission_rate,
            gross_commission=est_gross,
            referral_percentage=referral.referral_percentage,
            expected_referral_fee=est_fee,
            payment_status="not_due",
        )
    )

    log_activity(
        db,
        referral.id,
        current_user.id,
        "referral_created",
        f"Created {referral.direction} referral {referral.referral_code} for {referral.client_full_name}",
    )
    db.commit()
    db.refresh(referral)
    return _to_referral_out(referral)


@router.get("/{referral_id}", response_model=ReferralOut)
def get_referral(
    referral_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ref = (
        db.query(Referral)
        .options(joinedload(Referral.outside_agent), joinedload(Referral.assigned_user))
        .filter(Referral.id == referral_id)
        .first()
    )
    if not ref:
        raise HTTPException(status_code=404, detail="Referral not found")
    return _to_referral_out(ref)


@router.put("/{referral_id}", response_model=ReferralOut)
def update_referral(
    referral_id: int,
    payload: ReferralUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ref = db.query(Referral).filter(Referral.id == referral_id).first()
    if not ref:
        raise HTTPException(status_code=404, detail="Referral not found")

    updates = payload.model_dump(exclude_unset=True)
    if "agreement_status" in updates and updates["agreement_status"] not in AGREEMENT_STATUSES:
        raise HTTPException(status_code=400, detail="Invalid agreement_status")
    if "referral_status" in updates and updates["referral_status"] not in REFERRAL_STATUSES:
        raise HTTPException(status_code=400, detail="Invalid referral_status")

    new_ref_status = updates.get("referral_status", ref.referral_status)
    new_reason = updates.get("status_reason", ref.status_reason)
    if new_ref_status in ("dead", "cancelled") and not (new_reason and new_reason.strip()):
        raise HTTPException(status_code=400, detail="A reason is required when marking a referral dead or cancelled")

    for k, v in updates.items():
        setattr(ref, k, v)

    # Recalculate commission estimates if financial inputs changed and explicit override wasn't passed
    if any(k in updates for k in ("expected_sales_price", "estimated_commission_rate", "referral_percentage")):
        gross, fee = calculate_commission_amounts(
            ref.expected_sales_price,
            ref.estimated_commission_rate,
            ref.referral_percentage,
        )
        if "estimated_gross_commission" not in updates:
            ref.estimated_gross_commission = gross
        if "estimated_referral_fee" not in updates:
            ref.estimated_referral_fee = fee

    log_activity(
        db,
        ref.id,
        current_user.id,
        "referral_edited",
        f"Updated referral {ref.referral_code}",
        {"updated_fields": list(updates.keys())},
    )
    db.commit()
    db.refresh(ref)
    return _to_referral_out(ref)


@router.patch("/{referral_id}/status", response_model=ReferralOut)
def patch_referral_status(
    referral_id: int,
    payload: StatusPatchRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ref = db.query(Referral).filter(Referral.id == referral_id).first()
    if not ref:
        raise HTTPException(status_code=404, detail="Referral not found")

    changes = []
    if payload.agreement_status is not None:
        if payload.agreement_status not in AGREEMENT_STATUSES:
            raise HTTPException(status_code=400, detail="Invalid agreement_status")
        if payload.agreement_status != ref.agreement_status:
            changes.append(f"Agreement Status: {ref.agreement_status} -> {payload.agreement_status}")
            ref.agreement_status = payload.agreement_status
            if payload.agreement_status == "sent_awaiting_signature" and not ref.agreement_sent_date:
                ref.agreement_sent_date = payload.agreement_sent_date or date.today()
            if payload.agreement_status == "fully_signed" and not ref.agreement_signed_date:
                ref.agreement_signed_date = payload.agreement_signed_date or date.today()

    if payload.agreement_sent_date is not None:
        ref.agreement_sent_date = payload.agreement_sent_date
    if payload.agreement_signed_date is not None:
        ref.agreement_signed_date = payload.agreement_signed_date
    if payload.agreement_expiration_date is not None:
        ref.agreement_expiration_date = payload.agreement_expiration_date

    if payload.referral_status is not None:
        if payload.referral_status not in REFERRAL_STATUSES:
            raise HTTPException(status_code=400, detail="Invalid referral_status")
        if payload.referral_status in ("dead", "cancelled"):
            reason = payload.status_reason or ref.status_reason
            if not (reason and reason.strip()):
                raise HTTPException(
                    status_code=400,
                    detail="A reason is required when marking a referral dead or cancelled",
                )
            ref.status_reason = reason.strip()
        elif payload.status_reason is not None:
            ref.status_reason = payload.status_reason

        if payload.referral_status != ref.referral_status:
            changes.append(f"Referral Status: {ref.referral_status} -> {payload.referral_status}")
            ref.referral_status = payload.referral_status

    if changes:
        log_activity(
            db,
            ref.id,
            current_user.id,
            "status_changed",
            "; ".join(changes),
        )
    db.commit()
    db.refresh(ref)
    return _to_referral_out(ref)


@router.delete("/{referral_id}", response_model=MessageResponse)
def delete_referral(
    referral_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "manager")),
):
    ref = db.query(Referral).filter(Referral.id == referral_id).first()
    if not ref:
        raise HTTPException(status_code=404, detail="Referral not found")
    code = ref.referral_code
    db.delete(ref)
    db.commit()
    return MessageResponse(message=f"Referral {code} deleted")


@router.get("/{referral_id}/notes", response_model=List[ReferralNoteOut])
def list_notes(
    referral_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    notes = (
        db.query(ReferralNote)
        .options(joinedload(ReferralNote.user))
        .filter(ReferralNote.referral_id == referral_id)
        .order_by(ReferralNote.created_at.desc())
        .all()
    )
    res = []
    for n in notes:
        out = ReferralNoteOut.model_validate(n)
        out.user_name = n.user.full_name if n.user else "System"
        res.append(out)
    return res


@router.post("/{referral_id}/notes", response_model=ReferralNoteOut, status_code=status.HTTP_201_CREATED)
def add_note(
    referral_id: int,
    payload: ReferralNoteCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ref = db.query(Referral).filter(Referral.id == referral_id).first()
    if not ref:
        raise HTTPException(status_code=404, detail="Referral not found")
    note = ReferralNote(
        referral_id=referral_id,
        user_id=current_user.id,
        content=payload.content.strip(),
    )
    ref.last_contact_date = datetime.now(timezone.utc)
    db.add(note)
    log_activity(db, referral_id, current_user.id, "note_added", "Added internal note")
    db.commit()
    db.refresh(note)
    out = ReferralNoteOut.model_validate(note)
    out.user_name = current_user.full_name
    return out


@router.get("/{referral_id}/activities", response_model=List[ReferralActivityOut])
def list_activities(
    referral_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    acts = (
        db.query(ReferralActivity)
        .options(joinedload(ReferralActivity.user))
        .filter(ReferralActivity.referral_id == referral_id)
        .order_by(ReferralActivity.created_at.desc())
        .all()
    )
    res = []
    for a in acts:
        out = ReferralActivityOut.model_validate(a)
        out.user_name = a.user.full_name if a.user else "System"
        res.append(out)
    return res
