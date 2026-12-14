from collections import Counter
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from typing import List

from reportlab.lib import colors
from reportlab.lib.pagesizes import landscape, letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    Image,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)
from sqlalchemy.orm import Session

from app.models import Referral, ReferralActivity, ReferralCommission, ReferralDocument
from app.services.referral_service import get_all_settings_dict

# Foritus-inspired Executive Obsidian & Warm Gold Palette
OBSIDIAN = colors.HexColor("#111111")
CHARCOAL = colors.HexColor("#27272A")
GOLD = colors.HexColor("#DC9F38")
GOLD_DARK = colors.HexColor("#A96F0A")
SLATE = colors.HexColor("#52525B")
BG_IVORY = colors.HexColor("#FAF9F6")
BG_SOFT = colors.HexColor("#F4F4F5")
BORDER = colors.HexColor("#E4E4E7")


class NumberedCanvas(canvas.Canvas):
    def __init__(
        self,
        *args,
        company_name: str = "Sandra Rathe Team",
        report_title: str = "Referral Report",
        **kwargs,
    ):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []
        self.company_name = company_name
        self.report_title = report_title

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_header_footer(num_pages)
            super().showPage()
        super().save()

    def draw_header_footer(self, page_count: int):
        page_w, page_h = self._pagesize
        self.saveState()

        # Top subtle gold rule
        self.setStrokeColor(GOLD)
        self.setLineWidth(1.0)
        self.line(0.5 * inch, page_h - 0.44 * inch, page_w - 0.5 * inch, page_h - 0.44 * inch)

        self.setFont("Helvetica-Bold", 8)
        self.setFillColor(OBSIDIAN)
        self.drawString(0.5 * inch, page_h - 0.35 * inch, self.company_name.upper())
        self.setFont("Helvetica", 8)
        self.setFillColor(GOLD_DARK)
        self.drawRightString(page_w - 0.5 * inch, page_h - 0.35 * inch, self.report_title)

        # Bottom footer
        self.setStrokeColor(BORDER)
        self.setLineWidth(0.6)
        self.line(0.5 * inch, 0.5 * inch, page_w - 0.5 * inch, 0.5 * inch)

        self.setFont("Helvetica", 7.5)
        self.setFillColor(SLATE)
        gen_str = datetime.now(timezone.utc).strftime("%B %d, %Y at %H:%M UTC")
        self.drawString(
            0.5 * inch,
            0.32 * inch,
            f"Generated {gen_str}  •  Confidential — {self.company_name}",
        )
        self.setFont("Helvetica-Bold", 8)
        self.setFillColor(OBSIDIAN)
        self.drawRightString(
            page_w - 0.5 * inch,
            0.32 * inch,
            f"Page {self._pageNumber} of {page_count}",
        )
        self.restoreState()


def _build_executive_banner(db: Session, title: str, subtitle: str, total_width: float) -> List:
    s = get_all_settings_dict(db)
    company_name = s.get("company_name") or "Sandra Rathe Team"
    company_tagline = s.get("company_tagline") or "South Florida Real Estate Referral Management"
    logo_path = s.get("company_logo_path") or ""

    styles = getSampleStyleSheet()
    co_style = ParagraphStyle(
        "BannerCo",
        parent=styles["Normal"],
        fontSize=8.5,
        textColor=GOLD,
        fontName="Helvetica-Bold",
        spaceAfter=3,
    )
    title_style = ParagraphStyle(
        "BannerTitle",
        parent=styles["Heading1"],
        fontSize=17,
        leading=21,
        textColor=colors.white,
        fontName="Helvetica-Bold",
        spaceAfter=3,
    )
    sub_style = ParagraphStyle(
        "BannerSub",
        parent=styles["Normal"],
        fontSize=9,
        textColor=colors.HexColor("#D4D4D8"),
    )

    left_block = [
        Paragraph(company_name.upper(), co_style),
        Paragraph(title, title_style),
        Paragraph(f"{company_tagline}  |  {subtitle}", sub_style),
    ]

    right_cell = ""
    if logo_path and Path(logo_path).exists():
        try:
            right_cell = Image(logo_path, width=1.15 * inch, height=0.58 * inch, kind="proportional")
        except Exception:
            right_cell = ""

    banner = Table(
        [[left_block, right_cell]],
        colWidths=[total_width - 1.4 * inch, 1.4 * inch],
    )
    banner.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), OBSIDIAN),
            ("LINEBELOW", (0, 0), (-1, -1), 2.5, GOLD),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("ALIGN", (1, 0), (1, 0), "RIGHT"),
            ("TOPPADDING", (0, 0), (-1, -1), 12),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 12),
            ("LEFTPADDING", (0, 0), (-1, -1), 14),
            ("RIGHTPADDING", (0, 0), (-1, -1), 14),
        ])
    )
    return [banner, Spacer(1, 14)]


