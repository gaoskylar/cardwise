from pydantic import BaseModel
from typing import Optional
from datetime import date
from app.models.models import CardNetwork, RewardType, SpendingCategory, BenefitCategory, ResetPeriod


# --- CashbackRule ---
class CashbackRuleBase(BaseModel):
    category: SpendingCategory
    reward_rate: float
    bonus_rate: float = 0
    is_rotating: bool = False
    quarter: Optional[int] = None
    annual_cap: Optional[float] = None
    description: Optional[str] = None

class CashbackRuleCreate(CashbackRuleBase):
    pass

class CashbackRuleUpdate(BaseModel):
    category: Optional[SpendingCategory] = None
    reward_rate: Optional[float] = None
    bonus_rate: Optional[float] = None
    is_rotating: Optional[bool] = None
    quarter: Optional[int] = None
    annual_cap: Optional[float] = None
    description: Optional[str] = None

class CashbackRuleOut(CashbackRuleBase):
    id: int
    card_id: int
    sort_order: int = 0
    model_config = {"from_attributes": True}


# --- Benefit ---
class BenefitBase(BaseModel):
    name: str
    category: BenefitCategory = BenefitCategory.OTHER
    description: Optional[str] = None
    annual_value: float = 0
    is_used: bool = False
    is_actionable: bool = True
    is_hidden: bool = False
    reset_period: ResetPeriod = ResetPeriod.NONE
    reset_date: Optional[date] = None

class BenefitCreate(BenefitBase):
    pass

class BenefitUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[BenefitCategory] = None
    description: Optional[str] = None
    annual_value: Optional[float] = None
    is_used: Optional[bool] = None
    is_actionable: Optional[bool] = None
    is_hidden: Optional[bool] = None
    reset_period: Optional[ResetPeriod] = None
    reset_date: Optional[date] = None

class BenefitOut(BenefitBase):
    id: int
    card_id: int
    sort_order: int = 0
    model_config = {"from_attributes": True}

class BenefitWithCard(BaseModel):
    id: int
    card_id: int
    card_name: str
    card_color: str
    name: str
    category: BenefitCategory
    description: Optional[str] = None
    annual_value: float
    period_value: float = 0
    reset_period: ResetPeriod = ResetPeriod.NONE
    is_used: bool
    is_actionable: bool = True
    is_hidden: bool = False
    reset_date: Optional[date] = None

class BenefitsSummary(BaseModel):
    total_value: float
    used_count: int
    total_count: int
    monthly_used: int
    monthly_total: int
    monthly_value_used: float
    monthly_value_total: float
    total_annual_fees: float
    benefits: list[BenefitWithCard]


# --- SignupBonus ---
class SignupBonusBase(BaseModel):
    bonus_description: str
    spend_required: float
    spend_current: float = 0
    time_limit_months: int = 3
    is_met: bool = False
    deadline: Optional[date] = None

class SignupBonusCreate(SignupBonusBase):
    pass

class SignupBonusOut(SignupBonusBase):
    id: int
    card_id: int
    model_config = {"from_attributes": True}


# --- Reward Program ---
class RewardProgramBase(BaseModel):
    name: str
    currency_name: str
    cents_per_point: float
    user_cents_per_point: Optional[float] = None
    issuer: str

class RewardProgramOut(RewardProgramBase):
    id: int
    model_config = {"from_attributes": True}

class RewardProgramUpdate(BaseModel):
    user_cents_per_point: Optional[float] = None


# --- CreditCard ---
class CreditCardBase(BaseModel):
    name: str
    issuer: str
    network: CardNetwork = CardNetwork.VISA
    last_four: Optional[str] = None
    statement_balance: float = 0
    balance_status: str = "current"
    payment_due_day: Optional[int] = None
    statement_close_day: Optional[int] = None
    annual_fee: float = 0
    annual_fee_waived_first_year: bool = False
    opened_date: Optional[date] = None
    reward_type: RewardType = RewardType.CASHBACK
    is_active: bool = True
    color: str = "#1a73e8"
    sort_order: int = 0
    reward_program_id: Optional[int] = None
    relationship_multiplier: float = 1.0

class CreditCardCreate(CreditCardBase):
    cashback_rules: list[CashbackRuleCreate] = []
    benefits: list[BenefitCreate] = []
    signup_bonus: Optional[SignupBonusCreate] = None

class CreditCardUpdate(BaseModel):
    name: Optional[str] = None
    issuer: Optional[str] = None
    network: Optional[CardNetwork] = None
    last_four: Optional[str] = None
    statement_balance: Optional[float] = None
    balance_status: Optional[str] = None
    payment_due_day: Optional[int] = None
    statement_close_day: Optional[int] = None
    annual_fee: Optional[float] = None
    annual_fee_waived_first_year: Optional[bool] = None
    opened_date: Optional[date] = None
    reward_type: Optional[RewardType] = None
    is_active: Optional[bool] = None
    color: Optional[str] = None
    sort_order: Optional[int] = None
    reward_program_id: Optional[int] = None
    relationship_multiplier: Optional[float] = None

class CreditCardOut(CreditCardBase):
    id: int
    cashback_rules: list[CashbackRuleOut] = []
    benefits: list[BenefitOut] = []
    signup_bonus: Optional[SignupBonusOut] = None
    reward_program: Optional[RewardProgramOut] = None
    model_config = {"from_attributes": True}


# --- Best Card Response ---
class BestCardRecommendation(BaseModel):
    card: CreditCardOut
    reward_rate: float
    effective_value: float  # cents per dollar spent (accounts for point valuation)
    category: SpendingCategory


class CategoryBestCards(BaseModel):
    category: SpendingCategory
    recommendations: list[BestCardRecommendation]


# --- Dashboard Summary ---
class UnusedBenefitItem(BaseModel):
    benefit_id: int
    card_id: int
    card_name: str
    card_color: str
    name: str
    description: Optional[str] = None
    category: BenefitCategory
    annual_value: float
    period_value: float
    reset_period: ResetPeriod
    reset_date: Optional[date] = None
    days_until_reset: Optional[int] = None

class ActiveSignupBonus(BaseModel):
    card_id: int
    card_name: str
    card_color: str
    bonus_description: str
    spend_required: float
    spend_current: float
    deadline: Optional[date] = None
    is_met: bool

class PendingCard(BaseModel):
    card_id: int
    card_name: str
    card_color: str

class DashboardSummary(BaseModel):
    active_cards: int
    total_annual_fees: float
    total_benefits_value: float
    unused_benefits_count: int
    pending_cards: list[PendingCard]
    upcoming_payments: list[dict]
    unused_benefits: list[UnusedBenefitItem]
    active_signup_bonuses: list[ActiveSignupBonus]
