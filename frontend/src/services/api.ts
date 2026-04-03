import axios from "axios";
import type {
  CreditCard,
  DashboardSummary,
  BestCardRecommendation,
  CategoryBestCards,
  BenefitsSummary,
  CardTemplate,
  SpendingCategory,
  RewardProgram,
} from "../types";

const api = axios.create({
  baseURL: "http://localhost:8000/api",
});

// Cards
export const getCards = () => api.get<CreditCard[]>("/cards/").then((r) => r.data);
export const getCard = (id: number) => api.get<CreditCard>(`/cards/${id}`).then((r) => r.data);
export const createCard = (data: Partial<CreditCard>) => api.post<CreditCard>("/cards/", data).then((r) => r.data);
export const updateCard = (id: number, data: Partial<CreditCard>) => api.patch<CreditCard>(`/cards/${id}`, data).then((r) => r.data);
export const deleteCard = (id: number) => api.delete(`/cards/${id}`);
export const reorderCards = (cardIds: number[]) => api.put("/cards/reorder", cardIds);

// Cashback Rules
export const addCashbackRule = (cardId: number, data: any) => api.post(`/cards/${cardId}/cashback-rules`, data).then((r) => r.data);
export const updateCashbackRule = (cardId: number, ruleId: number, data: any) => api.patch(`/cards/${cardId}/cashback-rules/${ruleId}`, data).then((r) => r.data);
export const deleteCashbackRule = (cardId: number, ruleId: number) => api.delete(`/cards/${cardId}/cashback-rules/${ruleId}`);
export const reorderCashbackRules = (cardId: number, ruleIds: number[]) => api.put(`/cards/${cardId}/cashback-rules/reorder`, ruleIds);

// Benefits
export const addBenefit = (cardId: number, data: any) => api.post(`/cards/${cardId}/benefits`, data).then((r) => r.data);
export const updateBenefit = (cardId: number, benefitId: number, data: any) => api.patch(`/cards/${cardId}/benefits/${benefitId}`, data).then((r) => r.data);
export const deleteBenefit = (cardId: number, benefitId: number) => api.delete(`/cards/${cardId}/benefits/${benefitId}`);
export const reorderBenefits = (cardId: number, benefitIds: number[]) => api.put(`/cards/${cardId}/benefits/reorder`, benefitIds);
export const updateSignupBonus = (cardId: number, data: any) => api.patch(`/cards/${cardId}/signup-bonus`, data).then((r) => r.data);

// Dashboard
export const getDashboard = () => api.get<DashboardSummary>("/dashboard").then((r) => r.data);

// Best Card
export const getBestCard = (category: SpendingCategory) => api.get<BestCardRecommendation[]>(`/best-card/${category}`).then((r) => r.data);
export const getBestCardsAll = () => api.get<CategoryBestCards[]>("/best-cards/all").then((r) => r.data);

// Categories
export const getCategories = () => api.get<string[]>("/categories").then((r) => r.data);

// All Benefits
export const getAllBenefits = (params?: { category?: string; is_used?: boolean }) =>
  api.get<BenefitsSummary>("/benefits/", { params }).then((r) => r.data);

// Card Templates
export const getCardTemplates = () => api.get<CardTemplate[]>("/card-templates/").then((r) => r.data);

// Reward Programs
export const getRewardPrograms = () => api.get<RewardProgram[]>("/reward-programs/").then((r) => r.data);
export const updateRewardProgram = (id: number, data: { user_cents_per_point: number | null }) => api.patch<RewardProgram>(`/reward-programs/${id}`, data).then((r) => r.data);
export const resetRewardProgramValuation = (id: number) => api.post<RewardProgram>(`/reward-programs/${id}/reset-valuation`).then((r) => r.data);
