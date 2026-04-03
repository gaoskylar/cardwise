from datetime import date
from dateutil.relativedelta import relativedelta
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.models import CreditCard, CashbackRule, Benefit, SignupBonus, ResetPeriod
from app.schemas.schemas import (
    CreditCardCreate, CreditCardUpdate, CreditCardOut,
    CashbackRuleCreate, CashbackRuleUpdate, CashbackRuleOut,
    BenefitCreate, BenefitUpdate, BenefitOut,
    SignupBonusCreate, SignupBonusOut,
)

router = APIRouter(prefix="/api/cards", tags=["cards"])


def _advance_reset_date(reset_date: date, period: ResetPeriod) -> date:
    """Compute the next reset date after the given one."""
    if period == ResetPeriod.MONTHLY:
        return reset_date + relativedelta(months=1)
    elif period == ResetPeriod.QUARTERLY:
        return reset_date + relativedelta(months=3)
    elif period == ResetPeriod.SEMI_ANNUAL:
        return reset_date + relativedelta(months=6)
    elif period == ResetPeriod.ANNUAL:
        return reset_date + relativedelta(years=1)
    return reset_date


def _auto_reset_benefits(db: Session):
    """Check all benefits with a reset_period and reset is_used if past due."""
    today = date.today()
    benefits = (
        db.query(Benefit)
        .filter(
            Benefit.reset_period != ResetPeriod.NONE,
            Benefit.reset_date != None,
            Benefit.reset_date <= today,
        )
        .all()
    )
    if not benefits:
        return
    for b in benefits:
        b.is_used = False
        # Advance reset_date to the next future date
        while b.reset_date <= today:
            b.reset_date = _advance_reset_date(b.reset_date, b.reset_period)
    db.commit()


def _auto_clear_balances(db: Session):
    """On due date, flip 'current' balances to 'pending' (once per cycle)."""
    today = date.today()
    cards = db.query(CreditCard).filter(
        CreditCard.is_active == True,
        CreditCard.payment_due_day != None,
        CreditCard.balance_status == "current",
        CreditCard.statement_balance > 0,
    ).all()
    changed = False
    for c in cards:
        due_day = min(c.payment_due_day, 28)
        due_date = date(today.year, today.month, due_day)
        # If we're past due day this month, or due day was last month and we missed it
        if today >= due_date:
            c.balance_status = "pending"
            c.statement_balance = 0
            changed = True
    if changed:
        db.commit()


@router.get("/", response_model=list[CreditCardOut])
def list_cards(active_only: bool = False, db: Session = Depends(get_db)):
    _auto_reset_benefits(db)
    _auto_clear_balances(db)
    query = db.query(CreditCard)
    if active_only:
        query = query.filter(CreditCard.is_active == True)
    return query.order_by(CreditCard.sort_order, CreditCard.id).all()


@router.get("/{card_id}", response_model=CreditCardOut)
def get_card(card_id: int, db: Session = Depends(get_db)):
    card = db.get(CreditCard, card_id)
    if not card:
        raise HTTPException(status_code=404, detail="Card not found")
    return card


@router.post("/", response_model=CreditCardOut, status_code=201)
def create_card(payload: CreditCardCreate, db: Session = Depends(get_db)):
    data = payload.model_dump(exclude={"cashback_rules", "benefits", "signup_bonus"})
    card = CreditCard(**data)
    db.add(card)
    db.flush()

    for rule in payload.cashback_rules:
        card.cashback_rules.append(CashbackRule(**rule.model_dump(), card_id=card.id))
    for benefit in payload.benefits:
        card.benefits.append(Benefit(**benefit.model_dump(), card_id=card.id))
    if payload.signup_bonus:
        card.signup_bonus = SignupBonus(**payload.signup_bonus.model_dump(), card_id=card.id)

    db.commit()
    db.refresh(card)
    return card


