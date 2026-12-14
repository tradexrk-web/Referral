from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.database.session import get_db
from app.models import OutsideAgent, Referral, User
from app.schemas.agent import OutsideAgentCreate, OutsideAgentOut, OutsideAgentUpdate
from app.schemas.referral import ReferralOut

router = APIRouter(prefix="/agents", tags=["Outside Agents"])


def _enrich_agent(agent: OutsideAgent, db: Session) -> OutsideAgentOut:
    refs = db.query(Referral).filter(Referral.outside_agent_id == agent.id).all()
    out = OutsideAgentOut.model_validate(agent)
    out.inbound_count = sum(1 for r in refs if r.direction == "inbound")
    out.outbound_count = sum(1 for r in refs if r.direction == "outbound")
    out.active_count = sum(1 for r in refs if r.referral_status in ("active", "under_contract"))
    out.closed_count = sum(1 for r in refs if r.referral_status == "closed")
    out.dead_count = sum(1 for r in refs if r.referral_status in ("dead", "cancelled"))
    return out


@router.get("", response_model=List[OutsideAgentOut])
def list_agents(
    search: Optional[str] = Query(default=None),
    brokerage: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(OutsideAgent)
    if search:
        like = f"%{search.strip()}%"
        q = q.filter(
            or_(
                OutsideAgent.full_name.ilike(like),
                OutsideAgent.email.ilike(like),
                OutsideAgent.brokerage_name.ilike(like),
                OutsideAgent.city.ilike(like),
            )
        )
    if brokerage:
        q = q.filter(OutsideAgent.brokerage_name.ilike(f"%{brokerage.strip()}%"))
    agents = q.order_by(OutsideAgent.full_name.asc()).all()
    return [_enrich_agent(a, db) for a in agents]


@router.post("", response_model=OutsideAgentOut, status_code=status.HTTP_201_CREATED)
def create_agent(
    payload: OutsideAgentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Prevent duplicate agent by email if email is provided
    if payload.email:
        existing = (
            db.query(OutsideAgent)
            .filter(OutsideAgent.email.ilike(payload.email.strip()))
            .first()
        )
        if existing:
            raise HTTPException(
                status_code=409,
                detail=f"An outside agent with email {payload.email} already exists (ID {existing.id})",
            )

    agent = OutsideAgent(**payload.model_dump())
    db.add(agent)
    db.commit()
    db.refresh(agent)
    return _enrich_agent(agent, db)


@router.get("/{agent_id}")
def get_agent_detail(
    agent_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    agent = db.query(OutsideAgent).filter(OutsideAgent.id == agent_id).first()
    if not agent:
        raise HTTPException(status_code=404, detail="Outside agent not found")
    refs = (
        db.query(Referral)
        .filter(Referral.outside_agent_id == agent.id)
        .order_by(Referral.referral_date.desc())
        .all()
    )
    return {
        "agent": _enrich_agent(agent, db),
        "referrals": [ReferralOut.model_validate(r) for r in refs],
    }


@router.put("/{agent_id}", response_model=OutsideAgentOut)
def update_agent(
    agent_id: int,
    payload: OutsideAgentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    agent = db.query(OutsideAgent).filter(OutsideAgent.id == agent_id).first()
    if not agent:
        raise HTTPException(status_code=404, detail="Outside agent not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(agent, k, v)
    db.commit()
    db.refresh(agent)
    return _enrich_agent(agent, db)
