from datetime import date, datetime, timezone
from typing import Optional
from sqlalchemy import Date, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ReferralCommission(Base):
    __tablename__ = "referral_commissions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    referral_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("referrals.id", ondelete="CASCADE"), unique=True, index=True, nullable=False
    )
    direction_type: Mapped[str] = mapped_column(
        String(30), default="receivable", nullable=False
    )  # payable (inbound) | receivable (outbound)

    expected_sales_price: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    actual_sales_price: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    commission_percentage: Mapped[float] = mapped_column(Float, default=3.0, nullable=False)
    gross_commission: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    referral_percentage: Mapped[float] = mapped_column(Float, default=25.0, nullable=False)
    expected_referral_fee: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    actual_referral_fee: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    payment_due_date: Mapped[Optional[date]] = mapped_column(Date, index=True, nullable=True)
    payment_received_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    payment_status: Mapped[str] = mapped_column(
        String(30), default="not_due", index=True, nullable=False
    )  # not_due | pending | partially_paid | paid | overdue | waived
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    referral = relationship("Referral", back_populates="commission")
    payments = relationship("ReferralPayment", back_populates="commission", cascade="all, delete-orphan")


class ReferralPayment(Base):
    __tablename__ = "referral_payments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    commission_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("referral_commissions.id", ondelete="CASCADE"), index=True, nullable=False
    )
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    payment_date: Mapped[date] = mapped_column(Date, nullable=False)
    payment_method: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    reference_number: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    recorded_by_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    commission = relationship("ReferralCommission", back_populates="payments")
    recorded_by = relationship("User")
