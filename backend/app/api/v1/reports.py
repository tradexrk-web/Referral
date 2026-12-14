from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session, joinedload

from app.core.deps import get_current_user
from app.database.session import get_db
from app.models import OutsideAgent, Referral, ReferralCommission, User
from app.schemas.report import ReportFilterRequest
from app.services.pdf_service import (
    generate_commissions_pdf,
    generate_individual_referral_pdf,
    generate_referrals_summary_pdf,
)

router = APIRouter(prefix="/reports", tags=["Reports"])


def _query_filtered_referrals(db: Session, f: ReportFilterRequest, forced_direction: Optional[str] = None):
    q = (
        db.query(Referral)
        .options(
            joinedload(Referral.outside_agent),
            joinedload(Referral.assigned_user),
            joinedload(Referral.commission),
        )
        .filter(Referral.is_draft.is_(False))
    )
    direction = forced_direction or f.direction
    if direction in ("inbound", "outbound"):
        q = q.filter(Referral.direction == direction)
    if f.date_from:
        q = q.filter(Referral.referral_date >= f.date_from)
    if f.date_to:
        q = q.filter(Referral.referral_date <= f.date_to)
    if f.referral_status:
        q = q.filter(Referral.referral_status == f.referral_status)
    if f.agreement_status:
        q = q.filter(Referral.agreement_status == f.agreement_status)
    if f.outside_agent_id:
        q = q.filter(Referral.outside_agent_id == f.outside_agent_id)
    if f.assigned_user_id:
        q = q.filter(Referral.assigned_user_id == f.assigned_user_id)
    if f.brokerage_name:
        q = q.join(OutsideAgent).filter(OutsideAgent.brokerage_name.ilike(f"%{f.brokerage_name.strip()}%"))
    return q.order_by(Referral.referral_date.desc()).all()


def _period_label(f: ReportFilterRequest) -> str:
    if f.date_from and f.date_to:
        return f"{f.date_from.isoformat()} to {f.date_to.isoformat()}"
    if f.date_from:
        return f"From {f.date_from.isoformat()}"
    if f.date_to:
        return f"Through {f.date_to.isoformat()}"
    return "All Dates"


def _pdf_response(pdf_bytes: bytes, filename: str, inline: bool = False) -> Response:
    disp = "inline" if inline else "attachment"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'{disp}; filename="{filename}"'},
    )


@router.post("/referrals/pdf")
def export_complete_referrals_pdf(
    filters: ReportFilterRequest,
    inline: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    refs = _query_filtered_referrals(db, filters)
    pdf_bytes = generate_referrals_summary_pdf(
        db, refs, "Complete Referral Summary Report", _period_label(filters)
    )
    return _pdf_response(pdf_bytes, "complete-referral-report.pdf", inline)


@router.post("/inbound/pdf")
def export_inbound_referrals_pdf(
    filters: ReportFilterRequest,
    inline: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    refs = _query_filtered_referrals(db, filters, forced_direction="inbound")
    pdf_bytes = generate_referrals_summary_pdf(
        db, refs, "Inbound Referrals Report", _period_label(filters)
    )
    return _pdf_response(pdf_bytes, "inbound-referrals-report.pdf", inline)


@router.post("/outbound/pdf")
def export_outbound_referrals_pdf(
    filters: ReportFilterRequest,
    inline: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    refs = _query_filtered_referrals(db, filters, forced_direction="outbound")
    pdf_bytes = generate_referrals_summary_pdf(
        db, refs, "Outbound Referrals Report", _period_label(filters)
    )
    return _pdf_response(pdf_bytes, "outbound-referrals-report.pdf", inline)


@router.get("/referrals/{referral_id}/pdf")
def export_individual_referral_pdf(
    referral_id: int,
    include_documents: bool = Query(default=True),
    inline: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ref = (
        db.query(Referral)
        .options(
            joinedload(Referral.outside_agent),
            joinedload(Referral.assigned_user),
            joinedload(Referral.commission),
        )
        .filter(Referral.id == referral_id)
        .first()
    )
    if not ref:
        raise HTTPException(status_code=404, detail="Referral not found")
    pdf_bytes = generate_individual_referral_pdf(db, ref, include_documents_list=include_documents)
    return _pdf_response(pdf_bytes, f"{ref.referral_code}-report.pdf", inline)


@router.post("/commissions/pdf")
def export_commissions_pdf(
    filters: ReportFilterRequest,
    inline: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(ReferralCommission).options(
        joinedload(ReferralCommission.payments),
        joinedload(ReferralCommission.referral).joinedload(Referral.outside_agent),
    )
    if filters.direction in ("inbound", "outbound"):
        q = q.join(Referral).filter(Referral.direction == filters.direction)
    comms = q.order_by(ReferralCommission.updated_at.desc()).all()
    pdf_bytes = generate_commissions_pdf(db, comms, _period_label(filters))
    return _pdf_response(pdf_bytes, "referral-commissions-report.pdf", inline)
