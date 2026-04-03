"""Seed the database with sample credit card data."""
from datetime import date
from app.database import engine, Base, SessionLocal
from app.models.models import CreditCard, CashbackRule, Benefit, SignupBonus, RewardProgram, CardNetwork, RewardType, SpendingCategory, BenefitCategory, ResetPeriod

Base.metadata.create_all(bind=engine)
db = SessionLocal()

# Clear existing data
db.query(SignupBonus).delete()
db.query(Benefit).delete()
db.query(CashbackRule).delete()
db.query(CreditCard).delete()
db.query(RewardProgram).delete()
db.commit()

# --- Reward Programs (美卡论坛 valuations from uscreditcardguide.com/miles-and-points-value/) ---
programs = {
    "chase_ur": RewardProgram(name="Chase Ultimate Rewards", currency_name="points", cents_per_point=1.6, issuer="Chase"),
    "amex_mr": RewardProgram(name="Amex Membership Rewards", currency_name="points", cents_per_point=1.6, issuer="American Express"),
    "capital_one": RewardProgram(name="Capital One Miles", currency_name="miles", cents_per_point=1.1, issuer="Capital One"),
    "citi_ty": RewardProgram(name="Citi ThankYou Points", currency_name="points", cents_per_point=1.6, issuer="Citi"),
    "discover": RewardProgram(name="Discover Cashback Bonus", currency_name="cashback", cents_per_point=1.0, issuer="Discover"),
    "wells_fargo": RewardProgram(name="Wells Fargo Rewards", currency_name="points", cents_per_point=1.0, issuer="Wells Fargo"),
    "bofa": RewardProgram(name="Bank of America Preferred Rewards", currency_name="points", cents_per_point=1.0, issuer="Bank of America"),
    "us_bank": RewardProgram(name="US Bank Altitude Rewards", currency_name="points", cents_per_point=1.5, issuer="US Bank"),
    "hilton": RewardProgram(name="Hilton Honors", currency_name="points", cents_per_point=0.4, issuer="Hilton"),
    "marriott": RewardProgram(name="Marriott Bonvoy", currency_name="points", cents_per_point=0.7, issuer="Marriott"),
    "delta": RewardProgram(name="Delta SkyMiles", currency_name="miles", cents_per_point=1.3, issuer="Delta"),
    "united": RewardProgram(name="United MileagePlus", currency_name="miles", cents_per_point=1.5, issuer="United"),
    "aa": RewardProgram(name="American Airlines AAdvantage", currency_name="miles", cents_per_point=1.5, issuer="American Airlines"),
    "southwest": RewardProgram(name="Southwest Rapid Rewards", currency_name="points", cents_per_point=1.3, issuer="Southwest"),
    "hyatt": RewardProgram(name="World of Hyatt", currency_name="points", cents_per_point=1.6, issuer="Hyatt"),
    "ihg": RewardProgram(name="IHG One Rewards", currency_name="points", cents_per_point=0.5, issuer="IHG"),
    "bilt": RewardProgram(name="Bilt Rewards", currency_name="points", cents_per_point=1.6, issuer="Bilt"),
    "alaska": RewardProgram(name="Alaska Airlines Mileage Plan", currency_name="miles", cents_per_point=1.6, issuer="Alaska Airlines"),
}
for p in programs.values():
    db.add(p)
db.flush()

# --- Chase Sapphire Preferred ---
csp = CreditCard(
    name="Chase Sapphire Preferred",
    issuer="Chase",
    network=CardNetwork.VISA,
    last_four="4821",
    statement_balance=1890.00,
    payment_due_day=15,
    statement_close_day=18,
    annual_fee=95,
    reward_type=RewardType.POINTS,
    opened_date=date(2024, 3, 10),
    color="#1a5276",
    reward_program_id=programs["chase_ur"].id,
)
db.add(csp)
db.flush()

for cat, rate in [(SpendingCategory.DINING, 3), (SpendingCategory.TRAVEL, 2), (SpendingCategory.STREAMING, 3), (SpendingCategory.OTHER, 1)]:
    db.add(CashbackRule(card_id=csp.id, category=cat, reward_rate=rate))

