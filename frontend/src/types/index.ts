export type CardNetwork = "visa" | "mastercard" | "amex" | "discover" | "other";
export type RewardType = "cashback" | "points" | "miles";

export type BenefitCategory =
  | "travel" | "dining" | "credits" | "insurance" | "lounge"
  | "hotel" | "shopping" | "streaming" | "lifestyle" | "other";

export const BENEFIT_CATEGORY_LABELS: Record<BenefitCategory, string> = {
  travel: "Travel",
  dining: "Dining",
  credits: "Statement Credits",
  insurance: "Insurance & Protection",
  lounge: "Airport Lounges",
  hotel: "Hotel Perks",
  shopping: "Shopping",
  streaming: "Streaming & Entertainment",
  lifestyle: "Lifestyle",
  other: "Other",
};

export const BENEFIT_CATEGORY_ORDER: BenefitCategory[] = [
  "credits", "dining", "travel", "lounge", "hotel",
  "streaming", "shopping", "insurance", "lifestyle", "other",
];

export type SpendingCategory =
  | "dining" | "groceries" | "gas" | "travel" | "flights" | "hotels"
  | "online_shopping" | "streaming" | "drugstores" | "home_improvement"
  | "transit" | "entertainment" | "utilities" | "phone" | "gym" | "other";

export const CATEGORY_LABELS: Record<SpendingCategory, string> = {
  dining: "Dining",
  groceries: "Groceries",
  gas: "Gas",
  travel: "Travel",
  flights: "Flights",
  hotels: "Hotels",
  online_shopping: "Online Shopping",
  streaming: "Streaming",
  drugstores: "Drugstores",
  home_improvement: "Home Improvement",
  transit: "Transit",
  entertainment: "Entertainment",
  utilities: "Utilities",
  phone: "Phone",
  gym: "Gym",
  other: "Everything Else",
};

export type ResetPeriod = "monthly" | "quarterly" | "semi_annual" | "annual" | "none";

export interface CashbackRule {
  id: number;
  card_id: number;
  category: SpendingCategory;
  reward_rate: number;
  bonus_rate: number;
  is_rotating: boolean;
  quarter: number | null;
  annual_cap: number | null;
  description: string | null;
  sort_order: number;
}

export interface Benefit {
  id: number;
  card_id: number;
  name: string;
  category: BenefitCategory;
  description: string | null;
  annual_value: number;
  is_used: boolean;
  is_actionable: boolean;
  is_hidden: boolean;
  reset_period: ResetPeriod;
  reset_date: string | null;
  sort_order: number;
}

export interface BenefitWithCard {
  id: number;
  card_id: number;
  card_name: string;
  card_color: string;
  name: string;
  category: BenefitCategory;
  description: string | null;
  annual_value: number;
  is_used: boolean;
  is_actionable: boolean;
  is_hidden: boolean;
  period_value: number;
  reset_period: ResetPeriod;
  reset_date: string | null;
}

export interface BenefitsSummary {
  total_value: number;
  used_count: number;
  total_count: number;
  monthly_used: number;
  monthly_total: number;
  monthly_value_used: number;
  monthly_value_total: number;
  total_annual_fees: number;
  benefits: BenefitWithCard[];
}

export interface CardTemplate {
  template_id: string;
  name: string;
  issuer: string;
  network: CardNetwork;
  annual_fee: number;
  reward_type: RewardType;
  color: string;
  cashback_rules: { category: string; reward_rate: number; is_rotating?: boolean; annual_cap?: number; description?: string }[];
  benefits: { name: string; description: string; annual_value: number; category: BenefitCategory }[];
  signup_bonus?: { bonus_description: string; spend_required: number; time_limit_months: number };
}

export interface SignupBonus {
  id: number;
  card_id: number;
  bonus_description: string;
  spend_required: number;
  spend_current: number;
  time_limit_months: number;
  is_met: boolean;
  deadline: string | null;
}

export interface RewardProgram {
  id: number;
  name: string;
  currency_name: string;
  cents_per_point: number;
  user_cents_per_point: number | null;
  issuer: string;
}

export interface CreditCard {
  id: number;
  name: string;
  issuer: string;
  network: CardNetwork;
  last_four: string | null;
  statement_balance: number;
  balance_status: string;
  payment_due_day: number | null;
  statement_close_day: number | null;
  annual_fee: number;
  annual_fee_waived_first_year: boolean;
  opened_date: string | null;
  reward_type: RewardType;
  is_active: boolean;
  color: string;
  sort_order: number;
  reward_program_id: number | null;
  relationship_multiplier: number;
  cashback_rules: CashbackRule[];
  benefits: Benefit[];
  signup_bonus: SignupBonus | null;
  reward_program: RewardProgram | null;
}

export interface UnusedBenefitItem {
  benefit_id: number;
  card_id: number;
  card_name: string;
  card_color: string;
  name: string;
  description: string | null;
  category: BenefitCategory;
  annual_value: number;
  period_value: number;
  reset_period: ResetPeriod;
  reset_date: string | null;
  days_until_reset: number | null;
}

export interface ActiveSignupBonus {
  card_id: number;
  card_name: string;
  card_color: string;
  bonus_description: string;
  spend_required: number;
  spend_current: number;
  deadline: string | null;
  is_met: boolean;
}

export interface PendingCard {
  card_id: number;
  card_name: string;
  card_color: string;
}

export interface DashboardSummary {
  active_cards: number;
  total_annual_fees: number;
  total_benefits_value: number;
  unused_benefits_count: number;
  pending_cards: PendingCard[];
  upcoming_payments: {
    card_id: number;
    card_name: string;
    card_color: string;
    due_date: string;
    amount: number;
    days_until: number;
  }[];
  unused_benefits: UnusedBenefitItem[];
  active_signup_bonuses: ActiveSignupBonus[];
}

export interface BestCardRecommendation {
  card: CreditCard;
  reward_rate: number;
  effective_value: number;
  category: SpendingCategory;
}

export interface CategoryBestCards {
  category: SpendingCategory;
  recommendations: BestCardRecommendation[];
}
