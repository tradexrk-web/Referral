from datetime import date, datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.core.deps import get_current_user
from app.database.session import get_db
from app.models import NotificationLog, Referral, ReferralTask, User
from app.schemas.automation import NotificationOut, TaskCreate, TaskOut
from app.schemas.common import MessageResponse
from app.services.automation_service import run_reminder_checks
from app.services.referral_service import log_activity

router = APIRouter(tags=["Tasks & Notifications"])


def _enrich_task(t: ReferralTask) -> TaskOut:
    out = TaskOut.model_validate(t)
    if t.referral:
        out.referral_code = t.referral.referral_code
        out.client_full_name = t.referral.client_full_name
        if t.referral.outside_agent:
            out.outside_agent_name = t.referral.outside_agent.full_name
    return out


@router.get("/tasks", response_model=List[TaskOut])
def list_tasks(
    bucket: Optional[str] = Query(default=None, pattern="^(due_today|overdue|upcoming|completed)$"),
    referral_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(ReferralTask).options(
        joinedload(ReferralTask.referral).joinedload(Referral.outside_agent)
    )
    if referral_id:
        q = q.filter(ReferralTask.referral_id == referral_id)

    today = date.today()
    if bucket == "completed":
        q = q.filter(ReferralTask.status == "completed")
    elif bucket == "due_today":
        q = q.filter(ReferralTask.status == "pending", ReferralTask.due_date == today)
    elif bucket == "overdue":
        q = q.filter(ReferralTask.status == "pending", ReferralTask.due_date < today)
    elif bucket == "upcoming":
        q = q.filter(ReferralTask.status == "pending", ReferralTask.due_date > today)

    tasks = q.order_by(ReferralTask.due_date.asc(), ReferralTask.created_at.desc()).all()
    return [_enrich_task(t) for t in tasks]


@router.post("/tasks", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
def create_task(
    payload: TaskCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ref = db.query(Referral).filter(Referral.id == payload.referral_id).first()
    if not ref:
        raise HTTPException(status_code=404, detail="Referral not found")
    t = ReferralTask(
        referral_id=payload.referral_id,
        title=payload.title.strip(),
        description=payload.description,
        task_type="manual",
        due_date=payload.due_date,
        status="pending",
        assigned_user_id=payload.assigned_user_id or current_user.id,
    )
    db.add(t)
    db.commit()
    db.refresh(t)
    return _enrich_task(t)


@router.patch("/tasks/{task_id}/complete", response_model=TaskOut)
def complete_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    t = (
        db.query(ReferralTask)
        .options(joinedload(ReferralTask.referral).joinedload(Referral.outside_agent))
        .filter(ReferralTask.id == task_id)
        .first()
    )
    if not t:
        raise HTTPException(status_code=404, detail="Task not found")
    t.status = "completed"
    t.completed_at = datetime.now(timezone.utc)
    t.completed_by_id = current_user.id
    if t.referral:
        t.referral.last_contact_date = datetime.now(timezone.utc)
        log_activity(
            db,
            t.referral_id,
            current_user.id,
            "followup_completed",
            f"Completed follow-up task: {t.title}",
        )
    db.commit()
    db.refresh(t)
    return _enrich_task(t)


@router.post("/tasks/run-reminders")
def trigger_reminders(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return run_reminder_checks(db)


@router.get("/notifications", response_model=List[NotificationOut])
def list_notifications(
    unread_only: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(NotificationLog).filter(NotificationLog.channel == "in_app")
    if unread_only:
        q = q.filter(NotificationLog.is_read.is_(False))
    return q.order_by(NotificationLog.created_at.desc()).limit(30).all()


@router.patch("/notifications/{notification_id}/read", response_model=MessageResponse)
def mark_notification_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    n = db.query(NotificationLog).filter(NotificationLog.id == notification_id).first()
    if n:
        n.is_read = True
        n.status = "read"
        db.commit()
    return MessageResponse(message="Notification marked as read")