db.add(Benefit(card_id=csp.id, name="DoorDash DashPass", description="Complimentary DashPass membership + $60 credits", annual_value=96, category=BenefitCategory.CREDITS, reset_period=ResetPeriod.ANNUAL, reset_date=date(2027, 3, 10)))
db.add(Benefit(card_id=csp.id, name="$50 Hotel Credit", description="Annual hotel credit via Chase Travel", annual_value=50, category=BenefitCategory.CREDITS, reset_period=ResetPeriod.ANNUAL, reset_date=date(2027, 3, 10)))
db.add(Benefit(card_id=csp.id, name="Trip Cancellation Insurance", description="Up to $10,000 per person", annual_value=0, category=BenefitCategory.INSURANCE, is_actionable=False))
db.add(Benefit(card_id=csp.id, name="Primary Car Rental Insurance", description="Primary CDW when renting for business", annual_value=0, category=BenefitCategory.INSURANCE, is_actionable=False))
db.add(Benefit(card_id=csp.id, name="Purchase Protection", description="Up to $500 per claim for 120 days", annual_value=0, category=BenefitCategory.SHOPPING, is_actionable=False))
db.add(SignupBonus(card_id=csp.id, bonus_description="60,000 points", spend_required=4000, spend_current=3200, time_limit_months=3, deadline=date(2024, 6, 10)))

# --- Amex Gold ---
gold = CreditCard(
    name="Amex Gold Card",
    issuer="American Express",
    network=CardNetwork.AMEX,
    last_four="7732",
    statement_balance=650.00,
    payment_due_day=22,
    statement_close_day=25,
    annual_fee=325,
    reward_type=RewardType.POINTS,
    opened_date=date(2023, 11, 5),
    color="#b7950b",
    reward_program_id=programs["amex_mr"].id,
)
db.add(gold)
db.flush()

db.add(CashbackRule(card_id=gold.id, category=SpendingCategory.DINING, reward_rate=4, annual_cap=50000, description="Per calendar year"))
db.add(CashbackRule(card_id=gold.id, category=SpendingCategory.GROCERIES, reward_rate=4, annual_cap=25000, description="Per calendar year"))
db.add(CashbackRule(card_id=gold.id, category=SpendingCategory.FLIGHTS, reward_rate=3, description="Booked directly with airlines"))
db.add(CashbackRule(card_id=gold.id, category=SpendingCategory.OTHER, reward_rate=1))

db.add(Benefit(card_id=gold.id, name="$120 Uber Cash", description="$10/month Uber Cash (US only)", annual_value=120, category=BenefitCategory.CREDITS, reset_period=ResetPeriod.MONTHLY, reset_date=date(2026, 5, 1)))
db.add(Benefit(card_id=gold.id, name="$120 Dining Credit", description="$10/month at Grubhub, Seamless, Cheesecake Factory, Wine.com, Goldbelly, Five Guys", annual_value=120, category=BenefitCategory.CREDITS, reset_period=ResetPeriod.MONTHLY, reset_date=date(2026, 5, 1)))
db.add(Benefit(card_id=gold.id, name="$100 Resy Credit", description="$50 every 6 months at Resy restaurants (US only)", annual_value=100, category=BenefitCategory.CREDITS, reset_period=ResetPeriod.SEMI_ANNUAL, reset_date=date(2026, 7, 1)))
db.add(Benefit(card_id=gold.id, name="$84 Dunkin' Credit", description="$7/month Dunkin' credit", annual_value=84, category=BenefitCategory.CREDITS, reset_period=ResetPeriod.MONTHLY, reset_date=date(2026, 5, 1)))
db.add(Benefit(card_id=gold.id, name="$100 Hotel Credit", description="Up to $100 credit at The Hotel Collection (2+ nights)", annual_value=100, category=BenefitCategory.CREDITS, reset_period=ResetPeriod.ANNUAL, reset_date=date(2026, 11, 5)))
db.add(Benefit(card_id=gold.id, name="Purchase Protection", description="Up to $10,000 per purchase for 90 days", annual_value=0, category=BenefitCategory.SHOPPING, is_actionable=False))
db.add(Benefit(card_id=gold.id, name="Extended Warranty", description="Up to 2 extra years on eligible warranties", annual_value=0, category=BenefitCategory.SHOPPING, is_actionable=False))

