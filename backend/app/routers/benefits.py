from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.models import Benefit, CreditCard, BenefitCategory, ResetPeriod
from app.schemas.schemas import BenefitsSummary, BenefitWithCard

router = APIRouter(prefix="/api/benefits", tags=["benefits"])

PERIOD_DIVISORS = {
    ResetPeriod.MONTHLY: 12,
    ResetPeriod.QUARTERLY: 4,
    ResetPeriod.SEMI_ANNUAL: 2,
    ResetPeriod.ANNUAL: 1,
    ResetPeriod.NONE: 1,
}


@router.get("/", response_model=BenefitsSummary)
def get_all_benefits(
    category: Optional[BenefitCategory] = None,
    is_used: Optional[bool] = None,
    db: Session = Depends(get_db),
):
    query = (
        db.query(Benefit, CreditCard.name, CreditCard.color)
        .join(CreditCard)
        .filter(CreditCard.is_active == True)
    )
    if category is not None:
        query = query.filter(Benefit.category == category)
    if is_used is not None:
        query = query.filter(Benefit.is_used == is_used)

    rows = query.order_by(Benefit.category, Benefit.name).all()

    benefits = []
    for benefit, card_name, card_color in rows:
        pv = round(benefit.annual_value / PERIOD_DIVISORS.get(benefit.reset_period, 1), 2)
        benefits.append(BenefitWithCard(
            id=benefit.id,
            card_id=benefit.card_id,
            card_name=card_name,
            card_color=card_color,
            name=benefit.name,
            category=benefit.category,
            description=benefit.description,
            annual_value=benefit.annual_value,
            period_value=pv,
            reset_period=benefit.reset_period,
            is_used=benefit.is_used,
            is_actionable=benefit.is_actionable,
            is_hidden=benefit.is_hidden,
            reset_date=benefit.reset_date,
        ))

    cards = db.query(CreditCard).filter(CreditCard.is_active == True).all()
    total_annual_fees = sum(c.annual_fee for c in cards)

    actionable = [b for b in benefits if b.is_actionable]
    monthly = [b for b in actionable if b.reset_period == ResetPeriod.MONTHLY]

    return BenefitsSummary(
        total_value=sum(b.annual_value for b in benefits),
        used_count=sum(1 for b in actionable if b.is_used),
        total_count=len(actionable),
        monthly_used=sum(1 for b in monthly if b.is_used),
        monthly_total=len(monthly),
        monthly_value_used=sum(b.period_value for b in monthly if b.is_used),
        monthly_value_total=sum(b.period_value for b in monthly),
        total_annual_fees=total_annual_fees,
        benefits=benefits,
    )
