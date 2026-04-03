from fastapi import APIRouter, HTTPException
from app.data.card_templates import CARD_TEMPLATES

router = APIRouter(prefix="/api/card-templates", tags=["templates"])


@router.get("/")
def list_templates():
    return CARD_TEMPLATES


@router.get("/{template_id}")
def get_template(template_id: str):
    for t in CARD_TEMPLATES:
        if t["template_id"] == template_id:
            return t
    raise HTTPException(status_code=404, detail="Template not found")
