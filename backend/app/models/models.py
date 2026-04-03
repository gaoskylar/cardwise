from sqlalchemy import Column, Integer, String, Float, Date, Boolean, ForeignKey, Enum as SAEnum
from sqlalchemy.orm import relationship
import enum
from app.database import Base


class CardNetwork(str, enum.Enum):
    VISA = "visa"
    MASTERCARD = "mastercard"
    AMEX = "amex"
    DISCOVER = "discover"
    OTHER = "other"


class RewardType(str, enum.Enum):
    CASHBACK = "cashback"
    POINTS = "points"
    MILES = "miles"


class BenefitCategory(str, enum.Enum):
    TRAVEL = "travel"
    DINING = "dining"
    CREDITS = "credits"
    INSURANCE = "insurance"
    LOUNGE = "lounge"
    HOTEL = "hotel"
    SHOPPING = "shopping"
    STREAMING = "streaming"
    LIFESTYLE = "lifestyle"
    OTHER = "other"


class RewardProgram(Base):
    __tablename__ = "reward_programs"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False, unique=True)  # e.g. "Chase Ultimate Rewards"
    currency_name = Column(String, nullable=False)  # e.g. "points", "miles"
    cents_per_point = Column(Float, nullable=False)  # consensus valuation
    user_cents_per_point = Column(Float, nullable=True)  # user override
    issuer = Column(String, nullable=False)  # e.g. "Chase"

    cards = relationship("CreditCard", back_populates="reward_program")

    @property
    def effective_cpp(self) -> float:
        return self.user_cents_per_point if self.user_cents_per_point is not None else self.cents_per_point


class CreditCard(Base):
    __tablename__ = "credit_cards"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)  # e.g. "Chase Sapphire Preferred"
    issuer = Column(String, nullable=False)  # e.g. "Chase"
    network = Column(SAEnum(CardNetwork), default=CardNetwork.VISA)
    last_four = Column(String(4), nullable=True)
    statement_balance = Column(Float, default=0)
    balance_status = Column(String, default="current")  # "current" or "pending"
    payment_due_day = Column(Integer, nullable=True)  # day of month (1-31)
    statement_close_day = Column(Integer, nullable=True)
    annual_fee = Column(Float, default=0)
    annual_fee_waived_first_year = Column(Boolean, default=False)
    opened_date = Column(Date, nullable=True)
    reward_type = Column(SAEnum(RewardType), default=RewardType.CASHBACK)
    is_active = Column(Boolean, default=True)
    color = Column(String, default="#1a73e8")  # for UI display
    sort_order = Column(Integer, default=0)
    reward_program_id = Column(Integer, ForeignKey("reward_programs.id"), nullable=True)
    relationship_multiplier = Column(Float, default=1.0)  # e.g. BofA Preferred Rewards 1.75x
    # Relationships
    cashback_rules = relationship("CashbackRule", back_populates="card", cascade="all, delete-orphan")
    benefits = relationship("Benefit", back_populates="card", cascade="all, delete-orphan")
    signup_bonus = relationship("SignupBonus", back_populates="card", uselist=False, cascade="all, delete-orphan")
    reward_program = relationship("RewardProgram", back_populates="cards")


class SpendingCategory(str, enum.Enum):
    DINING = "dining"
    GROCERIES = "groceries"
    GAS = "gas"
    TRAVEL = "travel"
    FLIGHTS = "flights"
    HOTELS = "hotels"
    ONLINE_SHOPPING = "online_shopping"
    STREAMING = "streaming"
    DRUGSTORES = "drugstores"
    HOME_IMPROVEMENT = "home_improvement"
    TRANSIT = "transit"
    ENTERTAINMENT = "entertainment"
    UTILITIES = "utilities"
    PHONE = "phone"
    GYM = "gym"
    OTHER = "other"


class CashbackRule(Base):
    __tablename__ = "cashback_rules"

    id = Column(Integer, primary_key=True, index=True)
    card_id = Column(Integer, ForeignKey("credit_cards.id"), nullable=False)
    category = Column(SAEnum(SpendingCategory), nullable=False)
    reward_rate = Column(Float, nullable=False)  # base rate, affected by relationship multiplier
    bonus_rate = Column(Float, default=0)  # additional rate, NOT affected by multiplier
    is_rotating = Column(Boolean, default=False)  # quarterly rotating category
    quarter = Column(Integer, nullable=True)  # 1-4 if rotating
    annual_cap = Column(Float, nullable=True)  # max spend for this rate
    description = Column(String, nullable=True)
    sort_order = Column(Integer, default=0)

    card = relationship("CreditCard", back_populates="cashback_rules")


class ResetPeriod(str, enum.Enum):
    MONTHLY = "monthly"
    QUARTERLY = "quarterly"
    SEMI_ANNUAL = "semi_annual"
    ANNUAL = "annual"
    NONE = "none"


class Benefit(Base):
    __tablename__ = "benefits"

    id = Column(Integer, primary_key=True, index=True)
    card_id = Column(Integer, ForeignKey("credit_cards.id"), nullable=False)
    name = Column(String, nullable=False)
    category = Column(SAEnum(BenefitCategory, values_callable=lambda x: [e.value for e in x]), default=BenefitCategory.OTHER)
    description = Column(String, nullable=True)
    annual_value = Column(Float, default=0)
    is_used = Column(Boolean, default=False)
    is_actionable = Column(Boolean, default=True)  # False = passive perk (insurance, warranty)
    is_hidden = Column(Boolean, default=False)  # Hidden from dashboard, still visible in detail/benefits page
    reset_period = Column(SAEnum(ResetPeriod, values_callable=lambda x: [e.value for e in x]), default=ResetPeriod.NONE)
    reset_date = Column(Date, nullable=True)  # next reset date
    sort_order = Column(Integer, default=0)

    card = relationship("CreditCard", back_populates="benefits")


class SignupBonus(Base):
    __tablename__ = "signup_bonuses"

    id = Column(Integer, primary_key=True, index=True)
    card_id = Column(Integer, ForeignKey("credit_cards.id"), nullable=False)
    bonus_description = Column(String, nullable=False)  # e.g. "80,000 points"
    spend_required = Column(Float, nullable=False)  # e.g. 4000
    spend_current = Column(Float, default=0)
    time_limit_months = Column(Integer, default=3)
    is_met = Column(Boolean, default=False)
    deadline = Column(Date, nullable=True)

    card = relationship("CreditCard", back_populates="signup_bonus")
