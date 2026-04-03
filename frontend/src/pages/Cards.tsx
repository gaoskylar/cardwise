import { useEffect, useState } from "react";
import { Plus, Trash2, X, Utensils, ShoppingCart, Fuel, Plane, Hotel, ShoppingBag, Tv, Pill, Home, Train, Ticket, Zap, Phone, Dumbbell, Ellipsis } from "lucide-react";
import { getCards, createCard, deleteCard, reorderCards, getCardTemplates } from "../services/api";
import type { CreditCard, CardNetwork, RewardType, CardTemplate, SpendingCategory } from "../types";
import { CATEGORY_LABELS } from "../types";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, verticalListSortingStrategy, useSortable, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import CardDetail from "./CardDetail";
import { useSettings } from "../context/SettingsContext";

const ISSUER_ORDER_KEY = "cardwise-issuer-order";

function SortableIssuerGroup({ id, label, count, children }: { id: string; label: string; count: number; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
    marginBottom: 20,
  };
  return (
    <div ref={setNodeRef} style={style} className="issuer-group">
      <div className="issuer-group-header" {...attributes} {...listeners}>
        <span className="issuer-group-name">{label}</span>
        <span className="issuer-group-count">{count}</span>
      </div>
      <div className="issuer-group-body">
        {children}
      </div>
    </div>
  );
}

const CATEGORY_ICON: Record<SpendingCategory, React.ReactNode> = {
  dining: <Utensils size={13} />,
  groceries: <ShoppingCart size={13} />,
  gas: <Fuel size={13} />,
  travel: <Plane size={13} />,
  flights: <Plane size={13} />,
  hotels: <Hotel size={13} />,
  online_shopping: <ShoppingBag size={13} />,
  streaming: <Tv size={13} />,
  drugstores: <Pill size={13} />,
  home_improvement: <Home size={13} />,
  transit: <Train size={13} />,
  entertainment: <Ticket size={13} />,
  utilities: <Zap size={13} />,
  phone: <Phone size={13} />,
  gym: <Dumbbell size={13} />,
  other: <Ellipsis size={13} />,
};

const fmt = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function effectiveRate(rule: { reward_rate: number; bonus_rate: number }, multiplier: number): number {
  return rule.reward_rate * (multiplier > 1 ? multiplier : 1) + (rule.bonus_rate || 0);
}

function fmtRate(val: number, type: string, asPercent?: boolean, cpp?: number): string {
  if (asPercent && type !== "cashback" && cpp) {
    const pct = val * cpp;
    const s = pct % 1 === 0 ? String(pct) : parseFloat(pct.toFixed(2)).toString();
    return `${s}%`;
  }
  const s = val % 1 === 0 ? String(val) : parseFloat(val.toFixed(2)).toString();
  return type === "cashback" ? `${s}%` : `${s}x`;
}