def generate_referrals_summary_pdf(
    db: Session,
    referrals: List[Referral],
    report_title: str = "Complete Referral Summary Report",
    period_label: str = "All Dates",
) -> bytes:
    buf = BytesIO()
    s = get_all_settings_dict(db)
    company_name = s.get("company_name") or "Sandra Rathe Team"

    doc = SimpleDocTemplate(
        buf,
        pagesize=landscape(letter),
        leftMargin=0.5 * inch,
        rightMargin=0.5 * inch,
        topMargin=0.65 * inch,
        bottomMargin=0.65 * inch,
    )
    usable_w = 10.0 * inch
    styles = getSampleStyleSheet()
    cell_style = ParagraphStyle("Cell", parent=styles["Normal"], fontSize=8, leading=10.5, textColor=OBSIDIAN)
    cell_bold = ParagraphStyle("CellB", parent=styles["Normal"], fontSize=8, leading=10.5, textColor=OBSIDIAN, fontName="Helvetica-Bold")
    hdr_style = ParagraphStyle("Hdr", parent=styles["Normal"], fontSize=8, leading=10, textColor=colors.white, fontName="Helvetica-Bold")
    sec_style = ParagraphStyle("Sec", parent=styles["Heading2"], fontSize=10, textColor=OBSIDIAN, fontName="Helvetica-Bold", spaceBefore=8, spaceAfter=6)

    elements: List = _build_executive_banner(db, report_title, f"Reporting Period: {period_label}", usable_w)

    # KPI Summary Cards
    total = len(referrals)
    inbound = sum(1 for r in referrals if r.direction == "inbound")
    outbound = sum(1 for r in referrals if r.direction == "outbound")
    signed = sum(1 for r in referrals if r.agreement_status == "fully_signed")
    closed = sum(1 for r in referrals if r.referral_status == "closed")
    est_fees = sum(r.estimated_referral_fee or 0.0 for r in referrals)

    kpi_data = [
        ["TOTAL REFERRALS", "INBOUND", "OUTBOUND", "FULLY SIGNED", "CLOSED DEALS", "EST. REFERRAL FEES"],
        [str(total), str(inbound), str(outbound), str(signed), str(closed), f"${est_fees:,.2f}"],
    ]
    kpi_table = Table(kpi_data, colWidths=[usable_w / 6.0] * 6)
    kpi_table.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), BG_IVORY),
            ("LINEABOVE", (0, 0), (-1, 0), 2.0, GOLD),
            ("BOX", (0, 0), (-1, -1), 0.6, BORDER),
            ("LINEBEFORE", (1, 0), (-1, -1), 0.5, BORDER),
            ("TEXTCOLOR", (0, 0), (-1, 0), SLATE),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, 0), 7.5),
            ("FONTNAME", (0, 1), (-1, 1), "Helvetica-Bold"),
            ("FONTSIZE", (0, 1), (-1, 1), 13),
            ("TEXTCOLOR", (0, 1), (-1, 1), OBSIDIAN),
            ("TEXTCOLOR", (5, 1), (5, 1), GOLD_DARK),
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("TOPPADDING", (0, 0), (-1, 0), 7),
            ("BOTTOMPADDING", (0, 0), (-1, 0), 2),
            ("TOPPADDING", (0, 1), (-1, 1), 2),
            ("BOTTOMPADDING", (0, 1), (-1, 1), 8),
        ])
    )
    elements.extend([kpi_table, Spacer(1, 10)])

    # Status Breakdown Strip
    status_counts = Counter(r.referral_status.replace("_", " ").title() for r in referrals)
    if status_counts:
        breakdown_str = "   |   ".join([f"{k}: {v}" for k, v in status_counts.most_common()])
        bd_table = Table(
            [[Paragraph(f"<b>Pipeline Breakdown:</b>  {breakdown_str}", cell_style)]],
            colWidths=[usable_w],
        )
        bd_table.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), BG_SOFT),
                ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
            ])
        )
        elements.extend([bd_table, Spacer(1, 10)])

    elements.append(Paragraph("Referral Portfolio Details", sec_style))

    headers = [
        Paragraph("Referral ID", hdr_style),
        Paragraph("Direction", hdr_style),
        Paragraph("Date", hdr_style),
        Paragraph("Client Name", hdr_style),
        Paragraph("Outside Agent", hdr_style),
        Paragraph("Brokerage", hdr_style),
        Paragraph("Ref %", hdr_style),
        Paragraph("Agreement Status", hdr_style),
        Paragraph("Referral Status", hdr_style),
        Paragraph("Est. Fee", hdr_style),
    ]
    rows = [headers]
    for r in referrals:
        agent_name = r.outside_agent.full_name if r.outside_agent else "-"
        brokerage = r.outside_agent.brokerage_name if r.outside_agent else "-"
        rows.append([
            Paragraph(r.referral_code, cell_bold),
            Paragraph(r.direction.title(), cell_style),
            Paragraph(r.referral_date.isoformat() if r.referral_date else "-", cell_style),
            Paragraph(r.client_full_name, cell_style),
            Paragraph(agent_name, cell_style),
            Paragraph(brokerage, cell_style),
            Paragraph(f"{r.referral_percentage:g}%", cell_style),
            Paragraph(r.agreement_status.replace("_", " ").title(), cell_style),
            Paragraph(r.referral_status.replace("_", " ").title(), cell_style),
            Paragraph(f"${(r.estimated_referral_fee or 0):,.2f}", cell_bold),
        ])

    if len(rows) == 1:
        rows.append([Paragraph("No referrals match the selected filters.", cell_style)] + [""] * 9)

    col_widths = [1.05 * inch, 0.72 * inch, 0.85 * inch, 1.35 * inch, 1.2 * inch, 1.35 * inch, 0.53 * inch, 1.18 * inch, 0.95 * inch, 0.82 * inch]
    data_table = Table(rows, colWidths=col_widths, repeatRows=1)
    data_table.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), OBSIDIAN),
            ("LINEBELOW", (0, 0), (-1, 0), 1.8, GOLD),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, BG_IVORY]),
            ("GRID", (0, 0), (-1, -1), 0.4, BORDER),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("TOPPADDING", (0, 0), (-1, -1), 6),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ("LEFTPADDING", (0, 0), (-1, -1), 5),
            ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ])
    )
    elements.append(data_table)

    doc.build(
        elements,
        canvasmaker=lambda *a, **kw: NumberedCanvas(*a, company_name=company_name, report_title=report_title, **kw),
    )
    return buf.getvalue()


