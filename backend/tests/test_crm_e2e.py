from datetime import date, timedelta
from pathlib import Path
import tempfile

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.core.config import settings
from app.database.init_db import init_core_data
from app.database.session import Base, get_db
from app.main import app


@pytest.fixture(scope="module")
def client():
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir)
        db_url = f"sqlite:///{(tmp_path / 'test_crm.db').as_posix()}"
        test_engine = create_engine(db_url, connect_args={"check_same_thread": False})

        @event.listens_for(test_engine, "connect")
        def _fk(conn, _rec):
            cur = conn.cursor()
            cur.execute("PRAGMA foreign_keys=ON")
            cur.close()

        TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
        Base.metadata.create_all(bind=test_engine)

        db = TestingSessionLocal()
        init_core_data(db)
        db.close()

        settings.UPLOAD_DIR = str(tmp_path / "uploads")

        def override_get_db():
            s = TestingSessionLocal()
            try:
                yield s
            finally:
                s.close()

        app.dependency_overrides[get_db] = override_get_db
        with TestClient(app) as c:
            yield c
        app.dependency_overrides.clear()
        test_engine.dispose()


def _auth_headers(client: TestClient) -> dict:
    resp = client.post(
        "/api/v1/auth/login",
        json={
            "email": settings.INITIAL_ADMIN_EMAIL,
            "password": settings.INITIAL_ADMIN_PASSWORD,
        },
    )
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_unauthenticated_blocked(client: TestClient):
    resp = client.get("/api/v1/referrals")
    assert resp.status_code == 401


def test_scenario_1_inbound_lifecycle_and_dashboard(client: TestClient):
    headers = _auth_headers(client)

    # Create inbound referral with inline new outside agent
    r = client.post(
        "/api/v1/referrals",
        headers=headers,
        json={
            "direction": "inbound",
            "referral_date": date.today().isoformat(),
            "new_agent": {
                "full_name": "Alice Agent",
                "email": "alice@example.com",
                "brokerage_name": "Sunrise Realty",
            },
            "client_full_name": "John Buyer",
            "referral_type": "buyer",
            "referral_percentage": 25.0,
            "expected_sales_price": 600000.0,
            "estimated_commission_rate": 3.0,
        },
    )
    assert r.status_code == 201, r.text
    ref = r.json()
    ref_id = ref["id"]
    assert ref["referral_code"].startswith("REF-")
    assert ref["estimated_gross_commission"] == 18000.0
    assert ref["estimated_referral_fee"] == 4500.0

    # Upload agreement PDF
    pdf_bytes = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF"
    up = client.post(
        f"/api/v1/referrals/{ref_id}/documents",
        headers=headers,
        files={"file": ("agreement.pdf", pdf_bytes, "application/pdf")},
        data={"category": "referral_agreement", "is_signed": "false"},
    )
    assert up.status_code == 201, up.text
    doc_id = up.json()["id"]

    # Download document with auth
    dl = client.get(f"/api/v1/documents/{doc_id}/download", headers=headers)
    assert dl.status_code == 200
    assert dl.content.startswith(b"%PDF")

    # Save email draft (and verify real SMTP fails cleanly when unconfigured)
    draft = client.post(
        f"/api/v1/referrals/{ref_id}/emails/send",
        headers=headers,
        json={
            "to": "alice@example.com",
            "subject": "Agreement for {{client_name}}",
            "body_html": "<p>Hello {{agent_name}}</p>",
            "attachment_document_ids": [doc_id],
            "save_as_draft": True,
        },
    )
    assert draft.status_code == 200
    assert draft.json()["delivery_status"] == "draft"
    assert "John Buyer" in draft.json()["subject"]

    # Attempting real send without SMTP must NOT simulate success
    fail_send = client.post(
        f"/api/v1/referrals/{ref_id}/emails/send",
        headers=headers,
        json={
            "to": "alice@example.com",
            "subject": "Test",
            "body_html": "<p>Test</p>",
            "save_as_draft": False,
        },
    )
    assert fail_send.status_code == 400

    # Update agreement to fully_signed (must NOT auto-mark referral active)
    p1 = client.patch(
        f"/api/v1/referrals/{ref_id}/status",
        headers=headers,
        json={"agreement_status": "fully_signed"},
    )
    assert p1.status_code == 200
    assert p1.json()["agreement_status"] == "fully_signed"
    assert p1.json()["referral_status"] == "new"

    # Mark referral active independently
    p2 = client.patch(
        f"/api/v1/referrals/{ref_id}/status",
        headers=headers,
        json={"referral_status": "active"},
    )
    assert p2.status_code == 200
    assert p2.json()["referral_status"] == "active"

    # Verify dashboard reflects live database counts
    dash = client.get("/api/v1/dashboard/summary", headers=headers).json()
    assert dash["total_referrals"] >= 1
    assert dash["inbound_referrals"] >= 1
    assert dash["agreement_signed"] >= 1
    assert dash["active_referrals"] >= 1


