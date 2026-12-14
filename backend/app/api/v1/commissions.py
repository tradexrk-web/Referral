from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.core.deps import get_current_user
from app.database.session import get_db
from app.models import Referral, ReferralCommission, ReferralPayment, User
from app.schemas.commission import CommissionOut, CommissionUpsert, PaymentCreate, PaymentOut
from app.schemas.common import MessageResponse
from app.services.referral_service import calculate_commission_amounts, log_activity

router = APIRouter(tags=["Commissions"])


def _enrich_commission(c: ReferralCommission) -> CommissionOut:
    total_paid = round(sum(p.amount for p in c.payments), 2)
    target_fee = c.actual_referral_fee if c.actual_referral_fee is not None else c.expected_referral_fee
    outstanding = round(max(0.0, (target_fee or 0.0) - total_paid), 2)
    ref = c.referral
    out = CommissionOut.model_validate(c)
    out.total_paid = total_paid
    out.outstanding_amount = outstanding
    if ref:
        out.referral_code = ref.referral_code
        out.client_full_name = ref.client_full_name
        out.direction = ref.direction
        if ref.outside_agent:
            out.outside_agent_name = ref.outside_agent.full_name
            out.brokerage_name = ref.outside_agent.brokerage_name
    return out


def _sync_payment_status(c: ReferralCommission) -> None:
    if c.payment_status == "waived":
        return
    total_paid = sum(p.amount for p in c.payments)
    target = c.actual_referral_fee if c.actual_referral_fee is not None else c.expected_referral_fee
    if target > 0 and total_paid >= target:
        c.payment_status = "paid"
        if not c.payment_received_date and c.payments:
            c.payment_received_date = max(p.payment_date for p in c.payments)
    elif total_paid > 0:
        c.payment_status = "partially_paid"
    elif c.payment_due_date and c.payment_due_date < date.today():
        c.payment_status = "overdue"


@router.get("/commissions/summary")
def get_commission_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    comms = (
        db.query(ReferralCommission)
        .options(joinedload(ReferralCommission.payments), joinedload(ReferralCommission.referral))
        .all()
    )
    expected_total = sum(c.expected_referral_fee or 0.0 for c in comms)
    actual_total = sum(c.actual_referral_fee or 0.0 for c in comms if c.actual_referral_fee is not None)
    received_total = sum(sum(p.amount for p in c.payments) for c in comms)
    outstanding_total = 0.0
    overdue_total = 0.0
    for c in comms:
        paid = sum(p.amount for p in c.payments)
        target = c.actual_referral_fee if c.actual_referral_fee is not None else c.expected_referral_fee
        rem = max(0.0, (target or 0.0) - paid)
        if c.payment_status != "waived":
            outstanding_total += rem
            if c.payment_status == "overdue" or (c.payment_due_date and c.payment_due_date < date.today() and rem > 0):
                overdue_total += rem

    return {
        "expected_commission": round(expected_total, 2),
        "actual_commission": round(actual_total, 2),
        "received": round(received_total, 2),
        "outstanding": round(outstanding_total, 2),
        "overdue": round(overdue_total, 2),
    }


@router.get("/commissions", response_model=List[CommissionOut])
def list_commissions(
    payment_status: Optional[str] = Query(default=None),
    direction: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(ReferralCommission).options(
        joinedload(ReferralCommission.payments),
        joinedload(ReferralCommission.referral).joinedload(Referral.outside_agent),
    )
    if payment_status:
        q = q.filter(ReferralCommission.payment_status == payment_status)
    if direction in ("inbound", "outbound"):
        q = q.join(Referral).filter(Referral.direction == direction)
    comms = q.order_by(ReferralCommission.updated_at.desc()).all()
    return [_enrich_commission(c) for c in comms]


@router.get("/referrals/{referral_id}/commissions", response_model=CommissionOut)
def get_referral_commission(
    referral_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    c = (
        db.query(ReferralCommission)
        .options(
            joinedload(ReferralCommission.payments),
            joinedload(ReferralCommission.referral).joinedload(Referral.outside_agent),
        )
        .filter(ReferralCommission.referral_id == referral_id)
        .first()
    )
    if not c:
        raise HTTPException(status_code=404, detail="Commission record not found")
    return _enrich_commission(c)


@router.post("/referrals/{referral_id}/commissions", response_model=CommissionOut)
def upsert_referral_commission(
    referral_id: int,
    payload: CommissionUpsert,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ref = db.query(Referral).filter(Referral.id == referral_id).first()
    if not ref:
        raise HTTPException(status_code=404, detail="Referral not found")

    c = (
        db.query(ReferralCommission)
        .options(joinedload(ReferralCommission.payments))
        .filter(ReferralCommission.referral_id == referral_id)
        .first()
    )
    if not c:
        c = ReferralCommission(
            referral_id=referral_id,
            direction_type="payable" if ref.direction == "inbound" else "receivable",
            expected_sales_price=ref.expected_sales_price,
            commission_percentage=ref.estimated_commission_rate,
            gross_commission=ref.estimated_gross_commission,
            referral_percentage=ref.referral_percentage,
            expected_referral_fee=ref.estimated_referral_fee,
        )
        db.add(c)
        db.flush()

    updates = payload.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(c, k, v)

    # Auto-calculate gross_commission & actual_referral_fee if actual_sales_price provided and not explicitly overridden
    price_for_calc = c.actual_sales_price if c.actual_sales_price is not None else c.expected_sales_price
    gross, fee = calculate_commission_amounts(price_for_calc, c.commission_percentage, c.referral_percentage)
    if "gross_commission" not in updates:
        c.gross_commission = gross
    if c.actual_sales_price is not None and "actual_referral_fee" not in updates:
        c.actual_referral_fee = fee

    _sync_payment_status(c)
    log_activity(db, referral_id, current_user.id, "commission_updated", "Updated commission & financial terms")
    db.commit()
    db.refresh(c)
    return _enrich_commission(c)


@router.post("/commissions/{commission_id}/payments", response_model=PaymentOut, status_code=status.HTTP_201_CREATED)
def add_payment(
    commission_id: int,
    payload: PaymentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    c = (
        db.query(ReferralCommission)
        .options(joinedload(ReferralCommission.payments))
        .filter(ReferralCommission.id == commission_id)
        .first()
    )
    if not c:
        raise HTTPException(status_code=404, detail="Commission record not found")

    p = ReferralPayment(
        commission_id=commission_id,
        amount=payload.amount,
        payment_date=payload.payment_date,
        payment_method=payload.payment_method,
        reference_number=payload.reference_number,
        notes=payload.notes,
        recorded_by_id=current_user.id,
    )
    db.add(p)
    db.flush()
    db.refresh(c)
    _sync_payment_status(c)
    log_activity(
        db,
        c.referral_id,
        current_user.id,
        "commission_updated",
        f"Recorded payment of ${payload.amount:,.2f}",
    )
    db.commit()
    db.refresh(p)
    return p


@router.delete("/payments/{payment_id}", response_model=MessageResponse)
def delete_payment(
    payment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    p = db.query(ReferralPayment).filter(ReferralPayment.id == payment_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Payment not found")
    comm = db.query(ReferralCommission).options(joinedload(ReferralCommission.payments)).filter(ReferralCommission.id == p.commission_id).first()
    db.delete(p)
    db.flush()
    if comm:
        db.refresh(comm)
        _sync_payment_status(comm)
    db.commit()
    return MessageResponse(message="Payment deleted")
