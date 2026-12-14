from collections import defaultdict
from datetime import date, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session, joinedload

from app.core.deps import get_current_user
from app.database.session import get_db
from app.models import Referral, ReferralCommission, User

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


def _resolve_date_range(period: Optional[str], date_from: Optional[date], date_to: Optional[date]):
    today = date.today()
    if period == "today":
        return today, today
    if period == "7d":
        return today - timedelta(days=7), today
    if period == "30d":
        return today - timedelta(days=30), today
    if period == "this_month":
        return today.replace(day=1), today
    if period == "this_quarter":
        q_month = ((today.month - 1) // 3) * 3 + 1
        return today.replace(month=q_month, day=1), today
    if period == "this_year":
        return today.replace(month=1, day=1), today
    return date_from, date_to


def _base_query(db: Session, period: Optional[str], date_from: Optional[date], date_to: Optional[date], direction: Optional[str]):
    q = db.query(Referral).filter(Referral.is_draft.is_(False))
    start, end = _resolve_date_range(period, date_from, date_to)
    if start:
        q = q.filter(Referral.referral_date >= start)
    if end:
        q = q.filter(Referral.referral_date <= end)
    if direction in ("inbound", "outbound"):
        q = q.filter(Referral.direction == direction)
    return q


@router.get("/summary")
def get_dashboard_summary(
    period: Optional[str] = Query(default=None),
    date_from: Optional[date] = Query(default=None),
    date_to: Optional[date] = Query(default=None),
    direction: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    refs = _base_query(db, period, date_from, date_to, direction).all()

    return {
        "total_referrals": len(refs),
        "inbound_referrals": sum(1 for r in refs if r.direction == "inbound"),
        "outbound_referrals": sum(1 for r in refs if r.direction == "outbound"),
        "agreement_pending": sum(
            1 for r in refs if r.agreement_status in ("not_sent", "draft", "sent_awaiting_signature", "partially_signed")
        ),
        "agreement_signed": sum(1 for r in refs if r.agreement_status == "fully_signed"),
        "active_referrals": sum(1 for r in refs if r.referral_status == "active"),
        "pending_referrals": sum(1 for r in refs if r.referral_status == "pending"),
        "under_contract": sum(1 for r in refs if r.referral_status == "under_contract"),
        "dead_referrals": sum(1 for r in refs if r.referral_status in ("dead", "cancelled")),
        "closed_referrals": sum(1 for r in refs if r.referral_status == "closed"),
    }


@router.get("/charts")
def get_dashboard_charts(
    period: Optional[str] = Query(default=None),
    date_from: Optional[date] = Query(default=None),
    date_to: Optional[date] = Query(default=None),
    direction: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    refs = (
        _base_query(db, period, date_from, date_to, direction)
        .options(joinedload(Referral.commission).joinedload(ReferralCommission.payments))
        .all()
    )

    # 1. Inbound vs Outbound
    direction_comparison = [
        {"name": "Inbound", "count": sum(1 for r in refs if r.direction == "inbound")},
        {"name": "Outbound", "count": sum(1 for r in refs if r.direction == "outbound")},
    ]

    # 2. Referral Status Distribution
    status_counts = defaultdict(int)
    for r in refs:
        status_counts[r.referral_status] += 1
    status_distribution = [
        {"status": k.replace("_", " ").title(), "raw_status": k, "count": v}
        for k, v in status_counts.items()
    ]

    # 3. Monthly Creation Trend
    monthly = defaultdict(lambda: {"inbound": 0, "outbound": 0, "total": 0})
    for r in refs:
        ym = r.referral_date.strftime("%Y-%m")
        monthly[ym][r.direction] += 1
        monthly[ym]["total"] += 1
    monthly_trend = [{"month": m, **monthly[m]} for m in sorted(monthly.keys())]

    # 4. Referral Conversion Rate (Monthly & Overall)
    total = len(refs)
    closed = sum(1 for r in refs if r.referral_status == "closed")
    under_contract = sum(1 for r in refs if r.referral_status == "under_contract")
    conversion_rate = round((closed / total) * 100, 1) if total > 0 else 0.0
    pipeline_conversion = [
        {"stage": "Total", "count": total},
        {"stage": "Signed Agreement", "count": sum(1 for r in refs if r.agreement_status == "fully_signed")},
        {"stage": "Active / Contract", "count": sum(1 for r in refs if r.referral_status in ("active", "under_contract"))},
        {"stage": "Closed", "count": closed},
    ]

    # 5. Commission Overview
    expected_total = 0.0
    actual_total = 0.0
    received_total = 0.0
    for r in refs:
        expected_total += r.estimated_referral_fee or 0.0
        if r.commission:
            if r.commission.actual_referral_fee is not None:
                actual_total += r.commission.actual_referral_fee
            received_total += sum(p.amount for p in r.commission.payments)
    outstanding_total = max(0.0, (actual_total if actual_total > 0 else expected_total) - received_total)

    commission_overview = [
        {"category": "Expected", "amount": round(expected_total, 2)},
        {"category": "Actual", "amount": round(actual_total, 2)},
        {"category": "Paid/Received", "amount": round(received_total, 2)},
        {"category": "Outstanding", "amount": round(outstanding_total, 2)},
    ]

    return {
        "direction_comparison": direction_comparison,
        "status_distribution": status_distribution,
        "monthly_trend": monthly_trend,
        "conversion_rate": conversion_rate,
        "under_contract_count": under_contract,
        "pipeline_conversion": pipeline_conversion,
        "commission_overview": commission_overview,
    }


@router.get("/recent-referrals")
def get_recent_referrals(
    limit: int = Query(default=10, ge=1, le=50),
    direction: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = (
        db.query(Referral)
        .options(joinedload(Referral.outside_agent))
        .filter(Referral.is_draft.is_(False))
    )
    if direction in ("inbound", "outbound"):
        q = q.filter(Referral.direction == direction)
    refs = q.order_by(Referral.created_at.desc()).limit(limit).all()

    return [
        {
            "id": r.id,
            "referral_code": r.referral_code,
            "client_full_name": r.client_full_name,
            "outside_agent_name": r.outside_agent.full_name if r.outside_agent else "-",
            "brokerage_name": r.outside_agent.brokerage_name if r.outside_agent else "-",
            "direction": r.direction,
            "agreement_status": r.agreement_status,
            "referral_status": r.referral_status,
            "created_at": r.created_at,
        }
        for r in refs
    ]


@router.get("/pending-agreements")
def get_pending_agreements(
    direction: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    today = date.today()
    q = (
        db.query(Referral)
        .options(joinedload(Referral.outside_agent))
        .filter(
            Referral.is_draft.is_(False),
            Referral.agreement_status.in_(["not_sent", "draft", "sent_awaiting_signature", "partially_signed"]),
            Referral.referral_status.notin_(["dead", "cancelled", "closed"]),
        )
    )
    if direction in ("inbound", "outbound"):
        q = q.filter(Referral.direction == direction)
    refs = q.order_by(Referral.referral_date.asc()).limit(15).all()

    results = []
    for r in refs:
        ref_dt = r.agreement_sent_date or r.referral_date
        days_pending = max(0, (today - ref_dt).days) if ref_dt else 0
        results.append({
            "id": r.id,
            "referral_code": r.referral_code,
            "agent_name": r.outside_agent.full_name if r.outside_agent else "-",
            "client_name": r.client_full_name,
            "direction": r.direction,
            "agreement_status": r.agreement_status,
            "agreement_sent_date": r.agreement_sent_date,
            "days_pending": days_pending,
        })
    return results


@router.get("/followup-required")
def get_followup_required(
    direction: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = (
        db.query(Referral)
        .options(joinedload(Referral.outside_agent))
        .filter(
            Referral.is_draft.is_(False),
            Referral.next_followup_date.isnot(None),
            Referral.referral_status.notin_(["closed", "dead", "cancelled"]),
        )
    )
    if direction in ("inbound", "outbound"):
        q = q.filter(Referral.direction == direction)
    refs = q.order_by(Referral.next_followup_date.asc()).limit(15).all()

    return [
        {
            "id": r.id,
            "referral_code": r.referral_code,
            "client_name": r.client_full_name,
            "outside_agent_name": r.outside_agent.full_name if r.outside_agent else "-",
            "last_contact_date": r.last_contact_date,
            "next_followup_date": r.next_followup_date,
            "referral_status": r.referral_status,
        }
        for r in refs
    ]