def generate_individual_referral_pdf(
    db: Session,
    referral: Referral,
    include_documents_list: bool = True,
) -> bytes:
    buf = BytesIO()
    s = get_all_settings_dict(db)
    company_name = s.get("company_name") or "Sandra Rathe Team"
    report_title = f"Referral Dossier — {referral.referral_code}"

    doc = SimpleDocTemplate(
        buf,
        pagesize=letter,
        leftMargin=0.55 * inch,
        rightMargin=0.55 * inch,
        topMargin=0.65 * inch,
        bottomMargin=0.65 * inch,
    )
    usable_w = 7.4 * inch
    styles = getSampleStyleSheet()
    sec_style = ParagraphStyle(
        "Sec",
        parent=styles["Heading2"],
        fontSize=10.5,
        textColor=OBSIDIAN,
        fontName="Helvetica-Bold",
        spaceBefore=12,
        spaceAfter=5,
    )
    cell_style = ParagraphStyle("Cell", parent=styles["Normal"], fontSize=8.8, leading=12, textColor=OBSIDIAN)
    bold_style = ParagraphStyle("Bold", parent=styles["Normal"], fontSize=8.8, leading=12, fontName="Helvetica-Bold", textColor=SLATE)
    hdr_style = ParagraphStyle("Hdr", parent=styles["Normal"], fontSize=8.5, leading=11, textColor=colors.white, fontName="Helvetica-Bold")

    elements = _build_executive_banner(
        db,
        f"Referral Profile: {referral.referral_code}",
        f"{referral.direction.title()} Referral  •  {referral.client_full_name}",
        usable_w,
    )

    def kv_table(pairs):
        data = [[Paragraph(k, bold_style), Paragraph(str(v or "—"), cell_style)] for k, v in pairs]
        t = Table(data, colWidths=[2.15 * inch, usable_w - 2.15 * inch])
        t.setStyle(
            TableStyle([
                ("BOX", (0, 0), (-1, -1), 0.6, BORDER),
                ("INNERGRID", (0, 0), (-1, -1), 0.35, BORDER),
                ("ROWBACKGROUNDS", (0, 0), (-1, -1), [colors.white, BG_IVORY]),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
            ])
        )
        return t

    elements.append(Paragraph("1. Referral & Status Overview", sec_style))
    elements.append(kv_table([
        ("Referral ID", referral.referral_code),
        ("Direction", referral.direction.title()),
        ("Referral Date", referral.referral_date.isoformat() if referral.referral_date else "—"),
        ("Agreement Status", referral.agreement_status.replace("_", " ").title()),
        ("Referral Status", referral.referral_status.replace("_", " ").title()),
        ("Status Reason", referral.status_reason or "—"),
        ("Expected Closing Date", referral.expected_closing_date.isoformat() if referral.expected_closing_date else "—"),
        ("Assigned Team Member", referral.assigned_user.full_name if referral.assigned_user else "—"),
    ]))

    agent = referral.outside_agent
    elements.append(Paragraph("2. Outside Agent & Brokerage", sec_style))
    elements.append(kv_table([
        ("Agent Name", agent.full_name if agent else "—"),
        ("Brokerage", agent.brokerage_name if agent else "—"),
        ("Email", agent.email if agent else "—"),
        ("Phone", agent.phone if agent else "—"),
        ("Location", f"{agent.city or ''}, {agent.state or ''} {agent.zip_code or ''}".strip(" ,") if agent else "—"),
    ]))

    elements.append(Paragraph("3. Client & Property Details", sec_style))
    elements.append(kv_table([
        ("Client Name", referral.client_full_name),
        ("Referral Type", referral.referral_type.title()),
        ("Client Phone", referral.client_phone or "—"),
        ("Client Email", referral.client_email or "—"),
        ("Property Address", referral.property_address or "—"),
        ("Target City / State", f"{referral.target_city or ''}, {referral.target_state or ''}".strip(" ,") or "—"),
    ]))

    elements.append(Paragraph("4. Financial Terms & Commission", sec_style))
    comm = referral.commission
    elements.append(kv_table([
        ("Referral Percentage", f"{referral.referral_percentage:g}%"),
        ("Expected Sales Price", f"${referral.expected_sales_price:,.2f}"),
        ("Estimated Commission Rate", f"{referral.estimated_commission_rate:g}%"),
        ("Estimated Gross Commission", f"${referral.estimated_gross_commission:,.2f}"),
        ("Estimated Referral Fee", f"${referral.estimated_referral_fee:,.2f}"),
        ("Commission Payment Status", comm.payment_status.replace("_", " ").title() if comm else "Not Set"),
        ("Actual Referral Fee", f"${comm.actual_referral_fee:,.2f}" if comm and comm.actual_referral_fee is not None else "—"),
    ]))

    if include_documents_list:
        docs = (
            db.query(ReferralDocument)
            .filter(ReferralDocument.referral_id == referral.id, ReferralDocument.is_archived.is_(False))
            .order_by(ReferralDocument.uploaded_at.desc())
            .all()
        )
        elements.append(Paragraph("5. Document Library", sec_style))
        if docs:
            d_rows = [[
                Paragraph("File Name", hdr_style),
                Paragraph("Category", hdr_style),
                Paragraph("Signed", hdr_style),
                Paragraph("Uploaded", hdr_style),
            ]]
            for d in docs:
                d_rows.append([
                    Paragraph(d.file_name, cell_style),
                    Paragraph(d.category.replace("_", " ").title(), cell_style),
                    Paragraph("Yes" if d.is_signed else "No", cell_style),
                    Paragraph(d.uploaded_at.strftime("%Y-%m-%d"), cell_style),
                ])
            dt = Table(d_rows, colWidths=[3.1 * inch, 1.9 * inch, 0.8 * inch, 1.6 * inch], repeatRows=1)
            dt.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), OBSIDIAN),
                ("LINEBELOW", (0, 0), (-1, 0), 1.5, GOLD),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, BG_IVORY]),
                ("GRID", (0, 0), (-1, -1), 0.4, BORDER),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]))
            elements.append(dt)
        else:
            elements.append(Paragraph("No documents uploaded.", cell_style))

    activities = (
        db.query(ReferralActivity)
        .filter(ReferralActivity.referral_id == referral.id)
        .order_by(ReferralActivity.created_at.desc())
        .limit(15)
        .all()
    )
    elements.append(Paragraph("6. Activity History", sec_style))
    if activities:
        a_rows = [[
            Paragraph("Date (UTC)", hdr_style),
            Paragraph("Action", hdr_style),
            Paragraph("Description", hdr_style),
        ]]
        for a in activities:
            a_rows.append([
                Paragraph(a.created_at.strftime("%Y-%m-%d %H:%M"), cell_style),
                Paragraph(a.action_type.replace("_", " ").title(), cell_style),
                Paragraph(a.description, cell_style),
            ])
        at = Table(a_rows, colWidths=[1.35 * inch, 1.65 * inch, 4.4 * inch], repeatRows=1)
        at.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), OBSIDIAN),
            ("LINEBELOW", (0, 0), (-1, 0), 1.5, GOLD),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, BG_IVORY]),
            ("GRID", (0, 0), (-1, -1), 0.4, BORDER),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("TOPPADDING", (0, 0), (-1, -1), 5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ]))
        elements.append(at)
    else:
        elements.append(Paragraph("No activity history recorded.", cell_style))

    doc.build(
        elements,
        canvasmaker=lambda *a, **kw: NumberedCanvas(*a, company_name=company_name, report_title=report_title, **kw),
    )
    return buf.getvalue()


