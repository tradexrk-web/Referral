from datetime import date, datetime, timezone
from typing import Optional
from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Referral(Base):
    __tablename__ = "referrals"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    referral_code: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    direction: Mapped[str] = mapped_column(String(20), index=True, nullable=False)  # inbound | outbound
    referral_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)

    assigned_user_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True
    )
    outside_agent_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("outside_agents.id", ondelete="RESTRICT"), index=True, nullable=False
    )

    # Client Information
    client_full_name: Mapped[str] = mapped_column(String(255), index=True, nullable=False)
    client_phone: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    client_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    referral_type: Mapped[str] = mapped_column(String(30), default="buyer", nullable=False)  # buyer | seller | other
    property_address: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    target_city: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    target_state: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    client_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Referral Terms
    referral_percentage: Mapped[float] = mapped_column(Float, default=25.0, nullable=False)
    expected_sales_price: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    estimated_commission_rate: Mapped[float] = mapped_column(Float, default=3.0, nullable=False)
    estimated_gross_commission: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    estimated_referral_fee: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    expected_closing_date: Mapped[Optional[date]] = mapped_column(Date, index=True, nullable=True)

    # Independent Statuses
    agreement_status: Mapped[str] = mapped_column(
        String(50), default="not_sent", index=True, nullable=False
    )
    referral_status: Mapped[str] = mapped_column(
        String(50), default="new", index=True, nullable=False
    )
    agreement_sent_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    agreement_signed_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    agreement_expiration_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    status_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Follow-up
    next_followup_date: Mapped[Optional[date]] = mapped_column(Date, index=True, nullable=True)
    followup_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    last_contact_date: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    # Meta
    internal_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_draft: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_by_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    outside_agent = relationship("OutsideAgent", back_populates="referrals")
    assigned_user = relationship("User", foreign_keys=[assigned_user_id])
    created_by = relationship("User", foreign_keys=[created_by_id])
    documents = relationship("ReferralDocument", back_populates="referral", cascade="all, delete-orphan")
    emails = relationship("ReferralEmail", back_populates="referral", cascade="all, delete-orphan")
    notes = relationship("ReferralNote", back_populates="referral", cascade="all, delete-orphan")
    activities = relationship("ReferralActivity", back_populates="referral", cascade="all, delete-orphan")
    tasks = relationship("ReferralTask", back_populates="referral", cascade="all, delete-orphan")
    commission = relationship(
        "ReferralCommission", back_populates="referral", uselist=False, cascade="all, delete-orphan"
    )


class ReferralNote(Base):
    __tablename__ = "referral_notes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    referral_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("referrals.id", ondelete="CASCADE"), index=True, nullable=False
    )
    user_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    content: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    referral = relationship("Referral", back_populates="notes")
    user = relationship("User")


class ReferralActivity(Base):
    __tablename__ = "referral_activities"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    referral_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("referrals.id", ondelete="CASCADE"), index=True, nullable=False
    )
    user_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    action_type: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    metadata_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    referral = relationship("Referral", back_populates="activities")
    user = relationship("User")
