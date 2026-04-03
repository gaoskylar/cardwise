from datetime import date, timedelta
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.models import CreditCard, SpendingCategory, CashbackRule, RewardType, ResetPeriod
from app.schemas.schemas import (
    DashboardSummary, BestCardRecommendation, CategoryBestCards, CreditCardOut,
    UnusedBenefitItem, ActiveSignupBonus, PendingCard,
)

router = APIRouter(prefix="/api", tags=["dashboard"])


def _calc_effective_value(rule: CashbackRule) -> float:
    """Calculate cents-per-dollar-spent: base_rate * multiplier + bonus_rate.
    Cashback: (reward_rate * mult + bonus_rate).
    Points/miles: (reward_rate * mult + bonus_rate) * cents_per_point.
    """
    card = rule.card
    mult = card.relationship_multiplier or 1.0
    total_rate = rule.reward_rate * mult + (rule.bonus_rate or 0)
    if card.reward_type == RewardType.CASHBACK:
        return total_rate
    if card.reward_program:
        cpp = card.reward_program.user_cents_per_point if card.reward_program.user_cents_per_point is not None else card.reward_program.cents_per_point
        return total_rate * cpp
    return total_rate


def _make_rec(rule: CashbackRule, category: SpendingCategory) -> BestCardRecommendation:
    return BestCardRecommendation(
        card=CreditCardOut.model_validate(rule.card),
        reward_rate=rule.reward_rate + (rule.bonus_rate or 0),
        effective_value=round(_calc_effective_value(rule), 2),
        category=category,
    )


@router.get("/dashboard", response_model=DashboardSummary)
def get_dashboard(db: Session = Depends(get_db)):
    cards = db.query(CreditCard).filter(CreditCard.is_active == True).all()

    # Upcoming payments
    today = date.today()
    upcoming = []
    for c in cards:
        if c.payment_due_day and c.statement_balance > 0:
            due = date(today.year, today.month, min(c.payment_due_day, 28))
            if due < today:
                month = today.month + 1 if today.month < 12 else 1
                year = today.year if today.month < 12 else today.year + 1
                due = date(year, month, min(c.payment_due_day, 28))
            days_until = (due - today).days
            if days_until <= 30:
                upcoming.append({
                    "card_id": c.id,
                    "card_name": c.name,
                    "card_color": c.color,
                    "due_date": due.isoformat(),
                    "amount": c.statement_balance,
                    "days_until": days_until,
                })
    upcoming.sort(key=lambda x: x["days_until"])

    # Benefits
    total_fees = sum(c.annual_fee for c in cards)
    total_benefits = sum(sum(b.annual_value for b in c.benefits) for c in cards)

    # Unused benefits
    unused_benefits = []
    for c in cards:
        for b in c.benefits:
            if b.is_actionable and not b.is_used and not b.is_hidden and b.annual_value > 0:
                period_divisors = {
                    ResetPeriod.MONTHLY: 12,
                    ResetPeriod.QUARTERLY: 4,
                    ResetPeriod.SEMI_ANNUAL: 2,
                    ResetPeriod.ANNUAL: 1,
                    ResetPeriod.NONE: 1,
                }
                pv = round(b.annual_value / period_divisors.get(b.reset_period, 1), 2)
                days_left = (b.reset_date - today).days if b.reset_date else None
                unused_benefits.append(UnusedBenefitItem(
                    benefit_id=b.id,
                    card_id=c.id,
                    card_name=c.name,
                    card_color=c.color,
                    name=b.name,
                    description=b.description,
                    category=b.category,
                    annual_value=b.annual_value,
                    period_value=pv,
                    reset_period=b.reset_period,
                    reset_date=b.reset_date,
                    days_until_reset=days_left,
                ))
    # Sort by expiring soonest first (null dates at end)
    unused_benefits.sort(key=lambda x: x.days_until_reset if x.days_until_reset is not None else 9999)

    # Active signup bonuses
    active_bonuses = []
    for c in cards:
        if c.signup_bonus and not c.signup_bonus.is_met:
            active_bonuses.append(ActiveSignupBonus(
                card_id=c.id,
                card_name=c.name,
                card_color=c.color,
                bonus_description=c.signup_bonus.bonus_description,
                spend_required=c.signup_bonus.spend_required,
                spend_current=c.signup_bonus.spend_current,
                deadline=c.signup_bonus.deadline,
                is_met=c.signup_bonus.is_met,
            ))

    # Pending cards (need statement balance update)
    pending_cards = [
        PendingCard(card_id=c.id, card_name=c.name, card_color=c.color)
        for c in cards if c.balance_status == "pending"
    ]

    return DashboardSummary(
        active_cards=len(cards),
        total_annual_fees=total_fees,
        total_benefits_value=total_benefits,
        unused_benefits_count=len(unused_benefits),
        pending_cards=pending_cards,
        upcoming_payments=upcoming,
        unused_benefits=unused_benefits,
        active_signup_bonuses=active_bonuses,
    )


@router.get("/best-card/{category}", response_model=list[BestCardRecommendation])
def best_card_for_category(category: SpendingCategory, db: Session = Depends(get_db)):
    """Find the best card(s) for a given spending category, ranked by effective value."""
    rules = (
        db.query(CashbackRule)
        .join(CreditCard)
        .filter(
            CashbackRule.category == category,
            CreditCard.is_active == True,
        )
        .all()
    )

    results = []
    for rule in rules:
        results.append(_make_rec(rule, category))

    if category != SpendingCategory.OTHER:
        base_rules = (
            db.query(CashbackRule)
            .join(CreditCard)
            .filter(
                CashbackRule.category == SpendingCategory.OTHER,
                CreditCard.is_active == True,
            )
            .all()
        )
        existing_card_ids = {r.card.id for r in results}
        for rule in base_rules:
            if rule.card_id not in existing_card_ids:
                results.append(_make_rec(rule, category))

    results.sort(key=lambda x: x.effective_value, reverse=True)
    return results


@router.get("/best-cards/all", response_model=list[CategoryBestCards])
def best_cards_all_categories(db: Session = Depends(get_db)):
    """Get top 3 best cards for every spending category."""
    all_rules = (
        db.query(CashbackRule)
        .join(CreditCard)
        .filter(CreditCard.is_active == True)
        .order_by(CashbackRule.reward_rate.desc())
        .all()
    )

    # Build lookup: category -> list of (card, rate)
    cat_rules: dict[SpendingCategory, list[tuple]] = {}
    for rule in all_rules:
        cat_rules.setdefault(rule.category, []).append(rule)

    # Base rates from "other" category
    base_rules = cat_rules.get(SpendingCategory.OTHER, [])

    results = []
    for category in SpendingCategory:
        recs: list[BestCardRecommendation] = []
        seen_card_ids: set[int] = set()

        # Category-specific rules first
        for rule in cat_rules.get(category, []):
            if rule.card_id not in seen_card_ids:
                recs.append(_make_rec(rule, category))
                seen_card_ids.add(rule.card_id)

        # Fill with base rate cards if not already included
        if category != SpendingCategory.OTHER:
            for rule in base_rules:
                if rule.card_id not in seen_card_ids:
                    recs.append(_make_rec(rule, category))
                    seen_card_ids.add(rule.card_id)

        recs.sort(key=lambda x: x.effective_value, reverse=True)
        results.append(CategoryBestCards(
            category=category,
            recommendations=recs[:3],
        ))

    return results


@router.get("/categories", response_model=list[str])
def list_categories():
    return [c.value for c in SpendingCategory]