@router.patch("/{card_id}", response_model=CreditCardOut)
def update_card(card_id: int, payload: CreditCardUpdate, db: Session = Depends(get_db)):
    card = db.get(CreditCard, card_id)
    if not card:
        raise HTTPException(status_code=404, detail="Card not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(card, key, value)
    db.commit()
    db.refresh(card)
    return card


@router.put("/reorder", status_code=200)
def reorder_cards(card_ids: list[int], db: Session = Depends(get_db)):
    """Update sort_order for all cards based on the given order of IDs."""
    for idx, card_id in enumerate(card_ids):
        card = db.get(CreditCard, card_id)
        if card:
            card.sort_order = idx
    db.commit()
    return {"ok": True}


@router.delete("/{card_id}", status_code=204)
def delete_card(card_id: int, db: Session = Depends(get_db)):
    card = db.get(CreditCard, card_id)
    if not card:
        raise HTTPException(status_code=404, detail="Card not found")
    db.delete(card)
    db.commit()


# --- Cashback Rules ---
@router.post("/{card_id}/cashback-rules", response_model=CashbackRuleOut, status_code=201)
def add_cashback_rule(card_id: int, payload: CashbackRuleCreate, db: Session = Depends(get_db)):
    card = db.get(CreditCard, card_id)
    if not card:
        raise HTTPException(status_code=404, detail="Card not found")
    rule = CashbackRule(**payload.model_dump(), card_id=card_id)
    db.add(rule)
    db.commit()
    db.refresh(rule)
    return rule


@router.patch("/{card_id}/cashback-rules/{rule_id}", response_model=CashbackRuleOut)
def update_cashback_rule(card_id: int, rule_id: int, payload: CashbackRuleUpdate, db: Session = Depends(get_db)):
    rule = db.query(CashbackRule).filter(CashbackRule.id == rule_id, CashbackRule.card_id == card_id).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(rule, key, value)
    db.commit()
    db.refresh(rule)
    return rule


@router.delete("/{card_id}/cashback-rules/{rule_id}", status_code=204)
def delete_cashback_rule(card_id: int, rule_id: int, db: Session = Depends(get_db)):
    rule = db.query(CashbackRule).filter(CashbackRule.id == rule_id, CashbackRule.card_id == card_id).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
    db.delete(rule)
    db.commit()


@router.put("/{card_id}/cashback-rules/reorder", status_code=200)
def reorder_cashback_rules(card_id: int, rule_ids: list[int], db: Session = Depends(get_db)):
    for idx, rid in enumerate(rule_ids):
        rule = db.query(CashbackRule).filter(CashbackRule.id == rid, CashbackRule.card_id == card_id).first()
        if rule:
            rule.sort_order = idx
    db.commit()
    return {"ok": True}


# --- Benefits ---
@router.post("/{card_id}/benefits", response_model=BenefitOut, status_code=201)
def add_benefit(card_id: int, payload: BenefitCreate, db: Session = Depends(get_db)):
    card = db.get(CreditCard, card_id)
    if not card:
        raise HTTPException(status_code=404, detail="Card not found")
    benefit = Benefit(**payload.model_dump(), card_id=card_id)
    # Auto-set reset_date if reset_period is set but reset_date is not
    if benefit.reset_period and benefit.reset_period != ResetPeriod.NONE and not benefit.reset_date:
        today = date.today()
        if benefit.reset_period == ResetPeriod.MONTHLY:
            benefit.reset_date = date(today.year, today.month, 1) + relativedelta(months=1)
        elif benefit.reset_period == ResetPeriod.QUARTERLY:
            q = (today.month - 1) // 3
            benefit.reset_date = date(today.year, q * 3 + 1, 1) + relativedelta(months=3)
        elif benefit.reset_period == ResetPeriod.SEMI_ANNUAL:
            h = 1 if today.month <= 6 else 7
            benefit.reset_date = date(today.year, h, 1) + relativedelta(months=6)
        elif benefit.reset_period == ResetPeriod.ANNUAL:
            benefit.reset_date = date(today.year + 1, 1, 1)
    db.add(benefit)
    db.commit()
    db.refresh(benefit)
    return benefit


@router.patch("/{card_id}/benefits/{benefit_id}", response_model=BenefitOut)
def update_benefit(card_id: int, benefit_id: int, payload: BenefitUpdate, db: Session = Depends(get_db)):
    benefit = db.query(Benefit).filter(Benefit.id == benefit_id, Benefit.card_id == card_id).first()
    if not benefit:
        raise HTTPException(status_code=404, detail="Benefit not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(benefit, key, value)
    db.commit()
    db.refresh(benefit)
    return benefit


@router.delete("/{card_id}/benefits/{benefit_id}", status_code=204)
def delete_benefit(card_id: int, benefit_id: int, db: Session = Depends(get_db)):
    benefit = db.query(Benefit).filter(Benefit.id == benefit_id, Benefit.card_id == card_id).first()
    if not benefit:
        raise HTTPException(status_code=404, detail="Benefit not found")
    db.delete(benefit)
    db.commit()


@router.put("/{card_id}/benefits/reorder", status_code=200)
def reorder_benefits(card_id: int, benefit_ids: list[int], db: Session = Depends(get_db)):
    for idx, bid in enumerate(benefit_ids):
        benefit = db.query(Benefit).filter(Benefit.id == bid, Benefit.card_id == card_id).first()
        if benefit:
            benefit.sort_order = idx
    db.commit()
    return {"ok": True}


# --- Signup Bonus ---
@router.patch("/{card_id}/signup-bonus", response_model=SignupBonusOut)
def update_signup_bonus(card_id: int, payload: dict, db: Session = Depends(get_db)):
    card = db.get(CreditCard, card_id)
    if not card or not card.signup_bonus:
        raise HTTPException(status_code=404, detail="Signup bonus not found")
    for key, value in payload.items():
        if hasattr(card.signup_bonus, key):
            setattr(card.signup_bonus, key, value)
    db.commit()
    db.refresh(card.signup_bonus)
    return card.signup_bonus
