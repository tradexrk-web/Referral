import uuid
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.deps import get_current_user
from app.database.session import get_db
from app.models import Referral, ReferralDocument, User
from app.schemas.common import MessageResponse
from app.schemas.document import DocumentOut, DocumentUpdate
from app.services.referral_service import log_activity

router = APIRouter(tags=["Documents"])

ALLOWED_CATEGORIES = {
    "referral_agreement",
    "signed_agreement",
    "supporting_documents",
    "closing_documents",
    "other",
}


def _safe_save_pdf(referral_id: int, upload: UploadFile) -> tuple[str, str, int]:
    original_name = Path(upload.filename or "document.pdf").name
    if not original_name.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are allowed")

    content = upload.file.read()
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=400,
            detail=f"File exceeds maximum size of {settings.MAX_UPLOAD_SIZE_MB} MB",
        )
    if not content.startswith(b"%PDF"):
        raise HTTPException(status_code=400, detail="Uploaded file is not a valid PDF document")

    ref_dir = (settings.upload_path / str(referral_id)).resolve()
    base_dir = settings.upload_path.resolve()
    if not str(ref_dir).startswith(str(base_dir)):
        raise HTTPException(status_code=400, detail="Invalid storage path")
    ref_dir.mkdir(parents=True, exist_ok=True)

    stored_name = f"{uuid.uuid4().hex}_{original_name}"
    dest = (ref_dir / stored_name).resolve()
    if not str(dest).startswith(str(ref_dir)):
        raise HTTPException(status_code=400, detail="Invalid destination path")

    dest.write_bytes(content)
    return stored_name, str(dest), len(content)


def _to_doc_out(d: ReferralDocument) -> DocumentOut:
    out = DocumentOut.model_validate(d)
    out.uploaded_by_name = d.uploaded_by.full_name if d.uploaded_by else None
    return out


@router.get("/referrals/{referral_id}/documents", response_model=List[DocumentOut])
def list_documents(
    referral_id: int,
    include_archived: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = (
        db.query(ReferralDocument)
        .options(joinedload(ReferralDocument.uploaded_by))
        .filter(ReferralDocument.referral_id == referral_id)
    )
    if not include_archived:
        q = q.filter(ReferralDocument.is_archived.is_(False))
    docs = q.order_by(ReferralDocument.uploaded_at.desc()).all()
    return [_to_doc_out(d) for d in docs]


@router.post("/referrals/{referral_id}/documents", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
def upload_document(
    referral_id: int,
    file: UploadFile = File(...),
    category: str = Form(default="referral_agreement"),
    is_signed: bool = Form(default=False),
    replaces_document_id: Optional[int] = Form(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ref = db.query(Referral).filter(Referral.id == referral_id).first()
    if not ref:
        raise HTTPException(status_code=404, detail="Referral not found")
    if category not in ALLOWED_CATEGORIES:
        category = "other"

    version = 1
    if replaces_document_id:
        old_doc = (
            db.query(ReferralDocument)
            .filter(ReferralDocument.id == replaces_document_id, ReferralDocument.referral_id == referral_id)
            .first()
        )
        if old_doc:
            version = old_doc.version + 1
            # Preserve signed agreement history rather than overwriting/deleting
            if not old_doc.is_signed:
                old_doc.is_archived = True

    stored_name, file_path, file_size = _safe_save_pdf(referral_id, file)
    doc = ReferralDocument(
        referral_id=referral_id,
        file_name=Path(file.filename or "document.pdf").name,
        stored_file_name=stored_name,
        file_path=file_path,
        file_size=file_size,
        mime_type="application/pdf",
        category=category,
        is_signed=is_signed or category == "signed_agreement",
        version=version,
        replaces_document_id=replaces_document_id,
        uploaded_by_id=current_user.id,
    )
    db.add(doc)
    action_type = "agreement_uploaded" if "agreement" in category else "document_uploaded"
    log_activity(
        db,
        referral_id,
        current_user.id,
        action_type,
        f"Uploaded {doc.file_name} ({category.replace('_', ' ')})",
    )
    db.commit()
    db.refresh(doc)
    return _to_doc_out(doc)


@router.patch("/documents/{document_id}", response_model=DocumentOut)
def update_document(
    document_id: int,
    payload: DocumentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = db.query(ReferralDocument).filter(ReferralDocument.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    if payload.category and payload.category in ALLOWED_CATEGORIES:
        doc.category = payload.category
    if payload.is_signed is not None:
        doc.is_signed = payload.is_signed
        if payload.is_signed:
            log_activity(
                db,
                doc.referral_id,
                current_user.id,
                "agreement_signed",
                f"Marked document '{doc.file_name}' as Signed",
            )
    db.commit()
    db.refresh(doc)
    return _to_doc_out(doc)


@router.get("/documents/{document_id}/download")
def download_document(
    document_id: int,
    inline: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = db.query(ReferralDocument).filter(ReferralDocument.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    p = Path(doc.file_path).resolve()
    base_dir = settings.upload_path.resolve()
    if not str(p).startswith(str(base_dir)) or not p.exists():
        raise HTTPException(status_code=404, detail="Document file not found on disk")

    if not inline:
        log_activity(
            db,
            doc.referral_id,
            current_user.id,
            "document_downloaded",
            f"Downloaded document '{doc.file_name}'",
        )
        db.commit()

    disposition = "inline" if inline else "attachment"
    return FileResponse(
        path=str(p),
        media_type=doc.mime_type,
        filename=doc.file_name,
        headers={"Content-Disposition": f'{disposition}; filename="{doc.file_name}"'},
    )


@router.delete("/documents/{document_id}", response_model=MessageResponse)
def delete_document(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = db.query(ReferralDocument).filter(ReferralDocument.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    if doc.is_signed and current_user.role not in ("admin", "manager"):
        raise HTTPException(
            status_code=403,
            detail="Only Admins or Managers can delete signed agreement documents",
        )
    p = Path(doc.file_path).resolve()
    if p.exists() and str(p).startswith(str(settings.upload_path.resolve())):
        p.unlink(missing_ok=True)
    name = doc.file_name
    ref_id = doc.referral_id
    db.delete(doc)
    log_activity(db, ref_id, current_user.id, "document_deleted", f"Deleted document '{name}'")
    db.commit()
    return MessageResponse(message=f"Document '{name}' deleted")
