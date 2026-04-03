import { useEffect, useState, useCallback } from "react";
import { getDashboard, getBestCardsAll, updateBenefit, updateSignupBonus, updateCard } from "../services/api";
import { useSettings } from "../context/SettingsContext";
import type { DashboardSummary, CategoryBestCards, SpendingCategory } from "../types";
import { CATEGORY_LABELS } from "../types";
import {
  CreditCard, Gift, Trophy, AlertCircle, AlertTriangle, Clock, Settings, Pencil, X, Plus,
  Utensils, ShoppingCart, Fuel, Plane, Hotel, ShoppingBag, Tv,
  Pill, Home, Train, Ticket, Zap, Phone, Dumbbell, Globe, Ellipsis,
} from "lucide-react";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, useSortable, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

const fmt = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
const fmtFull = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const CATEGORY_ICONS: Record<SpendingCategory, React.ReactNode> = {
  dining: <Utensils size={16} />,
  groceries: <ShoppingCart size={16} />,
  gas: <Fuel size={16} />,
  travel: <Globe size={16} />,
  flights: <Plane size={16} />,
  hotels: <Hotel size={16} />,
  online_shopping: <ShoppingBag size={16} />,
  streaming: <Tv size={16} />,
  drugstores: <Pill size={16} />,
  home_improvement: <Home size={16} />,
  transit: <Train size={16} />,
  entertainment: <Ticket size={16} />,
  utilities: <Zap size={16} />,
  phone: <Phone size={16} />,
  gym: <Dumbbell size={16} />,
  other: <Ellipsis size={16} />,
};

const STORAGE_KEY = "cardwise-dash-order";
const CATS_KEY = "cardwise-dash-categories";
const HIDDEN_KEY = "cardwise-dash-hidden";


const ALL_CATEGORIES: SpendingCategory[] = [
  "dining", "groceries", "gas", "travel", "flights", "hotels",
  "online_shopping", "streaming", "drugstores", "home_improvement",
  "transit", "entertainment", "utilities", "phone", "gym", "other",
];

function loadSelectedCategories(): SpendingCategory[] {
  try {
    const saved = localStorage.getItem(CATS_KEY);
    if (saved) return JSON.parse(saved);
  } catch { /* ignore */ }
  return ["dining", "groceries", "gas", "travel", "flights", "streaming"];
}

const ALL_MODULES = ["pending", "bonus", "payments", "benefits", "rewards"] as const;
const MODULE_LABELS: Record<string, string> = {
  pending: "Pending Updates",
  bonus: "Signup Bonus Progress",
  payments: "Upcoming Payments",
  benefits: "Unused Benefits",
  rewards: "Which Card to Use",
};

function loadOrder(): string[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return JSON.parse(saved);
  } catch { /* ignore */ }
  return ["pending", "bonus", "payments", "benefits", "rewards"];
}

function SortableModule({ id, children }: { id: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
    cursor: "grab",
  };
  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      {children}
    </div>
  );
}

