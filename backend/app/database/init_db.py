import argparse
from datetime import date, datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.database.session import Base, SessionLocal, engine
from app.models import (
    AppSetting,
    EmailTemplate,
    OutsideAgent,
    Referral,
    ReferralActivity,
    ReferralCommission,
    ReferralNote,
    ReferralPayment,
    ReferralTask,
    User,
)

DEFAULT_EMAIL_TEMPLATES = [
    {
        "slug": "initial-referral-introduction",
        "name": "Initial Referral Introduction",
        "subject": "Referral Introduction: {{client_name}} ({{referral_id}})",
        "body_html": (
            "<p>Dear {{agent_name}},</p>"
            "<p>Thank you for connecting with the <strong>Sandra Rathe Team</strong> regarding "
            "<strong>{{client_name}}</strong> (Referral ID: <strong>{{referral_id}}</strong>).</p>"
            "<p>We are pleased to confirm the referral terms at <strong>{{referral_percentage}}%</strong> "
            "dated {{referral_date}}. Please let us know if you need any additional details.</p>"
            "<p>Best regards,<br/>Sandra Rathe Team</p>"
        ),
    },
    {
        "slug": "referral-agreement-attached",
        "name": "Referral Agreement Attached",
        "subject": "Referral Agreement Attached — {{client_name}} ({{referral_id}})",
        "body_html": (
            "<p>Dear {{agent_name}},</p>"
            "<p>Please find attached the referral agreement for <strong>{{client_name}}</strong> "
            "with {{brokerage_name}} (Referral ID: <strong>{{referral_id}}</strong>, {{referral_percentage}}%).</p>"
            "<p>Kindly review, sign, and return a copy at your earliest convenience.</p>"
            "<p>Warm regards,<br/>Sandra Rathe Team</p>"
        ),
    },
    {
        "slug": "agreement-signature-reminder",
        "name": "Agreement Signature Reminder",
        "subject": "Friendly Reminder: Referral Agreement Signature ({{referral_id}})",
        "body_html": (
            "<p>Hi {{agent_name}},</p>"
            "<p>This is a friendly reminder regarding the referral agreement for <strong>{{client_name}}</strong> "
            "({{referral_id}}) sent on {{referral_date}}.</p>"
            "<p>Please let us know if you have any questions or if we can assist with getting it signed.</p>"
            "<p>Thank you,<br/>Sandra Rathe Team</p>"
        ),
    },
    {
        "slug": "followup-pending-agreement",
        "name": "Follow-up on Pending Agreement",
        "subject": "Follow-Up on Pending Referral Agreement — {{referral_id}}",
        "body_html": (
            "<p>Dear {{agent_name}},</p>"
            "<p>We are following up on the pending referral agreement for {{client_name}} "
            "(Referral ID: {{referral_id}}). Having the signed agreement on file ensures smooth coordination.</p>"
            "<p>Please reply with the signed document or let us know the status.</p>"
            "<p>Best regards,<br/>Sandra Rathe Team</p>"
        ),
    },
    {
        "slug": "client-introduction",
        "name": "Client Introduction",
        "subject": "Introducing {{client_name}} — {{property_address}}",
        "body_html": (
            "<p>Hi {{agent_name}},</p>"
            "<p>I would like to formally introduce our client, <strong>{{client_name}}</strong>, "
            "who is looking in the {{property_address}} area.</p>"
            "<p>For your records, this is tracked under Referral ID <strong>{{referral_id}}</strong>.</p>"
            "<p>Best regards,<br/>Sandra Rathe Team</p>"
        ),
    },
    {
        "slug": "referral-status-request",
        "name": "Referral Status Request",
        "subject": "Status Update Request: {{client_name}} ({{referral_id}})",
        "body_html": (
            "<p>Hi {{agent_name}},</p>"
            "<p>Hope you are doing well! Could you please share a brief update on how things are progressing "
            "with <strong>{{client_name}}</strong> ({{referral_id}})?</p>"
            "<p>Thank you,<br/>Sandra Rathe Team</p>"
        ),
    },
    {
        "slug": "under-contract-confirmation",
        "name": "Under Contract Confirmation",
        "subject": "Under Contract Confirmation — {{client_name}} ({{referral_id}})",
        "body_html": (
            "<p>Dear {{agent_name}},</p>"
            "<p>Congratulations! We are confirming that <strong>{{client_name}}</strong> ({{referral_id}}) "
            "at {{property_address}} is now Under Contract with an expected closing date of "
            "<strong>{{expected_closing_date}}</strong>.</p>"
            "<p>Best regards,<br/>Sandra Rathe Team</p>"
        ),
    },
    {
        "slug": "closing-confirmation",
        "name": "Closing Confirmation",
        "subject": "Closing Confirmation — {{client_name}} ({{referral_id}})",
        "body_html": (
            "<p>Dear {{agent_name}},</p>"
            "<p>Congratulations on the closing of <strong>{{client_name}}</strong> ({{referral_id}}) "
            "at {{property_address}}!</p>"
            "<p>Please let us know once the referral disbursement ({{referral_percentage}}%) is processed.</p>"
            "<p>Warm regards,<br/>Sandra Rathe Team</p>"
        ),
    },
    {
        "slug": "commission-followup",
        "name": "Commission Follow-up",
        "subject": "Referral Commission Follow-Up — {{referral_id}} ({{client_name}})",
        "body_html": (
            "<p>Dear {{agent_name}},</p>"
            "<p>We are following up regarding the referral commission for <strong>{{client_name}}</strong> "
            "(Referral ID: {{referral_id}}, {{referral_percentage}}%) with {{brokerage_name}}.</p>"
            "<p>Could you please provide an update on the disbursement status?</p>"
            "<p>Thank you,<br/>Sandra Rathe Team</p>"
        ),
    },
    {
        "slug": "general-followup",
        "name": "General Follow-up",
        "subject": "Checking In — {{client_name}} ({{referral_id}})",
        "body_html": (
            "<p>Hi {{agent_name}},</p>"
            "<p>Just checking in regarding referral <strong>{{referral_id}}</strong> for {{client_name}}. "
            "Please let us know if there is anything you need from our side.</p>"
            "<p>Best regards,<br/>Sandra Rathe Team</p>"
        ),
    },
]