function SortableCard({
  card, selectMode, selected, toggleSelect, onOpen,
}: {
  card: CreditCard; selectMode: boolean; selected: Set<number>;
  toggleSelect: (id: number) => void; onOpen: (id: number) => void;
}) {
  const { showAsPercent } = useSettings();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: card.id, disabled: selectMode });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    cursor: selectMode ? "pointer" : "grab",
    "--card-color": card.color,
    ...(selectMode && selected.has(card.id) ? { borderColor: "var(--danger)", background: "rgba(239, 68, 68, 0.05)" } : {}),
  } as React.CSSProperties;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="credit-card-item"
      {...(selectMode ? {} : { ...attributes, ...listeners })}
      onClick={() => selectMode ? toggleSelect(card.id) : onOpen(card.id)}
    >
      <div className="card-header">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {selectMode && (
            <input
              type="checkbox"
              checked={selected.has(card.id)}
              onChange={() => toggleSelect(card.id)}
              onClick={(e) => e.stopPropagation()}
              style={{ width: 18, height: 18, accentColor: "var(--danger)" }}
            />
          )}
          <div>
            <div className="card-name">{card.name}</div>
            <div className="card-issuer">{card.issuer} {card.last_four ? `•••• ${card.last_four}` : ""}</div>
          </div>
        </div>
        <span className="card-network">{card.network}</span>
      </div>
      <div className="card-stats">
        <div>
          <div className="card-stat-label">Statement</div>
          <div className="card-stat-value" style={card.balance_status === "pending" ? { color: "var(--text-muted)", fontSize: 13 } : undefined}>
            {card.balance_status === "pending" ? "Pending" : fmt(card.statement_balance)}
          </div>
        </div>
        <div>
          <div className="card-stat-label">Due Day</div>
          <div className="card-stat-value">{card.payment_due_day ? `${card.payment_due_day}th` : "N/A"}</div>
        </div>
      </div>
      {card.cashback_rules.length > 0 && (
        <div style={{ display: "flex", gap: 6, marginTop: 14, flexWrap: "wrap" }}>
          {card.cashback_rules
            .filter((r) => r.category !== "other")
            .sort((a, b) => b.reward_rate - a.reward_rate)
            .map((rule) => (
              <div
                key={rule.id}
                title={CATEGORY_LABELS[rule.category]}
                style={{
                  display: "flex", alignItems: "center", gap: 4,
                  padding: "3px 8px", borderRadius: 6,
                  background: "var(--surface-2)", fontSize: 12, fontWeight: 600,
                  color: (() => {
                    const eff = effectiveRate(rule, card.relationship_multiplier);
                    const cpp = card.reward_program?.user_cents_per_point ?? card.reward_program?.cents_per_point;
                    const val = showAsPercent && card.reward_type !== "cashback" && cpp ? eff * cpp : eff;
                    return val >= 3 ? "var(--success)" : "var(--text-muted)";
                  })(),
                }}
              >
                {CATEGORY_ICON[rule.category]}
                {fmtRate(effectiveRate(rule, card.relationship_multiplier), card.reward_type, showAsPercent, card.reward_program?.user_cents_per_point ?? card.reward_program?.cents_per_point)}
              </div>
            ))}
          {card.cashback_rules.filter((r) => r.category === "other").map((rule) => (
            <div
              key={rule.id}
              title="Everything Else"
              style={{
                display: "flex", alignItems: "center", gap: 4,
                padding: "3px 8px", borderRadius: 6,
                background: "var(--surface-2)", fontSize: 12, fontWeight: 500,
                color: "var(--text-muted)",
              }}
            >
              {CATEGORY_ICON.other}
              {fmtRate(effectiveRate(rule, card.relationship_multiplier), card.reward_type, showAsPercent, card.reward_program?.user_cents_per_point ?? card.reward_program?.cents_per_point)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const INITIAL_FORM = {
  name: "",
  issuer: "",
  network: "visa" as CardNetwork,
  last_four: "",
  statement_balance: "",
  payment_due_day: "",
  statement_close_day: "",
  annual_fee: "",
  annual_fee_waived_first_year: false,
  reward_type: "cashback" as RewardType,
  color: "#6366f1",
};

export default function Cards() {
  const [cards, setCards] = useState<CreditCard[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [templates, setTemplates] = useState<CardTemplate[]>([]);
  const [templateSearch, setTemplateSearch] = useState("");
  const [selectedTemplate, setSelectedTemplate] = useState<CardTemplate | null>(null);
  const [templateExtras, setTemplateExtras] = useState<{ cashback_rules: any[]; benefits: any[]; signup_bonus: any } | null>(null);
  const [detailCardId, setDetailCardId] = useState<number | null>(null);
  const { showAsPercent, setShowAsPercent } = useSettings();
  const [issuerOrder, setIssuerOrder] = useState<string[]>(() => {
    try { const s = localStorage.getItem(ISSUER_ORDER_KEY); if (s) return JSON.parse(s); } catch {} return [];
  });

  const load = () => getCards().then(setCards).catch(() => {});
  useEffect(() => { load(); }, []);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (detailCardId !== null) return; // CardDetail handles its own Esc
      if (showModal) { setShowModal(false); return; }
      if (selectMode) { setSelectMode(false); setSelected(new Set()); }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [showModal, selectMode, detailCardId]);

  const openModal = () => {
    setShowModal(true);
    setSelectedTemplate(null);
    setTemplateExtras(null);
    setTemplateSearch("");
    if (templates.length === 0) {
      getCardTemplates().then(setTemplates).catch(() => {});
    }
  };

  const applyTemplate = (t: CardTemplate) => {
    setSelectedTemplate(t);
    setForm({
      ...INITIAL_FORM,
      name: t.name,
      issuer: t.issuer,
      network: t.network,
      annual_fee: t.annual_fee,
      reward_type: t.reward_type,
      color: t.color,
    });
    setTemplateExtras({
      cashback_rules: t.cashback_rules.map((r) => ({ ...r, is_rotating: r.is_rotating ?? false })),
      benefits: t.benefits,
      signup_bonus: t.signup_bonus ?? null,
    });
    setTemplateSearch("");
  };

  const clearTemplate = () => {
    setSelectedTemplate(null);
    setTemplateExtras(null);
    setForm(INITIAL_FORM);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: any = {
      ...form,
      annual_fee: form.annual_fee ? Number(form.annual_fee) : 0,
      statement_balance: form.statement_balance ? Number(form.statement_balance) : 0,
      payment_due_day: form.payment_due_day ? Number(form.payment_due_day) : undefined,
      statement_close_day: form.statement_close_day ? Number(form.statement_close_day) : undefined,
    };
    if (templateExtras) {
      payload.cashback_rules = templateExtras.cashback_rules;
      payload.benefits = templateExtras.benefits;
      if (templateExtras.signup_bonus) payload.signup_bonus = templateExtras.signup_bonus;
    }
    await createCard(payload);
    setForm(INITIAL_FORM);
    setSelectedTemplate(null);
    setTemplateExtras(null);
    setShowModal(false);
    load();
  };

  const set = (key: string, value: any) => setForm((f) => ({ ...f, [key]: value }));

  const toggleSelect = (id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBatchDelete = async () => {
    if (selected.size === 0) return;
    if (!confirm(`Delete ${selected.size} card(s)? This cannot be undone.`)) return;
    await Promise.all([...selected].map((id) => deleteCard(id)));
    setSelected(new Set());
    setSelectMode(false);
    load();
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelected(new Set());
  };

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));


  return (
    <div>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h1>My Cards</h1>
          <p>Manage your credit cards</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {selectMode ? (
            <>
              <button className="btn btn-danger" onClick={handleBatchDelete} disabled={selected.size === 0}>
                <Trash2 size={16} /> Delete ({selected.size})
              </button>
              <button className="btn btn-ghost" onClick={exitSelectMode}>
                <X size={16} /> Cancel
              </button>
            </>
          ) : (
            <>
              {cards.length > 0 && (
                <button className="btn btn-ghost" onClick={() => setSelectMode(true)}>
                  <Trash2 size={16} /> Manage
                </button>
              )}
              <button className="btn btn-primary" onClick={openModal}>
                <Plus size={18} /> Add Card
              </button>
            </>
          )}
        </div>
      </div>

      {cards.length > 0 && (
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--text-muted)", cursor: "pointer" }}>
            <input type="checkbox" checked={showAsPercent} onChange={(e) => setShowAsPercent(e.target.checked)} style={{ accentColor: "var(--primary)" }} />
            Show points/miles as %
          </label>
        </div>
      )}

      {cards.length === 0 ? (
        <div className="empty-state">
          <h3>No cards yet</h3>
          <p>Add your first credit card to get started</p>
        </div>
      ) : (() => {
        const grouped: Record<string, CreditCard[]> = {};
        for (const c of cards) {
          const key = c.issuer || "Other";
          if (!grouped[key]) grouped[key] = [];
          grouped[key].push(c);
        }
        // Sort issuers by saved order, append new ones at end
        const allIssuers = Object.keys(grouped);
        const sortedIssuers = [
          ...issuerOrder.filter((i) => allIssuers.includes(i)),
          ...allIssuers.filter((i) => !issuerOrder.includes(i)),
        ];

        const handleIssuerDragEnd = (event: DragEndEvent) => {
          const { active, over } = event;
          if (!over || active.id === over.id) return;
          const oldIdx = sortedIssuers.indexOf(active.id as string);
          const newIdx = sortedIssuers.indexOf(over.id as string);
          const reordered = arrayMove(sortedIssuers, oldIdx, newIdx);
          setIssuerOrder(reordered);
          localStorage.setItem(ISSUER_ORDER_KEY, JSON.stringify(reordered));
        };

        const handleCardDragEnd = (issuer: string) => (event: DragEndEvent) => {
          const { active, over } = event;
          if (!over || active.id === over.id) return;
          const group = grouped[issuer];
          const oldIdx = group.findIndex((c) => c.id === active.id);
          const newIdx = group.findIndex((c) => c.id === over.id);
          const reordered = arrayMove(group, oldIdx, newIdx);
          // Update full card list preserving other groups
          const newCards = sortedIssuers.flatMap((i) => i === issuer ? reordered : grouped[i]);
          setCards(newCards);
          reorderCards(newCards.map((c) => c.id)).catch(() => {});
        };

        return (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleIssuerDragEnd}>
            <SortableContext items={sortedIssuers} strategy={verticalListSortingStrategy}>
              {sortedIssuers.map((issuer) => {
                const group = grouped[issuer];
                return (
                  <SortableIssuerGroup key={issuer} id={issuer} label={issuer} count={group.length}>
                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleCardDragEnd(issuer)}>
                      <SortableContext items={group.map((c) => c.id)} strategy={rectSortingStrategy}>
                        <div className="cards-grid">
                          {group.map((card) => (
                            <SortableCard
                              key={card.id}
                              card={card}
                              selectMode={selectMode}
                              selected={selected}
                              toggleSelect={toggleSelect}
                              onOpen={setDetailCardId}
                            />
                          ))}
                        </div>
                      </SortableContext>
                    </DndContext>
                  </SortableIssuerGroup>
                );
              })}
            </SortableContext>
          </DndContext>
        );
      })()}

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Add New Card</h2>

            {/* Template Selector */}
            <div style={{ marginBottom: 20, padding: 16, background: "var(--bg)", borderRadius: 8, border: "1px solid var(--border)" }}>
              {selectedTemplate ? (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <span style={{ fontSize: 13, color: "var(--text-muted)" }}>Template: </span>
                    <span style={{ fontWeight: 600 }}>{selectedTemplate.name}</span>
                    <span style={{ fontSize: 12, color: "var(--text-muted)", marginLeft: 8 }}>
                      {selectedTemplate.cashback_rules.length} rules, {selectedTemplate.benefits.length} benefits
                    </span>
                  </div>
                  <button type="button" className="btn btn-ghost" style={{ padding: "4px 10px" }} onClick={clearTemplate}>
                    <X size={14} /> Clear
                  </button>
                </div>
              ) : (
                <div style={{ position: "relative" }}>
                  <label style={{ fontSize: 13, fontWeight: 500, color: "var(--text-muted)", marginBottom: 6, display: "block" }}>
                    Select a card template (or leave blank for custom)
                  </label>
                  <input
                    value={templateSearch}
                    onChange={(e) => setTemplateSearch(e.target.value)}
                    placeholder="Search cards... e.g. Chase Sapphire, Amex Gold"
                    style={{ width: "100%", padding: "8px 12px", background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 6, color: "var(--text)", fontSize: 14 }}
                  />
                  {templateSearch.length > 0 && (() => {
                    const filtered = templates.filter((t) => {
                      const q = templateSearch.toLowerCase();
                      return t.name.toLowerCase().includes(q) || t.issuer.toLowerCase().includes(q);
                    });
                    const grouped: Record<string, CardTemplate[]> = {};
                    for (const t of filtered) {
                      if (!grouped[t.issuer]) grouped[t.issuer] = [];
                      grouped[t.issuer].push(t);
                    }
                    return (
                      <div style={{ position: "absolute", top: "100%", left: 0, right: 0, zIndex: 50, maxHeight: 200, overflowY: "auto", marginTop: 4, background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8, boxShadow: "0 8px 24px rgba(0,0,0,0.4)" }}>
                        {Object.entries(grouped).map(([issuer, cards]) => (
                          <div key={issuer}>
                            <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.5, padding: "8px 12px 4px" }}>{issuer}</div>
                            {cards.map((t) => (
                              <div
                                key={t.template_id}
                                onClick={() => applyTemplate(t)}
                                style={{
                                  padding: "6px 12px 6px 20px", cursor: "pointer", borderRadius: 6, display: "flex",
                                  justifyContent: "space-between", alignItems: "center", transition: "background 0.1s",
                                }}
                                onMouseEnter={(e) => (e.currentTarget.style.background = "var(--surface-2)")}
                                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                              >
                                <div style={{ fontWeight: 500, fontSize: 13 }}>{t.name}</div>
                                <div style={{ fontSize: 12, color: "var(--text-muted)", flexShrink: 0, marginLeft: 12 }}>
                                  {t.annual_fee > 0 ? `$${t.annual_fee}/yr` : "No fee"} · {t.reward_type}
                                </div>
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>

            <form onSubmit={handleSubmit}>
              <div className="form-row">
                <div className="form-group">
                  <label>Card Name</label>
                  <input required value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Chase Sapphire Preferred" />
                </div>
                <div className="form-group">
                  <label>Issuer</label>
                  <input required value={form.issuer} onChange={(e) => set("issuer", e.target.value)} placeholder="e.g. Chase" />
                </div>
              </div>
              <div className="form-row-3">
                <div className="form-group">
                  <label>Network</label>
                  <select value={form.network} onChange={(e) => set("network", e.target.value)}>
                    <option value="visa">Visa</option>
                    <option value="mastercard">Mastercard</option>
                    <option value="amex">Amex</option>
                    <option value="discover">Discover</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Last 4 Digits</label>
                  <input maxLength={4} value={form.last_four} onChange={(e) => set("last_four", e.target.value)} placeholder="1234" />
                </div>
                <div className="form-group">
                  <label>Reward Type</label>
                  <select value={form.reward_type} onChange={(e) => set("reward_type", e.target.value)}>
                    <option value="cashback">Cashback</option>
                    <option value="points">Points</option>
                    <option value="miles">Miles</option>
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Annual Fee ($)</label>
                  <input type="number" step="0.01" value={form.annual_fee} onChange={(e) => set("annual_fee", e.target.value)} placeholder="e.g. 95" />
                </div>
                <div className="form-group">
                  <label>Statement Balance ($)</label>
                  <input type="number" step="0.01" value={form.statement_balance} onChange={(e) => set("statement_balance", e.target.value)} placeholder="0.00" />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Payment Due Day</label>
                  <input type="number" min="1" max="31" value={form.payment_due_day} onChange={(e) => set("payment_due_day", e.target.value)} placeholder="1-31" />
                </div>
                <div className="form-group">
                  <label>Statement Close Day</label>
                  <input type="number" min="1" max="31" value={form.statement_close_day} onChange={(e) => set("statement_close_day", e.target.value)} placeholder="1-31" />
                </div>
              </div>
              <label className="checkbox-label">
                <input type="checkbox" checked={form.annual_fee_waived_first_year} onChange={(e) => set("annual_fee_waived_first_year", e.target.checked)} />
                Annual fee waived first year
              </label>
              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Add Card</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {detailCardId !== null && (
        <CardDetail
          cardId={detailCardId}
          onClose={() => setDetailCardId(null)}
          onDeleted={() => { setDetailCardId(null); load(); }}
          onUpdated={load}
        />
      )}
    </div>
  );
}