# --- Discover it ---
discover = CreditCard(
    name="Discover it Cash Back",
    issuer="Discover",
    network=CardNetwork.DISCOVER,
    last_four="3356",
    statement_balance=1520.00,
    payment_due_day=8,
    statement_close_day=11,
    annual_fee=0,
    reward_type=RewardType.CASHBACK,
    opened_date=date(2022, 6, 15),
    color="#f39c12",
    reward_program_id=programs["discover"].id,
)
db.add(discover)
db.flush()

db.add(CashbackRule(card_id=discover.id, category=SpendingCategory.GROCERIES, reward_rate=5, is_rotating=True, quarter=2, annual_cap=1500, description="Q2 2026 rotating category"))
db.add(CashbackRule(card_id=discover.id, category=SpendingCategory.OTHER, reward_rate=1))
db.add(Benefit(card_id=discover.id, name="Quarterly 5% Categories", description="5% on rotating categories each quarter (up to $1,500)", annual_value=0, category=BenefitCategory.CREDITS, reset_period=ResetPeriod.QUARTERLY, reset_date=date(2026, 7, 1)))
db.add(Benefit(card_id=discover.id, name="Cashback Match", description="Discover matches all cashback earned in the first year", annual_value=0, category=BenefitCategory.CREDITS, is_actionable=False))
db.add(Benefit(card_id=discover.id, name="Free FICO Score", description="Access to your FICO score on every statement", annual_value=0, category=BenefitCategory.LIFESTYLE, is_actionable=False))

# --- Citi Double Cash ---
citi = CreditCard(
    name="Citi Double Cash",
    issuer="Citi",
    network=CardNetwork.MASTERCARD,
    last_four="9104",
    statement_balance=200.00,
    payment_due_day=28,
    statement_close_day=1,
    annual_fee=0,
    reward_type=RewardType.CASHBACK,
    opened_date=date(2021, 9, 1),
    color="#5b2c6f",
    reward_program_id=programs["citi_ty"].id,
)
db.add(citi)
db.flush()

db.add(CashbackRule(card_id=citi.id, category=SpendingCategory.OTHER, reward_rate=2, description="1% on purchase + 1% on payment"))
db.add(Benefit(card_id=citi.id, name="Citi Entertainment", description="Access to presale tickets and events", annual_value=0, category=BenefitCategory.LIFESTYLE, is_actionable=False))
db.add(Benefit(card_id=citi.id, name="Extended Warranty", description="24 months extended on manufacturer's warranty", annual_value=0, category=BenefitCategory.SHOPPING, is_actionable=False))

# --- Chase Freedom Unlimited ---
cfu = CreditCard(
    name="Chase Freedom Unlimited",
    issuer="Chase",
    network=CardNetwork.VISA,
    last_four="6688",
    statement_balance=320.00,
    payment_due_day=3,
    statement_close_day=6,
    annual_fee=0,
    reward_type=RewardType.CASHBACK,
    opened_date=date(2023, 1, 20),
    color="#1e8449",
    reward_program_id=programs["chase_ur"].id,
)
db.add(cfu)
db.flush()

for cat, rate in [(SpendingCategory.DINING, 3), (SpendingCategory.DRUGSTORES, 3), (SpendingCategory.TRAVEL, 5), (SpendingCategory.OTHER, 1.5)]:
    db.add(CashbackRule(card_id=cfu.id, category=cat, reward_rate=rate))

db.add(Benefit(card_id=cfu.id, name="DoorDash DashPass", description="Complimentary DashPass for 1 year", annual_value=96, category=BenefitCategory.CREDITS, reset_period=ResetPeriod.ANNUAL, reset_date=date(2027, 1, 20)))
db.add(Benefit(card_id=cfu.id, name="Purchase Protection", description="Up to $500 per claim for 120 days", annual_value=0, category=BenefitCategory.SHOPPING, is_actionable=False))
db.add(Benefit(card_id=cfu.id, name="Extended Warranty", description="Extra year of manufacturer's warranty", annual_value=0, category=BenefitCategory.SHOPPING, is_actionable=False))

db.commit()
db.close()

print("Database seeded with 5 sample credit cards!")