DEFAULT_SETTINGS = {
    "company_name": ("Sandra Rathe Team", "string"),
    "company_tagline": ("South Florida Real Estate Referral Management", "string"),
    "company_phone": ("(954) 555-0100", "string"),
    "company_email": ("referrals@sandraratheteam.com", "string"),
    "company_address": ("Fort Lauderdale, FL", "string"),
    "company_logo_path": ("", "string"),
    "referral_id_prefix": ("REF", "string"),
    "timezone": ("America/New_York", "string"),
    "date_format": ("YYYY-MM-DD", "string"),
    "default_referral_percentage": ("25", "number"),
    "default_commission_rate": ("3.0", "number"),
    "reminder_agreement_2d_enabled": ("true", "boolean"),
    "reminder_agreement_5d_enabled": ("true", "boolean"),
    "reminder_inactive_7d_enabled": ("true", "boolean"),
    "reminder_closing_7d_enabled": ("true", "boolean"),
    "reminder_followup_enabled": ("true", "boolean"),
    "reminder_commission_enabled": ("true", "boolean"),
    "auto_email_reminders_enabled": ("false", "boolean"),
}


def init_core_data(db: Session) -> None:
    # 1. Initial Admin User
    admin = db.query(User).filter(User.email == settings.INITIAL_ADMIN_EMAIL).first()
    if not admin:
        admin = User(
            email=settings.INITIAL_ADMIN_EMAIL,
            full_name=settings.INITIAL_ADMIN_NAME,
            hashed_password=hash_password(settings.INITIAL_ADMIN_PASSWORD),
            role="admin",
            is_active=True,
        )
        db.add(admin)

    # 2. Default Email Templates
    for tpl in DEFAULT_EMAIL_TEMPLATES:
        existing = db.query(EmailTemplate).filter(EmailTemplate.slug == tpl["slug"]).first()
        if not existing:
            db.add(
                EmailTemplate(
                    slug=tpl["slug"],
                    name=tpl["name"],
                    subject=tpl["subject"],
                    body_html=tpl["body_html"],
                    is_system=True,
                )
            )

    # 3. Default App Settings
    for key, (val, vtype) in DEFAULT_SETTINGS.items():
        existing = db.query(AppSetting).filter(AppSetting.key == key).first()
        if not existing:
            db.add(AppSetting(key=key, value=val, value_type=vtype))

    db.commit()