def test_scenario_2_3_4_outbound_dead_reason_and_commissions(client: TestClient):
    headers = _auth_headers(client)

    # Reuse existing agent by email check (no duplicate)
    agents = client.get("/api/v1/agents", headers=headers).json()
    agent_id = agents[0]["id"]

    # Scenario 2: Outbound referral -> Under Contract
    r2 = client.post(
        "/api/v1/referrals",
        headers=headers,
        json={
            "direction": "outbound",
            "referral_date": date.today().isoformat(),
            "outside_agent_id": agent_id,
            "client_full_name": "Bob Seller",
            "referral_type": "seller",
            "target_city": "Miami",
            "target_state": "FL",
            "referral_percentage": 30.0,
            "expected_sales_price": 1000000.0,
            "estimated_commission_rate": 3.0,
            "agreement_status": "fully_signed",
            "referral_status": "under_contract",
        },
    )
    assert r2.status_code == 201
    out_id = r2.json()["id"]

    # Scenario 3: Marking dead without reason fails, with reason succeeds
    bad_dead = client.patch(
        f"/api/v1/referrals/{out_id}/status",
        headers=headers,
        json={"referral_status": "dead"},
    )
    assert bad_dead.status_code == 400

    good_dead = client.patch(
        f"/api/v1/referrals/{out_id}/status",
        headers=headers,
        json={"referral_status": "dead", "status_reason": "Financing fell through"},
    )
    assert good_dead.status_code == 200
    assert good_dead.json()["status_reason"] == "Financing fell through"

    # Scenario 4: Closed outbound commission & partial payment calculation
    comm_upd = client.post(
        f"/api/v1/referrals/{out_id}/commissions",
        headers=headers,
        json={
            "actual_sales_price": 900000.0,
            "commission_percentage": 3.0,
            "referral_percentage": 30.0,
            "payment_due_date": (date.today() + timedelta(days=10)).isoformat(),
        },
    )
    assert comm_upd.status_code == 200
    c_data = comm_upd.json()
    assert c_data["gross_commission"] == 27000.0
    assert c_data["actual_referral_fee"] == 8100.0

    pay = client.post(
        f"/api/v1/commissions/{c_data['id']}/payments",
        headers=headers,
        json={"amount": 4000.0, "payment_date": date.today().isoformat(), "payment_method": "Wire"},
    )
    assert pay.status_code == 201
    c_after = client.get(f"/api/v1/referrals/{out_id}/commissions", headers=headers).json()
    assert c_after["total_paid"] == 4000.0
    assert c_after["outstanding_amount"] == 4100.0
    assert c_after["payment_status"] == "partially_paid"


def test_scenario_5_6_pdf_reports_and_ai_fallback(client: TestClient):
    headers = _auth_headers(client)

    # Complete PDF Report
    pdf_all = client.post("/api/v1/reports/referrals/pdf", headers=headers, json={})
    assert pdf_all.status_code == 200
    assert pdf_all.content.startswith(b"%PDF")

    # Individual PDF Report
    refs = client.get("/api/v1/referrals", headers=headers).json()["items"]
    ref_id = refs[0]["id"]
    pdf_ind = client.get(f"/api/v1/reports/referrals/{ref_id}/pdf", headers=headers)
    assert pdf_ind.status_code == 200
    assert pdf_ind.content.startswith(b"%PDF")

    # Commission PDF Report
    pdf_comm = client.post("/api/v1/reports/commissions/pdf", headers=headers, json={})
    assert pdf_comm.status_code == 200
    assert pdf_comm.content.startswith(b"%PDF")

    # AI fallback when Gemini key not configured
    ai_res = client.post(
        "/api/v1/ai/summarize-referral",
        headers=headers,
        json={"referral_id": ref_id},
    )
    assert ai_res.status_code == 200
    assert ai_res.json()["available"] is False

    # Reminder engine run
    rem = client.post("/api/v1/tasks/run-reminders", headers=headers)
    assert rem.status_code == 200
    assert "tasks_created" in rem.json()
