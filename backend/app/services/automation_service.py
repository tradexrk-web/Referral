from datetime import date, datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.models import NotificationLog, Referral, ReferralCommission, ReferralTask
from app.services.referral_service import get_all_settings_dict


def _create_task_if_new(
    db: Session,
    referral_id: int,
    title: str,
    description: str,
    task_type: str,
    due_date: date,
    assigned_user_id: int | None,
    dedupe_key: str,
) -> bool:
    exists = db.query(ReferralTask).filter(ReferralTask.dedupe_key == dedupe_key).first()
    if exists:
        return False
    db.add(
        ReferralTask(
            referral_id=referral_id,
            title=title,
            description=description,
            task_type=task_type,
            due_date=due_date,
            status="pending",
            assigned_user_id=assigned_user_id,
            dedupe_key=dedupe_key,
        )
    )
    db.add(
        NotificationLog(
            referral_id=referral_id,
            channel="in_app",
            event_type=task_type,
            message=title,
            status="unread",
            is_read=False,
        )
    )
    return True


def run_reminder_checks(db: Session) -> dict:
    s = get_all_settings_dict(db)
    today = date.today()
    now_utc = datetime.now(timezone.utc)
    created = 0

    referrals = (
        db.query(Referral)
        .filter(Referral.referral_status.notin_(["closed", "dead", "cancelled"]))
        .all()
    )

    for ref in referrals:
        # 1 & 2: Agreement awaiting signature for 2 days / 5 days
        if ref.agreement_status == "sent_awaiting_signature" and ref.agreement_sent_date:
            days_pending = (today - ref.agreement_sent_date).days
            if days_pending >= 2 and s.get("reminder_agreement_2d_enabled", "true") == "true":
                if _create_task_if_new(
                    db,
                    ref.id,
                    f"Agreement awaiting signature (2+ days): {ref.referral_code}",
                    f"Agreement for {ref.client_full_name} has been awaiting signature for {days_pending} days.",
                    "auto_agreement_2d",
                    today,
                    ref.assigned_user_id,
                    f"agr_2d_{ref.id}_{ref.agreement_sent_date.isoformat()}",
                ):
                    created += 1
            if days_pending >= 5 and s.get("reminder_agreement_5d_enabled", "true") == "true":
                if _create_task_if_new(
                    db,
                    ref.id,
                    f"Urgent: Agreement awaiting signature (5+ days): {ref.referral_code}",
                    f"Agreement for {ref.client_full_name} has been unsigned for {days_pending} days.",
                    "auto_agreement_5d",
                    today,
                    ref.assigned_user_id,
                    f"agr_5d_{ref.id}_{ref.agreement_sent_date.isoformat()}",
                ):
                    created += 1

        # 3: Referral without activity for 7 days
        if s.get("reminder_inactive_7d_enabled", "true") == "true":
            updated_at = ref.updated_at
            if updated_at.tzinfo is None:
                updated_at = updated_at.replace(tzinfo=timezone.utc)
            inactive_days = (now_utc - updated_at).days
            if inactive_days >= 7:
                week_bucket = today.strftime("%Y-W%W")
                if _create_task_if_new(
                    db,
                    ref.id,
                    f"No activity for 7+ days: {ref.referral_code}",
                    f"Referral for {ref.client_full_name} has had no updates for {inactive_days} days.",
                    "auto_inactive_7d",
                    today,
                    ref.assigned_user_id,
                    f"inactive_7d_{ref.id}_{week_bucket}",
                ):
                    created += 1

        # 4: Upcoming closing in 7 days
        if s.get("reminder_closing_7d_enabled", "true") == "true" and ref.expected_closing_date:
            days_to_close = (ref.expected_closing_date - today).days
            if 0 <= days_to_close <= 7:
                if _create_task_if_new(
                    db,
                    ref.id,
                    f"Upcoming closing in {days_to_close}d: {ref.referral_code}",
                    f"Expected closing on {ref.expected_closing_date.isoformat()} for {ref.client_full_name}.",
                    "auto_closing_7d",
                    ref.expected_closing_date,
                    ref.assigned_user_id,
                    f"closing_7d_{ref.id}_{ref.expected_closing_date.isoformat()}",
                ):
                    created += 1

        # 5: Pending referral follow-up
        if s.get("reminder_followup_enabled", "true") == "true" and ref.next_followup_date:
            if ref.next_followup_date <= today:
                if _create_task_if_new(
                    db,
                    ref.id,
                    f"Follow-up due: {ref.referral_code} ({ref.client_full_name})",
                    ref.followup_notes or "Scheduled referral follow-up is due.",
                    "auto_followup",
                    ref.next_followup_date,
                    ref.assigned_user_id,
                    f"followup_{ref.id}_{ref.next_followup_date.isoformat()}",
                ):
                    created += 1

    # 6 & 7: Outstanding & Overdue Commission Payments
    if s.get("reminder_commission_enabled", "true") == "true":
        comms = (
            db.query(ReferralCommission)
            .filter(ReferralCommission.payment_status.in_(["pending", "partially_paid", "overdue"]))
            .all()
        )
        for comm in comms:
            ref = comm.referral
            if not ref:
                continue
            if comm.payment_due_date and comm.payment_due_date < today:
                if comm.payment_status != "overdue":
                    comm.payment_status = "overdue"
                if _create_task_if_new(
                    db,
                    ref.id,
                    f"Overdue commission payment: {ref.referral_code}",
                    f"Commission payment was due on {comm.payment_due_date.isoformat()}.",
                    "auto_commission_overdue",
                    today,
                    ref.assigned_user_id,
                    f"comm_overdue_{comm.id}_{today.strftime('%Y-%m')}",
                ):
                    created += 1
            elif comm.payment_status in ("pending", "partially_paid"):
                if _create_task_if_new(
                    db,
                    ref.id,
                    f"Outstanding commission payment: {ref.referral_code}",
                    "Commission payment is pending settlement.",
                    "auto_commission_due",
                    comm.payment_due_date or (today + timedelta(days=3)),
                    ref.assigned_user_id,
                    f"comm_due_{comm.id}_{today.strftime('%Y-%m')}",
                ):
                    created += 1

    db.commit()
    return {"tasks_created": created, "checked_at": now_utc.isoformat()}