export default function Dashboard() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [bestCards, setBestCards] = useState<CategoryBestCards[]>([]);
  const [order, setOrder] = useState(loadOrder);
  const [selectedCats, setSelectedCats] = useState<SpendingCategory[]>(loadSelectedCategories);
  const [editingCats, setEditingCats] = useState(false);
  const [editingDash, setEditingDash] = useState(false);
  const { showAsPercent } = useSettings();
  const [editingBonusId, setEditingBonusId] = useState<number | null>(null);
  const [editingBonusValue, setEditingBonusValue] = useState("");
  const [editingPendingId, setEditingPendingId] = useState<number | null>(null);
  const [pendingDraft, setPendingDraft] = useState("");
  const [hiddenModules, setHiddenModules] = useState<Set<string>>(() => {
    try { const s = localStorage.getItem(HIDDEN_KEY); if (s) return new Set(JSON.parse(s)); } catch {} return new Set();
  });

  const loadDashboard = () => getDashboard().then(setSummary).catch(() => {});

  useEffect(() => {
    loadDashboard();
    getBestCardsAll().then(setBestCards).catch(() => {});
  }, []);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setOrder((prev) => {
      // Ensure all modules are in the list before reordering
      const full = [...prev, ...ALL_MODULES.filter((id) => !prev.includes(id))];
      const oldIdx = full.indexOf(active.id as string);
      const newIdx = full.indexOf(over.id as string);
      if (oldIdx === -1 || newIdx === -1) return prev;
      const next = arrayMove(full, oldIdx, newIdx);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  if (!summary) return <p style={{ color: "var(--text-muted)" }}>Loading...</p>;

  const netValue = summary.total_benefits_value - summary.total_annual_fees;

  const hideModule = (id: string) => {
    setHiddenModules((prev) => {
      const next = new Set(prev);
      next.add(id);
      localStorage.setItem(HIDDEN_KEY, JSON.stringify([...next]));
      return next;
    });
  };

  const showModule = (id: string) => {
    setHiddenModules((prev) => {
      const next = new Set(prev);
      next.delete(id);
      localStorage.setItem(HIDDEN_KEY, JSON.stringify([...next]));
      return next;
    });
    // Ensure module is in the order list
    setOrder((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const toggleCat = (cat: SpendingCategory) => {
    setSelectedCats((prev) => {
      const next = prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat];
      localStorage.setItem(CATS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const filteredCategories = bestCards
    .filter((g) => selectedCats.includes(g.category) && g.recommendations.length > 0)
    .sort((a, b) => (b.recommendations[0]?.effective_value ?? 0) - (a.recommendations[0]?.effective_value ?? 0));

  const modules: Record<string, React.ReactNode> = {
    pending: summary.pending_cards.length > 0 ? (
      <div className="section">
        <h2><AlertTriangle size={18} style={{ marginRight: 8, verticalAlign: "text-bottom", color: "var(--warning)" }} />Pending Updates</h2>
        <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 12 }}>These cards passed their due date. Enter the new statement balance.</p>
        <div className="dash-payment-list">
          {summary.pending_cards.map((c) => (
            <div key={c.card_id} className="dash-payment-item">
              <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1 }}>
                <div className="dash-color-dot" style={{ background: c.card_color }} />
                <span style={{ fontWeight: 500 }}>{c.card_name}</span>
              </div>
              {editingPendingId === c.card_id ? (
                <form onSubmit={async (e) => {
                  e.preventDefault();
                  await updateCard(c.card_id, { statement_balance: Number(pendingDraft) || 0, balance_status: "current" });
                  setEditingPendingId(null);
                  loadDashboard();
                }} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ color: "var(--text-muted)" }}>$</span>
                  <input
                    type="number" step="0.01" value={pendingDraft}
                    onChange={(e) => setPendingDraft(e.target.value)}
                    autoFocus
                    style={{ width: 90, padding: "4px 8px", background: "var(--bg)", border: "1px solid var(--primary)", borderRadius: 4, color: "var(--text)", fontSize: 13 }}
                    placeholder="0.00"
                  />
                  <button type="submit" className="btn btn-primary" style={{ padding: "4px 10px", fontSize: 12 }}>Save</button>
                </form>
              ) : (
                <button
                  className="btn btn-ghost" style={{ padding: "4px 12px", fontSize: 12, color: "var(--warning)" }}
                  onClick={() => { setEditingPendingId(c.card_id); setPendingDraft(""); }}
                >Update</button>
              )}
            </div>
          ))}
        </div>
      </div>
    ) : null,

    bonus: summary.active_signup_bonuses.length > 0 ? (
      <div className="section">
        <h2><Trophy size={18} style={{ marginRight: 8, verticalAlign: "text-bottom" }} />Signup Bonus Progress</h2>
        <div className="dash-bonus-list">
          {summary.active_signup_bonuses.map((bonus) => {
            const progress = bonus.spend_required > 0 ? (bonus.spend_current / bonus.spend_required) * 100 : 0;
            const remaining = bonus.spend_required - bonus.spend_current;
            const isEditing = editingBonusId === bonus.card_id;
            return (
              <div key={bonus.card_id} className="dash-bonus-item">
                <div className="dash-bonus-header">
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div className="dash-color-dot" style={{ background: bonus.card_color }} />
                    <span style={{ fontWeight: 600 }}>{bonus.card_name}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="dash-bonus-reward">{bonus.bonus_description}</span>
                    <span
                      className={`badge ${bonus.is_met ? "badge-success" : "badge-warning"}`}
                      style={{ cursor: "pointer", fontSize: 11, padding: "2px 8px" }}
                      onClick={async () => {
                        await updateSignupBonus(bonus.card_id, { is_met: !bonus.is_met });
                        loadDashboard();
                      }}
                    >
                      {bonus.is_met ? "Done" : "Active"}
                    </span>
                  </div>
                </div>
                {isEditing ? (
                  <form onSubmit={async (e) => {
                    e.preventDefault();
                    const val = Number(editingBonusValue) || 0;
                    const completed = val >= bonus.spend_required;
                    await updateSignupBonus(bonus.card_id, { spend_current: val, ...(completed ? { is_met: true } : {}) });
                    setEditingBonusId(null);
                    loadDashboard();
                  }} style={{ marginTop: 8 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ color: "var(--text-muted)", fontSize: 13 }}>Spent $</span>
                      <input
                        type="number"
                        step="0.01"
                        value={editingBonusValue}
                        onChange={(e) => setEditingBonusValue(e.target.value)}
                        autoFocus
                        style={{ flex: 1, padding: "6px 10px", background: "var(--surface)", border: "1px solid var(--primary)", borderRadius: 6, color: "var(--text)", fontSize: 14 }}
                      />
                      <span style={{ color: "var(--text-muted)", fontSize: 13 }}>of {fmtFull(bonus.spend_required)}</span>
                      <button type="submit" className="btn btn-primary" style={{ padding: "6px 14px", fontSize: 13 }}>Save</button>
                      <button type="button" className="btn btn-ghost" style={{ padding: "6px 10px", fontSize: 13 }} onClick={() => setEditingBonusId(null)}>Cancel</button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div
                      className="utilization-bar"
                      style={{ marginTop: 8, cursor: "pointer" }}
                      onClick={() => { setEditingBonusId(bonus.card_id); setEditingBonusValue(String(bonus.spend_current)); }}
                      title="Click to update spend"
                    >
                      <div className="fill" style={{ width: `${Math.min(progress, 100)}%`, background: progress >= 100 ? "var(--success)" : "var(--primary)" }} />
                    </div>
                    <div className="dash-bonus-footer">
                      <span>{fmtFull(bonus.spend_current)} / {fmtFull(bonus.spend_required)} spent</span>
                      <span style={{ color: "var(--text-muted)" }}>
                        {remaining > 0 ? `${fmtFull(remaining)} to go` : "Goal met!"}{bonus.deadline && ` · Due ${bonus.deadline}`}
                      </span>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    ) : null,

    payments: (
      <div className="section">
        <h2><Clock size={18} style={{ marginRight: 8, verticalAlign: "text-bottom" }} />Upcoming Payments</h2>
        {summary.upcoming_payments.length === 0 ? (
          <p style={{ color: "var(--text-muted)", fontSize: 14 }}>No upcoming payments</p>
        ) : (
          <div className="dash-payment-list">
            {summary.upcoming_payments.map((p) => (
              <div key={p.card_id} className="dash-payment-item">
                <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1 }}>
                  <div className="dash-color-dot" style={{ background: p.card_color }} />
                  <span style={{ fontWeight: 500 }}>{p.card_name}</span>
                </div>
                <span className={`badge ${p.days_until <= 3 ? "badge-danger" : p.days_until <= 7 ? "badge-warning" : "badge-success"}`}>
                  {p.days_until}d
                </span>
                <span style={{ fontWeight: 600, minWidth: 70, textAlign: "right" }}>{fmtFull(p.amount)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    ),

    benefits: (
      <div className="section">
        <h2><Gift size={18} style={{ marginRight: 8, verticalAlign: "text-bottom" }} />Unused Benefits</h2>
        {summary.unused_benefits.length === 0 ? (
          <p style={{ color: "var(--text-muted)", fontSize: 14 }}>All benefits used!</p>
        ) : (
          <div className="dash-benefit-list">
            {summary.unused_benefits.map((b) => (
              <div key={b.benefit_id} className="dash-benefit-item">
                <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, minWidth: 0 }}>
                  <div className="dash-color-dot" style={{ background: b.card_color }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 500, fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {b.name} <span style={{ fontWeight: 400, color: "var(--text-muted)" }}>· {b.card_name}</span>
                    </div>
                    {b.description && (
                      <div style={{ fontSize: 11, color: "var(--text-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{b.description}</div>
                    )}
                  </div>
                </div>
                {b.days_until_reset != null && (
                  <span className={`badge ${b.days_until_reset <= 3 ? "badge-danger" : b.days_until_reset <= 7 ? "badge-warning" : "badge-success"}`} style={{ fontSize: 11, padding: "2px 8px", flexShrink: 0 }}>
                    {b.days_until_reset <= 0 ? "Today" : b.days_until_reset === 1 ? "1d" : `${b.days_until_reset}d`}
                  </span>
                )}
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontWeight: 600, color: "var(--success)" }}>{fmtFull(b.period_value)}</div>
                    {b.reset_period !== "none" && b.reset_period !== "annual" && (
                      <div style={{ fontSize: 10, color: "var(--text-muted)" }}>/{b.reset_period === "monthly" ? "mo" : b.reset_period === "quarterly" ? "qtr" : "6mo"}</div>
                    )}
                  </div>
                  <span
                    className="badge badge-warning"
                    style={{ cursor: "pointer", fontSize: 11, padding: "3px 8px" }}
                    onClick={async () => {
                      await updateBenefit(b.card_id, b.benefit_id, { is_used: true });
                      setSummary((prev) => {
                        if (!prev) return prev;
                        return { ...prev, unused_benefits: prev.unused_benefits.filter((x) => x.benefit_id !== b.benefit_id), unused_benefits_count: prev.unused_benefits_count - 1 };
                      });
                    }}
                    title="Mark as used"
                  >Use</span>
                  <span
                    style={{ fontSize: 10, color: "var(--text-muted)", cursor: "pointer", opacity: 0.5 }}
                    onClick={async () => {
                      await updateBenefit(b.card_id, b.benefit_id, { is_hidden: true });
                      setSummary((prev) => {
                        if (!prev) return prev;
                        return { ...prev, unused_benefits: prev.unused_benefits.filter((x) => x.benefit_id !== b.benefit_id), unused_benefits_count: prev.unused_benefits_count - 1 };
                      });
                    }}
                    title="Hide from dashboard"
                  >hide</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    ),

    rewards: (
      <div className="section">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h2 style={{ margin: 0 }}>Which Card to Use</h2>
          <button
            className="btn btn-ghost"
            style={{ padding: "4px 8px" }}
            onClick={() => setEditingCats((v) => !v)}
            title="Edit categories"
          >
            <Settings size={16} />
          </button>
        </div>

        {editingCats && (
          <div className="dash-cat-picker">
            {ALL_CATEGORIES.map((cat) => (
              <label key={cat} className="dash-cat-chip" data-active={selectedCats.includes(cat)}>
                <input
                  type="checkbox"
                  checked={selectedCats.includes(cat)}
                  onChange={() => toggleCat(cat)}
                  style={{ display: "none" }}
                />
                {CATEGORY_ICONS[cat]}
                <span>{CATEGORY_LABELS[cat]}</span>
              </label>
            ))}
          </div>
        )}

        {filteredCategories.length === 0 ? (
          <p style={{ color: "var(--text-muted)", fontSize: 14 }}>
            {selectedCats.length === 0 ? "Click the gear to add categories" : "No cards with rules for selected categories"}
          </p>
        ) : (
          <div className="dash-rewards-list">
            {filteredCategories.map((group) => {
              const top = group.recommendations[0];
              return (
                <div key={group.category} className="dash-reward-row">
                  <div className="dash-reward-category">
                    <span className="dash-reward-icon">{CATEGORY_ICONS[group.category]}</span>
                    <span>{CATEGORY_LABELS[group.category]}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div className="dash-color-dot" style={{ background: top.card.color }} />
                    <span style={{ fontSize: 13 }}>{top.card.name}</span>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <span className="dash-reward-rate">
                      {top.card.reward_type === "cashback"
                        ? `${top.effective_value % 1 === 0 ? top.effective_value : parseFloat(top.effective_value.toFixed(2))}%`
                        : showAsPercent
                          ? `${top.effective_value % 1 === 0 ? top.effective_value : parseFloat(top.effective_value.toFixed(2))}%`
                          : `${parseFloat(top.effective_value.toFixed(1))}¢/$`}
                    </span>
                    {(top.card.relationship_multiplier > 1 || top.card.reward_type !== "cashback") && (
                      <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                        {top.card.reward_type === "cashback" ? `${top.reward_rate}% base` : `${top.reward_rate}x`}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    ),
  };

  // Ensure all known modules are in the order (append new ones)
  const fullOrder = [...order, ...ALL_MODULES.filter((id) => !order.includes(id))];
  const visibleOrder = fullOrder.filter((id) => modules[id] != null && !hiddenModules.has(id));
  const hiddenAvailable = ALL_MODULES.filter((id) => hiddenModules.has(id));

  return (
    <div>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h1>Dashboard</h1>
          <p>Your rewards at a glance</p>
        </div>
        <button
          className={`btn ${editingDash ? "btn-primary" : "btn-ghost"}`}
          onClick={() => setEditingDash((v) => !v)}
        >
          <Pencil size={14} /> {editingDash ? "Done" : "Edit"}
        </button>
      </div>

      {/* Stats bar — fixed */}
      <div className="dash-stats-bar">
        <div className="dash-stat">
          <CreditCard size={18} className="dash-stat-icon" />
          <div>
            <div className="dash-stat-value">{summary.active_cards}</div>
            <div className="dash-stat-label">Active Cards</div>
          </div>
        </div>
        <div className="dash-stat">
          <div>
            <div className="dash-stat-value">{fmt(summary.total_annual_fees)}</div>
            <div className="dash-stat-label">Annual Fees</div>
          </div>
        </div>
        <div className="dash-stat">
          <Gift size={18} className="dash-stat-icon" style={{ color: "var(--success)" }} />
          <div>
            <div className="dash-stat-value" style={{ color: "var(--success)" }}>{fmt(summary.total_benefits_value)}</div>
            <div className="dash-stat-label">Benefits Value</div>
          </div>
        </div>
        <div className="dash-stat">
          <div>
            <div className="dash-stat-value" style={{ color: netValue >= 0 ? "var(--success)" : "var(--danger)" }}>
              {netValue >= 0 ? "+" : ""}{fmt(netValue)}
            </div>
            <div className="dash-stat-label">Net Value</div>
          </div>
        </div>
        {summary.unused_benefits_count > 0 && (
          <div className="dash-stat">
            <AlertCircle size={18} className="dash-stat-icon" style={{ color: "var(--warning)" }} />
            <div>
              <div className="dash-stat-value" style={{ color: "var(--warning)" }}>{summary.unused_benefits_count}</div>
              <div className="dash-stat-label">Unused Benefits</div>
            </div>
          </div>
        )}
      </div>

      {/* Draggable modules — one per row */}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={visibleOrder} strategy={verticalListSortingStrategy}>
          <div className="dash-modules">
            {visibleOrder.map((id) => (
              <SortableModule key={id} id={id}>
                <div style={{ position: "relative" }}>
                  {editingDash && (
                    <button
                      className="dash-module-remove"
                      onClick={() => hideModule(id)}
                      title="Hide module"
                    >
                      <X size={14} />
                    </button>
                  )}
                  {modules[id]}
                </div>
              </SortableModule>
            ))}
          </div>
        </SortableContext>
      </DndContext>

      {/* Hidden modules — dashed add cards when editing */}
      {editingDash && hiddenAvailable.map((id) => (
        <button key={id} className="dash-add-module" onClick={() => showModule(id)}>
          <Plus size={20} />
          <span>{MODULE_LABELS[id]}</span>
        </button>
      ))}
    </div>
  );
}