def seed_demo_data(db: Session) -> dict:
    existing_demo = db.query(Referral).filter(Referral.is_demo.is_(True)).count()
    if existing_demo > 0:
        return {"message": "Demo data already exists", "referrals_created": 0}

    admin = db.query(User).filter(User.role == "admin").first()
    admin_id = admin.id if admin else None
    today = date.today()

    agents_data = [
        OutsideAgent(
            full_name="Marcus Vance",
            phone="(305) 555-0142",
            email="marcus.vance@coastalrealty.example",
            brokerage_name="Coastal Luxury Realty",
            city="Miami",
            state="FL",
            zip_code="33131",
            notes="Top Miami luxury condo specialist [DEMO]",
            is_demo=True,
        ),
        OutsideAgent(
            full_name="Elena Rostova",
            phone="(212) 555-0198",
            email="elena@metropolitanhomes.example",
            brokerage_name="Metropolitan Homes NY",
            city="New York",
            state="NY",
            zip_code="10022",
            notes="Relocation partner sending South Florida buyers [DEMO]",
            is_demo=True,
        ),
        OutsideAgent(
            full_name="David Sterling",
            phone="(561) 555-0177",
            email="dsterling@palmbeachbrokers.example",
            brokerage_name="Palm Beach Premier Brokers",
            city="Boca Raton",
            state="FL",
            zip_code="33432",
            notes="Active outbound partner in Palm Beach County [DEMO]",
            is_demo=True,
        ),
    ]
    db.add_all(agents_data)
    db.flush()

    year = today.year
    demo_referrals = [
        {
            "referral_code": f"REF-{year}-9001",
            "direction": "inbound",
            "referral_date": today - timedelta(days=25),
            "outside_agent_id": agents_data[1].id,
            "client_full_name": "Jonathan & Claire Mercer [DEMO]",
            "client_phone": "(917) 555-0123",
            "client_email": "mercer.family@example.com",
            "referral_type": "buyer",
            "property_address": "1400 S Ocean Blvd, Fort Lauderdale, FL",
            "target_city": "Fort Lauderdale",
            "target_state": "FL",
            "referral_percentage": 25.0,
            "expected_sales_price": 1250000.0,
            "estimated_commission_rate": 3.0,
            "expected_closing_date": today + timedelta(days=18),
            "agreement_status": "fully_signed",
            "referral_status": "under_contract",
            "agreement_sent_date": today - timedelta(days=24),
            "agreement_signed_date": today - timedelta(days=22),
            "next_followup_date": today + timedelta(days=2),
        },
        {
            "referral_code": f"REF-{year}-9002",
            "direction": "inbound",
            "referral_date": today - timedelta(days=6),
            "outside_agent_id": agents_data[0].id,
            "client_full_name": "Sophia Chen [DEMO]",
            "client_phone": "(305) 555-0188",
            "client_email": "sophia.chen@example.com",
            "referral_type": "buyer",
            "target_city": "Coral Gables",
            "target_state": "FL",
            "referral_percentage": 25.0,
            "expected_sales_price": 850000.0,
            "estimated_commission_rate": 3.0,
            "expected_closing_date": today + timedelta(days=45),
            "agreement_status": "sent_awaiting_signature",
            "referral_status": "pending",
            "agreement_sent_date": today - timedelta(days=5),
            "next_followup_date": today,
        },
        {
            "referral_code": f"REF-{year}-9003",
            "direction": "outbound",
            "referral_date": today - timedelta(days=40),
            "outside_agent_id": agents_data[2].id,
            "client_full_name": "Robert & Linda Hayes [DEMO]",
            "client_phone": "(561) 555-0144",
            "client_email": "hayes.rl@example.com",
            "referral_type": "seller",
            "property_address": "450 Royal Palm Way, Boca Raton, FL",
            "target_city": "Boca Raton",
            "target_state": "FL",
            "referral_percentage": 30.0,
            "expected_sales_price": 980000.0,
            "estimated_commission_rate": 3.0,
            "expected_closing_date": today - timedelta(days=5),
            "agreement_status": "fully_signed",
            "referral_status": "closed",
            "agreement_sent_date": today - timedelta(days=39),
            "agreement_signed_date": today - timedelta(days=37),
            "actual_sales_price": 965000.0,
        },
        {
            "referral_code": f"REF-{year}-9004",
            "direction": "outbound",
            "referral_date": today - timedelta(days=14),
            "outside_agent_id": agents_data[1].id,
            "client_full_name": "Victor Alvarez [DEMO]",
            "client_phone": "(954) 555-0199",
            "client_email": "valvarez@example.com",
            "referral_type": "buyer",
            "target_city": "New York",
            "target_state": "NY",
            "referral_percentage": 25.0,
            "expected_sales_price": 1100000.0,
            "estimated_commission_rate": 2.5,
            "agreement_status": "fully_signed",
            "referral_status": "dead",
            "status_reason": "Client postponed relocation until next year [DEMO]",
            "agreement_sent_date": today - timedelta(days=13),
            "agreement_signed_date": today - timedelta(days=11),
        },
    ]

    created_count = 0
    for item in demo_referrals:
        actual_price = item.pop("actual_sales_price", None)
        gross = round(item["expected_sales_price"] * (item["estimated_commission_rate"] / 100.0), 2)
        fee = round(gross * (item["referral_percentage"] / 100.0), 2)
        ref = Referral(
            **item,
            estimated_gross_commission=gross,
            estimated_referral_fee=fee,
            assigned_user_id=admin_id,
            created_by_id=admin_id,
            is_demo=True,
        )
        db.add(ref)
        db.flush()

        direction_type = "payable" if ref.direction == "inbound" else "receivable"
        actual_gross = (
            round(actual_price * (ref.estimated_commission_rate / 100.0), 2) if actual_price else gross
        )
        actual_fee = (
            round(actual_gross * (ref.referral_percentage / 100.0), 2) if actual_price else None
        )
        comm = ReferralCommission(
            referral_id=ref.id,
            direction_type=direction_type,
            expected_sales_price=ref.expected_sales_price,
            actual_sales_price=actual_price,
            commission_percentage=ref.estimated_commission_rate,
            gross_commission=actual_gross,
            referral_percentage=ref.referral_percentage,
            expected_referral_fee=fee,
            actual_referral_fee=actual_fee,
            payment_due_date=(today + timedelta(days=7)) if ref.referral_status == "closed" else None,
            payment_status="partially_paid" if ref.referral_status == "closed" else "not_due",
        )
        db.add(comm)
        db.flush()

        if ref.referral_status == "closed" and actual_fee:
            db.add(
                ReferralPayment(
                    commission_id=comm.id,
                    amount=round(actual_fee * 0.5, 2),
                    payment_date=today - timedelta(days=2),
                    payment_method="Wire Transfer",
                    reference_number="DEMO-WIRE-101",
                    notes="Initial 50% installment [DEMO]",
                    recorded_by_id=admin_id,
                )
            )

        db.add(
            ReferralActivity(
                referral_id=ref.id,
                user_id=admin_id,
                action_type="referral_created",
                description=f"Demo referral {ref.referral_code} created",
            )
        )
        db.add(
            ReferralNote(
                referral_id=ref.id,
                user_id=admin_id,
                content="Sample demo record created for testing.",
            )
        )
        if ref.next_followup_date:
            db.add(
                ReferralTask(
                    referral_id=ref.id,
                    title=f"Follow up on {ref.client_full_name}",
                    task_type="manual",
                    due_date=ref.next_followup_date,
                    status="pending",
                    assigned_user_id=admin_id,
                )
            )
        created_count += 1

    db.commit()
    return {"message": "Demo data seeded successfully", "referrals_created": created_count}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Initialize Sandra Rathe Referral CRM database")
    parser.add_argument("--demo", action="store_true", help="Also seed clearly-marked demo data")
    args = parser.parse_args()

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        init_core_data(db)
        print("Core database initialization complete.")
        if args.demo:
            res = seed_demo_data(db)
            print(res)
    finally:
        db.close()