def generate_commissions_pdf(db: Session, commissions: List[ReferralCommission], period_label: str = "All") -> bytes:
    buf = BytesIO()
    s = get_all_settings_dict(db)
    company_name = s.get("company_name") or "Sandra Rathe Team"
    report_title = "Referral Commission & Payouts Report"

    doc = SimpleDocTemplate(
        buf,
        pagesize=landscape(letter),
        leftMargin=0.5 * inch,
        rightMargin=0.5 * inch,
        topMargin=0.65 * inch,
        bottomMargin=0.65 * inch,
    )
    usable_w = 10.0 * inch
    styles = getSampleStyleSheet()
    cell_style = ParagraphStyle("Cell", parent=styles["Normal"], fontSize=8, leading=10.5, textColor=OBSIDIAN)
    cell_bold = ParagraphStyle("CellB", parent=styles["Normal"], fontSize=8, leading=10.5, textColor=OBSIDIAN, fontName="Helvetica-Bold")
    hdr_style = ParagraphStyle("Hdr", parent=styles["Normal"], fontSize=8, leading=10, textColor=colors.white, fontName="Helvetica-Bold")

    elements = _build_executive_banner(db, report_title, f"Reporting Period: {period_label}", usable_w)

    total_expected = sum(c.expected_referral_fee or 0.0 for c in commissions)
    total_actual = sum((c.actual_referral_fee if c.actual_referral_fee is not None else c.expected_referral_fee) or 0.0 for c in commissions)
    total_paid = sum(sum(p.amount for p in c.payments) for c in commissions)
    outstanding = max(0.0, total_actual - total_paid)

    kpi_table = Table(
        [
            ["RECORDS", "EXPECTED FEES", "ACTUAL / PROJECTED", "RECEIVED / PAID", "OUTSTANDING"],
            [str(len(commissions)), f"${total_expected:,.2f}", f"${total_actual:,.2f}", f"${total_paid:,.2f}", f"${outstanding:,.2f}"],
        ],
        colWidths=[usable_w / 5.0] * 5,
    )
    kpi_table.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), BG_IVORY),
            ("LINEABOVE", (0, 0), (-1, 0), 2.0, GOLD),
            ("BOX", (0, 0), (-1, -1), 0.6, BORDER),
            ("LINEBEFORE", (1, 0), (-1, -1), 0.5, BORDER),
            ("TEXTCOLOR", (0, 0), (-1, 0), SLATE),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, 0), 7.5),
            ("FONTNAME", (0, 1), (-1, 1), "Helvetica-Bold"),
            ("FONTSIZE", (0, 1), (-1, 1), 12),
            ("TEXTCOLOR", (0, 1), (-1, 1), OBSIDIAN),
            ("TEXTCOLOR", (4, 1), (4, 1), GOLD_DARK),
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("TOPPADDING", (0, 0), (-1, -1), 6),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ])
    )
    elements.extend([kpi_table, Spacer(1, 14)])

    headers = [
        Paragraph("Referral ID", hdr_style),
        Paragraph("Type", hdr_style),
        Paragraph("Client", hdr_style),
        Paragraph("Outside Agent / Brokerage", hdr_style),
        Paragraph("Expected Fee", hdr_style),
        Paragraph("Actual Fee", hdr_style),
        Paragraph("Paid", hdr_style),
        Paragraph("Outstanding", hdr_style),
        Paragraph("Status", hdr_style),
        Paragraph("Due Date", hdr_style),
    ]
    rows = [headers]
    for c in commissions:
        ref = c.referral
        paid = sum(p.amount for p in c.payments)
        target = c.actual_referral_fee if c.actual_referral_fee is not None else c.expected_referral_fee
        out = max(0.0, (target or 0.0) - paid)
        agent_str = f"{ref.outside_agent.full_name} ({ref.outside_agent.brokerage_name})" if ref and ref.outside_agent else "-"
        rows.append([
            Paragraph(ref.referral_code if ref else "-", cell_bold),
            Paragraph(c.direction_type.title(), cell_style),
            Paragraph(ref.client_full_name if ref else "-", cell_style),
            Paragraph(agent_str, cell_style),
            Paragraph(f"${c.expected_referral_fee:,.2f}", cell_style),
            Paragraph(f"${c.actual_referral_fee:,.2f}" if c.actual_referral_fee is not None else "-", cell_style),
            Paragraph(f"${paid:,.2f}", cell_style),
            Paragraph(f"${out:,.2f}", cell_bold),
            Paragraph(c.payment_status.replace("_", " ").title(), cell_style),
            Paragraph(c.payment_due_date.isoformat() if c.payment_due_date else "-", cell_style),
        ])

    if len(rows) == 1:
        rows.append([Paragraph("No commission records match the selected filters.", cell_style)] + [""] * 9)

    tbl = Table(
        rows,
        colWidths=[1.0 * inch, 0.75 * inch, 1.3 * inch, 1.8 * inch, 0.9 * inch, 0.9 * inch, 0.85 * inch, 0.9 * inch, 0.9 * inch, 0.7 * inch],
        repeatRows=1,
    )
    tbl.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), OBSIDIAN),
            ("LINEBELOW", (0, 0), (-1, 0), 1.8, GOLD),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, BG_IVORY]),
            ("GRID", (0, 0), (-1, -1), 0.4, BORDER),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("TOPPADDING", (0, 0), (-1, -1), 6),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ])
    )
    elements.append(tbl)

    doc.build(
        elements,
        canvasmaker=lambda *a, **kw: NumberedCanvas(*a, company_name=company_name, report_title=report_title, **kw),
    )
    return buf.getvalue()
