import { useEffect, useState } from "react";
import { Plus, Trash2, X, Pencil } from "lucide-react";
import { getCard, updateCard, deleteCard, addCashbackRule, updateCashbackRule, deleteCashbackRule, reorderCashbackRules, addBenefit, updateBenefit, deleteBenefit, reorderBenefits, updateSignupBonus } from "../services/api";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, useSortable, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { CreditCard, SpendingCategory, BenefitCategory } from "../types";
import { CATEGORY_LABELS, BENEFIT_CATEGORY_LABELS, BENEFIT_CATEGORY_ORDER } from "../types";

const fmt = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const stripZeros = (n: number) => n % 1 === 0 ? String(n) : parseFloat(n.toFixed(2)).toString();


function RateDisplay({ rule, rewardType, multiplier }: { rule: { reward_rate: number; bonus_rate: number }; rewardType: string; multiplier?: number }) {
  const mult = multiplier && multiplier > 1 ? multiplier : null;
  const base = rule.reward_rate;
  const bonus = rule.bonus_rate || 0;
  const nominal = base + bonus;
  const suffix = rewardType === "cashback" ? "%" : "x";
  const effective = base * (mult || 1) + bonus;
  const changed = Math.abs(effective - nominal) > 0.001;

  if (!changed) return <>{stripZeros(nominal)}{suffix}</>;

  return (
    <span style={{ whiteSpace: "nowrap" }} title={`Base ${base}${suffix} × ${mult}x${bonus ? ` + ${bonus}${suffix} bonus` : ""}`}>
      {stripZeros(effective)}{suffix} <span style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 400 }}>({stripZeros(nominal)}{suffix})</span>
    </span>
  );
}

const ALL_CATEGORIES: SpendingCategory[] = [
  "dining", "groceries", "gas", "travel", "flights", "hotels",
  "online_shopping", "streaming", "drugstores", "home_improvement",
  "transit", "entertainment", "utilities", "phone", "gym", "other",
];

function SortableRow({ id, draggable, onClick, children }: { id: number; draggable: boolean; onClick?: () => void; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: !draggable });
  const style: React.CSSProperties = {
    transform: transform ? `translate3d(0, ${Math.round(transform.y)}px, 0)` : undefined,
    transition,
    opacity: isDragging ? 0.5 : 1,
    position: "relative",
    zIndex: isDragging ? 10 : undefined,
    background: isDragging ? "var(--surface-2)" : undefined,
    cursor: draggable ? "grab" : onClick ? "pointer" : undefined,
  };
  return (
    <tr ref={setNodeRef} style={style} {...(draggable ? { ...attributes, ...listeners } : {})} onClick={isDragging ? undefined : onClick}>
      {children}
    </tr>
  );
}

interface Props {
  cardId: number;
  onClose: () => void;
  onDeleted: () => void;
  onUpdated: () => void;
}

export default function CardDetail({ cardId, onClose, onDeleted, onUpdated }: Props) {
  const [card, setCard] = useState<CreditCard | null>(null);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState<any>({});
  const [showRuleModal, setShowRuleModal] = useState(false);
  const [showBenefitModal, setShowBenefitModal] = useState(false);
  const [ruleForm, setRuleForm] = useState({ category: "dining" as SpendingCategory, reward_rate: "" as string | number, bonus_rate: "" as string | number, is_rotating: false, quarter: "", annual_cap: "", description: "" });
  const [benefitForm, setBenefitForm] = useState({ name: "", category: "other" as BenefitCategory, description: "", annual_value: 0, is_used: false, reset_date: "" });
  const [selectedRules, setSelectedRules] = useState<Set<number>>(new Set());
  const [selectedBenefits, setSelectedBenefits] = useState<Set<number>>(new Set());
  const [editingRules, setEditingRules] = useState(false);
  const [editingBenefits, setEditingBenefits] = useState(false);
  const [editRuleId, setEditRuleId] = useState<number | null>(null);
  const [editingMultiplier, setEditingMultiplier] = useState(false);
  const [multiplierValue, setMultiplierValue] = useState("");
  const [editingStat, setEditingStat] = useState<string | null>(null);
  const [statDraft, setStatDraft] = useState("");
  const [editRuleForm, setEditRuleForm] = useState<any>(null);
  const [editBenefitId, setEditBenefitId] = useState<number | null>(null);
  const [editBenefitForm, setEditBenefitForm] = useState<any>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const load = () => getCard(cardId).then(setCard).catch((err) => { console.error("CardDetail load error:", err); });

  useEffect(() => { load(); }, [cardId]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (editBenefitId !== null) { setEditBenefitId(null); return; }
      if (editRuleId !== null) { setEditRuleId(null); return; }
      if (showBenefitModal) { setShowBenefitModal(false); return; }
      if (showRuleModal) { setShowRuleModal(false); return; }
      if (editing) { setEditing(false); return; }
      onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [editing, showRuleModal, showBenefitModal, editRuleId, editBenefitId, onClose]);

  if (!card) return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal card-detail-modal" onClick={(e) => e.stopPropagation()}>
        <p style={{ color: "var(--text-muted)" }}>Loading...</p>
      </div>
    </div>
  );


  const startEdit = () => {
    setEditForm({
      name: card.name,
      issuer: card.issuer,
      last_four: card.last_four || "",
      network: card.network,
      reward_type: card.reward_type,
      annual_fee: card.annual_fee || "",
      annual_fee_waived_first_year: card.annual_fee_waived_first_year,
      payment_due_day: card.payment_due_day ?? "",
      statement_close_day: card.statement_close_day ?? "",
      statement_balance: card.statement_balance || "",
      relationship_multiplier: card.relationship_multiplier !== 1 ? card.relationship_multiplier : "",
    });
    setEditing(true);
  };

  const saveEdit = async () => {
    await updateCard(card.id, {
      ...editForm,
      annual_fee: editForm.annual_fee ? Number(editForm.annual_fee) : 0,
      payment_due_day: editForm.payment_due_day ? Number(editForm.payment_due_day) : null,
      statement_close_day: editForm.statement_close_day ? Number(editForm.statement_close_day) : null,
      statement_balance: editForm.statement_balance ? Number(editForm.statement_balance) : 0,
      balance_status: "current",
      relationship_multiplier: editForm.relationship_multiplier ? Number(editForm.relationship_multiplier) : 1.0,
    });
    setEditing(false);
    load();
    onUpdated();
  };

  const handleDelete = async () => {
    if (confirm("Delete this card? This cannot be undone.")) {
      await deleteCard(card.id);
      onDeleted();
    }
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    await addCashbackRule(card.id, {
      ...ruleForm,
      reward_rate: Number(ruleForm.reward_rate) || 0,
      bonus_rate: Number(ruleForm.bonus_rate) || 0,
      quarter: ruleForm.quarter ? Number(ruleForm.quarter) : null,
      annual_cap: ruleForm.annual_cap ? Number(ruleForm.annual_cap) : null,
      description: ruleForm.description || null,
    });
    setShowRuleModal(false);
    setRuleForm({ category: "dining", reward_rate: "", bonus_rate: "", is_rotating: false, quarter: "", annual_cap: "", description: "" });
    load();
    onUpdated();
  };

  const handleDeleteSelectedRules = async () => {
    if (selectedRules.size === 0) return;
    await Promise.all([...selectedRules].map((id) => deleteCashbackRule(card.id, id)));
    setSelectedRules(new Set());
    setEditingRules(false);
    load();
    onUpdated();
  };

  const handleAddBenefit = async (e: React.FormEvent) => {
    e.preventDefault();
    await addBenefit(card.id, {
      ...benefitForm,
      description: benefitForm.description || null,
      reset_date: benefitForm.reset_date || null,
    });
    setShowBenefitModal(false);
    setBenefitForm({ name: "", category: "other", description: "", annual_value: 0, is_used: false, reset_date: "" });
    load();
    onUpdated();
  };

  const handleDeleteSelectedBenefits = async () => {
    if (selectedBenefits.size === 0) return;
    await Promise.all([...selectedBenefits].map((id) => deleteBenefit(card.id, id)));
    setSelectedBenefits(new Set());
    setEditingBenefits(false);
    load();
    onUpdated();
  };

  const toggleRule = (id: number) => setSelectedRules((prev) => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  const toggleBenefit = (id: number) => setSelectedBenefits((prev) => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  const openEditRule = (rule: typeof card.cashback_rules[0]) => {
    setEditRuleId(rule.id);
    setEditRuleForm({ category: rule.category, reward_rate: rule.reward_rate, bonus_rate: rule.bonus_rate || "", is_rotating: rule.is_rotating, quarter: rule.quarter ?? "", annual_cap: rule.annual_cap ?? "", description: rule.description ?? "" });
  };

  const saveEditRule = async () => {
    if (editRuleId == null) return;
    const updated = {
      ...editRuleForm,
      reward_rate: Number(editRuleForm.reward_rate) || 0,
      bonus_rate: Number(editRuleForm.bonus_rate) || 0,
      quarter: editRuleForm.quarter ? Number(editRuleForm.quarter) : null,
      annual_cap: editRuleForm.annual_cap ? Number(editRuleForm.annual_cap) : null,
      description: editRuleForm.description || null,
    };
    await updateCashbackRule(card.id, editRuleId, updated);
    setEditRuleId(null);
    setCard((prev) => {
      if (!prev) return prev;
      return { ...prev, cashback_rules: prev.cashback_rules.map((r) => r.id === editRuleId ? { ...r, ...updated } : r) };
    });
    onUpdated();
  };

  const openEditBenefit = (b: typeof card.benefits[0]) => {
    setEditBenefitId(b.id);
    setEditBenefitForm({ name: b.name, category: b.category, description: b.description ?? "", annual_value: b.annual_value || "", is_actionable: b.is_actionable });
  };

  const saveEditBenefit = async () => {
    if (editBenefitId == null) return;
    await updateBenefit(card.id, editBenefitId, {
      ...editBenefitForm,
      annual_value: editBenefitForm.annual_value ? Number(editBenefitForm.annual_value) : 0,
      description: editBenefitForm.description || null,
    });
    setEditBenefitId(null);
    load();
    onUpdated();
  };

  const totalBenefitsValue = card.benefits.reduce((s, b) => s + b.annual_value, 0);

  const benefitCells = (b: typeof card.benefits[0]) => (
    <>
      <td style={{ minWidth: 160 }}>
        <div style={{ fontWeight: 500, opacity: b.is_actionable ? 1 : 0.6 }}>{b.name}</div>
        {b.description && <div style={{ fontSize: 12, color: "var(--text-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 300 }}>{b.description}</div>}
      </td>
      <td style={{ fontSize: 13, color: "var(--text-muted)" }}>{BENEFIT_CATEGORY_LABELS[b.category] || b.category}</td>
      <td style={{ fontWeight: 600 }}>{b.annual_value > 0 ? fmt(b.annual_value) : "—"}</td>
      <td><div style={{ display: "flex", gap: 4, alignItems: "center" }}>
        {b.is_hidden ? (
          <span
            className="badge"
            style={{ background: "var(--surface-2)", color: "var(--text-muted)", cursor: "pointer" }}
            onClick={async () => {
              await updateBenefit(card.id, b.id, { is_hidden: false });
              setCard((prev) => prev ? { ...prev, benefits: prev.benefits.map((x) => x.id === b.id ? { ...x, is_hidden: false } : x) } : prev);
              onUpdated();
            }}
            title="Click to unhide"
          >Hidden</span>
        ) : b.is_actionable ? (
          <span
            className={`badge ${b.is_used ? "badge-success" : "badge-warning"}`}
            style={{ cursor: "pointer" }}
            onClick={async () => {
              await updateBenefit(card.id, b.id, { is_used: !b.is_used });
              setCard((prev) => prev ? { ...prev, benefits: prev.benefits.map((x) => x.id === b.id ? { ...x, is_used: !x.is_used } : x) } : prev);
              onUpdated();
            }}
          >
            {b.is_used ? "Used" : "Unused"}
          </span>
        ) : (
          <span className="badge" style={{ background: "rgba(99, 102, 241, 0.1)", color: "var(--primary)" }}>Always On</span>
        )}
        {!b.is_hidden && b.is_actionable && (
          <span
            style={{ fontSize: 11, color: "var(--text-muted)", cursor: "pointer", opacity: 0.5 }}
            onClick={async () => {
              await updateBenefit(card.id, b.id, { is_hidden: true });
              setCard((prev) => prev ? { ...prev, benefits: prev.benefits.map((x) => x.id === b.id ? { ...x, is_hidden: true } : x) } : prev);
              onUpdated();
            }}
            title="Hide from dashboard"
          >hide</span>
        )}
      </div></td>
      <td style={{ minWidth: 120 }}>
        {b.reset_period !== "none" ? (
          <span>
            <span style={{ textTransform: "capitalize" }}>{b.reset_period === "semi_annual" ? "Every 6 mo" : b.reset_period}</span>
            {b.reset_date && <span style={{ color: "var(--text-muted)", marginLeft: 4 }}>· {new Date(b.reset_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>}
          </span>
        ) : "—"}
      </td>
    </>
  );

  const sortedRules = [...card.cashback_rules].sort((a, b) => a.sort_order - b.sort_order);
  const sortedBenefits = [...card.benefits].sort((a, b) => {
    // Order: actionable (used/unused) → hidden → always on (passive)
    const rank = (x: typeof a) => x.is_actionable && !x.is_hidden ? 0 : x.is_hidden ? 1 : 2;
    const ra = rank(a), rb = rank(b);
    if (ra !== rb) return ra - rb;
    return a.sort_order - b.sort_order;
  });

  const handleRuleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = sortedRules.findIndex((r) => r.id === active.id);
    const newIdx = sortedRules.findIndex((r) => r.id === over.id);
    const reordered = arrayMove(sortedRules, oldIdx, newIdx);
    reorderCashbackRules(card.id, reordered.map((r) => r.id)).then(() => load());
  };

  const handleBenefitDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = sortedBenefits.findIndex((b) => b.id === active.id);
    const newIdx = sortedBenefits.findIndex((b) => b.id === over.id);
    const reordered = arrayMove(sortedBenefits, oldIdx, newIdx);
    reorderBenefits(card.id, reordered.map((b) => b.id)).then(() => load());
  };

  // Check if a sub-modal is open — if so, don't close main modal on overlay click
  const hasSubModal = editing || showRuleModal || showBenefitModal || editRuleId !== null || editBenefitId !== null;

  return (
    <div className="modal-overlay" onClick={() => { if (!hasSubModal) onClose(); }}>
      <div className="modal card-detail-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24 }}>
          <div>
            <h2 style={{ margin: 0 }}>{card.name}</h2>
            <p style={{ color: "var(--text-muted)", fontSize: 14, marginTop: 4 }}>
              {card.issuer} &middot; {card.network.toUpperCase()} {card.last_four ? `•••• ${card.last_four}` : ""}
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <button className="btn btn-ghost" onClick={startEdit}>Edit</button>
            <button className="btn btn-danger" onClick={handleDelete}><Trash2 size={16} /></button>
            <button className="btn btn-ghost" onClick={onClose} style={{ padding: 8 }}><X size={18} /></button>
          </div>
        </div>

        {/* Quick Stats — click to edit */}
        <div className="detail-stats-bar">
          {([
            { key: "statement", label: "Statement", display: card.balance_status === "pending" ? "Pending" : fmt(card.statement_balance), raw: String(card.statement_balance), save: async (v: string) => { await updateCard(card.id, { statement_balance: Number(v) || 0, balance_status: "current" }); load(); onUpdated(); } },
            { key: "due_day", label: "Due Day", display: card.payment_due_day ? `${card.payment_due_day}th` : "N/A", raw: String(card.payment_due_day ?? ""), save: async (v: string) => { await updateCard(card.id, { payment_due_day: v ? Number(v) : null }); load(); onUpdated(); } },
            { key: "annual_fee", label: "Annual Fee", display: `${fmt(card.annual_fee)}${card.annual_fee_waived_first_year ? "*" : ""}`, raw: String(card.annual_fee), save: async (v: string) => { await updateCard(card.id, { annual_fee: Number(v) || 0 }); load(); onUpdated(); } },
          ] as const).map((s) => (
            <div key={s.key} className="detail-stat">
              <span className="detail-stat-label">{s.label}</span>
              {editingStat === s.key ? (
                <form onSubmit={(e) => { e.preventDefault(); s.save(statDraft); setEditingStat(null); }}>
                  <input
                    type="number" step="0.01"
                    value={statDraft} onChange={(e) => setStatDraft(e.target.value)}
                    autoFocus
                    onBlur={() => { s.save(statDraft); setEditingStat(null); }}
                    style={{ width: 80, padding: "2px 6px", background: "var(--bg)", border: "1px solid var(--primary)", borderRadius: 4, color: "var(--text)", fontSize: 14, textAlign: "center" }}
                  />
                </form>
              ) : (
                <span
                  className="detail-stat-value"
                  style={{ cursor: "pointer", borderBottom: "1px dashed var(--border)" }}
                  onClick={() => { setEditingStat(s.key); setStatDraft(s.raw); }}
                  title="Click to edit"
                >{s.display}</span>
              )}
            </div>
          ))}
          <div className="detail-stat">
            <span className="detail-stat-label">Rewards</span>
            <span className="detail-stat-value" style={{ textTransform: "capitalize" }}>{card.reward_type}</span>
          </div>
        </div>

        {/* Reward Program Info */}
        {card.reward_program && card.reward_type !== "cashback" && (
          <div className="section" style={{ padding: "14px 20px" }}>
            <span style={{ fontWeight: 600 }}>{card.reward_program.name}</span>
            <span style={{ fontSize: 13, color: "var(--text-muted)", marginLeft: 10 }}>
              {(card.reward_program.user_cents_per_point ?? card.reward_program.cents_per_point).toFixed(1)}¢ per {card.reward_program.currency_name === "miles" ? "mile" : "point"}
            </span>
          </div>
        )}

        {/* Cashback Rules */}
        <div className="section">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <h2 style={{ margin: 0 }}>Cashback / Rewards Rules</h2>
              {editingMultiplier ? (
                <form onSubmit={async (e) => {
                  e.preventDefault();
                  const val = Number(multiplierValue) || 1;
                  await updateCard(card.id, { relationship_multiplier: val });
                  setEditingMultiplier(false);
                  load();
                  onUpdated();
                }} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <input
                    type="number" step="0.01" min="1"
                    value={multiplierValue}
                    onChange={(e) => setMultiplierValue(e.target.value)}
                    autoFocus
                    style={{ width: 60, padding: "3px 6px", background: "var(--bg)", border: "1px solid var(--primary)", borderRadius: 4, color: "var(--text)", fontSize: 12 }}
                    placeholder="1.0"
                  />
                  <span style={{ fontSize: 12, color: "var(--text-muted)" }}>x</span>
                  <button type="submit" className="btn btn-primary" style={{ padding: "2px 8px", fontSize: 11 }}>Save</button>
                  <button type="button" className="btn btn-ghost" style={{ padding: "2px 8px", fontSize: 11 }} onClick={() => setEditingMultiplier(false)}>Cancel</button>
                </form>
              ) : card.relationship_multiplier > 1 ? (
                <span
                  className="badge badge-success"
                  style={{ fontSize: 12, cursor: "pointer" }}
                  onClick={() => { setEditingMultiplier(true); setMultiplierValue(String(card.relationship_multiplier)); }}
                  title="Click to edit multiplier"
                >{card.relationship_multiplier}x multiplier</span>
              ) : (
                <span
                  style={{ fontSize: 11, color: "var(--text-muted)", cursor: "pointer", opacity: 0.6 }}
                  onClick={() => { setEditingMultiplier(true); setMultiplierValue(""); }}
                  title="Set relationship multiplier (e.g. BofA Preferred Rewards)"
                >+ multiplier</span>
              )}
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              {editingRules ? (
                <>
                  <button className="btn btn-danger" disabled={selectedRules.size === 0} onClick={handleDeleteSelectedRules}>
                    <Trash2 size={14} /> Delete{selectedRules.size > 0 ? ` (${selectedRules.size})` : ""}
                  </button>
                  <button className="btn btn-ghost" onClick={() => { setEditingRules(false); setSelectedRules(new Set()); }}>Cancel</button>
                </>
              ) : (
                <>
                  {card.cashback_rules.length > 0 && (
                    <button className="btn btn-ghost" onClick={() => setEditingRules(true)}><Pencil size={14} /></button>
                  )}
                  <button className="btn btn-primary" onClick={() => setShowRuleModal(true)}><Plus size={16} /> Add</button>
                </>
              )}
            </div>
          </div>
          {card.cashback_rules.length === 0 ? (
            <p style={{ color: "var(--text-muted)" }}>No rules defined yet</p>
          ) : editingRules ? (
              <table className="table">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Rate</th>
                    <th>Type</th>
                    <th>Cap</th>
                    <th>Note</th>
                    <th style={{ width: 32 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRules.map((rule) => (
                    <tr key={rule.id}>
                      <td>{CATEGORY_LABELS[rule.category]}</td>
                      <td style={{ fontWeight: 600, color: "var(--success)" }}>
                        <RateDisplay rule={rule} rewardType={card.reward_type} multiplier={card.relationship_multiplier} />
                      </td>
                      <td>{rule.is_rotating ? <span className="badge badge-warning">Q{rule.quarter} Rotating</span> : "Permanent"}</td>
                      <td>{rule.annual_cap ? `${fmt(rule.annual_cap)}${rule.is_rotating ? "/qtr" : "/yr"}` : "—"}</td>
                      <td style={{ color: "var(--text-muted)" }}>{rule.description || "-"}</td>
                      <td><input type="checkbox" checked={selectedRules.has(rule.id)} onChange={() => toggleRule(rule.id)} style={{ accentColor: "var(--danger)" }} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleRuleDragEnd}>
                <SortableContext items={sortedRules.map((r) => r.id)} strategy={verticalListSortingStrategy}>
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th>Rate</th>
                        <th>Type</th>
                        <th>Cap</th>
                        <th>Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedRules.map((rule) => (
                        <SortableRow key={rule.id} id={rule.id} draggable onClick={() => openEditRule(rule)}>
                          <td>{CATEGORY_LABELS[rule.category]}</td>
                          <td style={{ fontWeight: 600, color: "var(--success)" }}>
                            <RateDisplay rule={rule} rewardType={card.reward_type} multiplier={card.relationship_multiplier} />
                          </td>
                          <td>{rule.is_rotating ? <span className="badge badge-warning">Q{rule.quarter} Rotating</span> : "Permanent"}</td>
                          <td>{rule.annual_cap ? `${fmt(rule.annual_cap)}${rule.is_rotating ? "/qtr" : "/yr"}` : "—"}</td>
                          <td style={{ color: "var(--text-muted)" }}>{rule.description || "-"}</td>
                        </SortableRow>
                      ))}
                    </tbody>
                  </table>
                </SortableContext>
              </DndContext>
            )}
        </div>

        {/* Benefits */}
        <div className="section">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <h2>Benefits & Perks (Total: {fmt(totalBenefitsValue)}/yr)</h2>
            <div style={{ display: "flex", gap: 8 }}>
              {editingBenefits ? (
                <>
                  <button className="btn btn-danger" disabled={selectedBenefits.size === 0} onClick={handleDeleteSelectedBenefits}>
                    <Trash2 size={14} /> Delete{selectedBenefits.size > 0 ? ` (${selectedBenefits.size})` : ""}
                  </button>
                  <button className="btn btn-ghost" onClick={() => { setEditingBenefits(false); setSelectedBenefits(new Set()); }}>Cancel</button>
                </>
              ) : (
                <>
                  {card.benefits.length > 0 && (
                    <button className="btn btn-ghost" onClick={() => setEditingBenefits(true)}><Pencil size={14} /></button>
                  )}
                  <button className="btn btn-primary" onClick={() => setShowBenefitModal(true)}><Plus size={16} /> Add</button>
                </>
              )}
            </div>
          </div>
          {card.benefits.length === 0 ? (
            <p style={{ color: "var(--text-muted)" }}>No benefits defined yet</p>
          ) : editingBenefits ? (
            <table className="table">
              <thead>
                <tr>
                  <th style={{ minWidth: 160 }}>Benefit</th>
                  <th>Category</th>
                  <th>Value</th>
                  <th>Status</th>
                  <th style={{ minWidth: 120 }}>Resets</th>
                  <th style={{ width: 32 }}></th>
                </tr>
              </thead>
              <tbody>
                {sortedBenefits.map((b) => (
                  <tr key={b.id}>
                    {benefitCells(b)}
                    <td><input type="checkbox" checked={selectedBenefits.has(b.id)} onChange={() => toggleBenefit(b.id)} style={{ accentColor: "var(--danger)" }} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleBenefitDragEnd}>
              <SortableContext items={sortedBenefits.map((b) => b.id)} strategy={verticalListSortingStrategy}>
                <table className="table">
                  <thead>
                    <tr>
                      <th style={{ minWidth: 160 }}>Benefit</th>
                      <th>Category</th>
                      <th>Value</th>
                      <th>Status</th>
                      <th style={{ minWidth: 120 }}>Resets</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedBenefits.map((b) => (
                      <SortableRow key={b.id} id={b.id} draggable onClick={() => openEditBenefit(b)}>
                        {benefitCells(b)}
                      </SortableRow>
                    ))}
                  </tbody>
                </table>
              </SortableContext>
            </DndContext>
          )}
        </div>

        {/* Signup Bonus */}
        {card.signup_bonus && (
          <div className="section">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <h2 style={{ margin: 0 }}>Sign-up Bonus</h2>
              <span
                className={`badge ${card.signup_bonus.is_met ? "badge-success" : "badge-warning"}`}
                style={{ cursor: "pointer", fontSize: 13, padding: "4px 12px" }}
                onClick={async () => {
                  await updateSignupBonus(card.id, { is_met: !card.signup_bonus!.is_met });
                  load();
                  onUpdated();
                }}
              >
                {card.signup_bonus.is_met ? "Completed" : "In Progress"}
              </span>
            </div>
            <div className="stats-grid" style={{ marginBottom: 0 }}>
              <div className="stat-card">
                <div className="label">Bonus</div>
                <div className="value" style={{ fontSize: 18 }}>{card.signup_bonus.bonus_description}</div>
              </div>
              <div className="stat-card">
                <div className="label">Spend Progress</div>
                <div className="value">{fmt(card.signup_bonus.spend_current)} / {fmt(card.signup_bonus.spend_required)}</div>
                <div className="utilization-bar">
                  <div className="fill" style={{
                    width: `${Math.min((card.signup_bonus.spend_current / card.signup_bonus.spend_required) * 100, 100)}%`,
                    background: card.signup_bonus.is_met ? "var(--success)" : "var(--primary)",
                  }} />
                </div>
              </div>
              <div className="stat-card">
                <div className="label">Deadline</div>
                <div className="value" style={{ fontSize: 18 }}>{card.signup_bonus.deadline || "N/A"}</div>
              </div>
            </div>
          </div>
        )}

        {/* Edit Balance Modal */}
        {editing && (
          <div className="modal-overlay" onClick={() => setEditing(false)}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
              <h2>Edit Card</h2>
              <div className="form-row">
                <div className="form-group">
                  <label>Card Name</label>
                  <input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Issuer</label>
                  <input value={editForm.issuer} onChange={(e) => setEditForm({ ...editForm, issuer: e.target.value })} />
                </div>
              </div>
              <div className="form-row-3">
                <div className="form-group">
                  <label>Network</label>
                  <select value={editForm.network} onChange={(e) => setEditForm({ ...editForm, network: e.target.value })}>
                    <option value="visa">Visa</option>
                    <option value="mastercard">Mastercard</option>
                    <option value="amex">Amex</option>
                    <option value="discover">Discover</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Last 4 Digits</label>
                  <input maxLength={4} value={editForm.last_four} onChange={(e) => setEditForm({ ...editForm, last_four: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Reward Type</label>
                  <select value={editForm.reward_type} onChange={(e) => setEditForm({ ...editForm, reward_type: e.target.value })}>
                    <option value="cashback">Cashback</option>
                    <option value="points">Points</option>
                    <option value="miles">Miles</option>
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Annual Fee ($)</label>
                  <input type="number" step="0.01" value={editForm.annual_fee} onChange={(e) => setEditForm({ ...editForm, annual_fee: e.target.value })} placeholder="e.g. 95" />
                </div>
                <div className="form-group">
                  <label>Statement Balance ($)</label>
                  <input type="number" step="0.01" value={editForm.statement_balance} onChange={(e) => setEditForm({ ...editForm, statement_balance: e.target.value })} placeholder="0.00" />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Payment Due Day</label>
                  <input type="number" min="1" max="31" value={editForm.payment_due_day} onChange={(e) => setEditForm({ ...editForm, payment_due_day: e.target.value })} placeholder="1-31" />
                </div>
                <div className="form-group">
                  <label>Statement Close Day</label>
                  <input type="number" min="1" max="31" value={editForm.statement_close_day} onChange={(e) => setEditForm({ ...editForm, statement_close_day: e.target.value })} placeholder="1-31" />
                </div>
              </div>
              <div className="form-group">
                <label>Relationship Multiplier (e.g. 1.75 for BofA Preferred Rewards)</label>
                <input type="number" step="0.01" min="1" value={editForm.relationship_multiplier} onChange={(e) => setEditForm({ ...editForm, relationship_multiplier: e.target.value })} placeholder="1.0" />
              </div>
              <label className="checkbox-label">
                <input type="checkbox" checked={editForm.annual_fee_waived_first_year} onChange={(e) => setEditForm({ ...editForm, annual_fee_waived_first_year: e.target.checked })} />
                Annual fee waived first year
              </label>
              <div className="modal-actions">
                <button className="btn btn-ghost" onClick={() => setEditing(false)}>Cancel</button>
                <button className="btn btn-primary" onClick={saveEdit}>Save</button>
              </div>
            </div>
          </div>
        )}

        {/* Add Rule Modal */}
        {showRuleModal && (
          <div className="modal-overlay" onClick={() => setShowRuleModal(false)}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
              <h2>Add Reward Rule</h2>
              <form onSubmit={handleAddRule}>
                <div className="form-row">
                  <div className="form-group">
                    <label>Category</label>
                    <select value={ruleForm.category} onChange={(e) => setRuleForm({ ...ruleForm, category: e.target.value as SpendingCategory })}>
                      {ALL_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Base Rate ({card.reward_type === "cashback" ? "%" : "x"})</label>
                    <input required type="number" step="0.01" value={ruleForm.reward_rate} onChange={(e) => setRuleForm({ ...ruleForm, reward_rate: e.target.value })} placeholder="e.g. 3" />
                  </div>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label>Bonus Rate (not affected by multiplier)</label>
                    <input type="number" step="0.01" value={ruleForm.bonus_rate} onChange={(e) => setRuleForm({ ...ruleForm, bonus_rate: e.target.value })} placeholder="0" />
                  </div>
                  <div className="form-group">
                    <label>Spending Cap ($, optional)</label>
                    <input type="number" step="0.01" value={ruleForm.annual_cap} onChange={(e) => setRuleForm({ ...ruleForm, annual_cap: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label>Description (optional)</label>
                    <input value={ruleForm.description} onChange={(e) => setRuleForm({ ...ruleForm, description: e.target.value })} />
                  </div>
                </div>
                <label className="checkbox-label" style={{ marginBottom: 12 }}>
                  <input type="checkbox" checked={ruleForm.is_rotating} onChange={(e) => setRuleForm({ ...ruleForm, is_rotating: e.target.checked })} />
                  Rotating quarterly category
                </label>
                {ruleForm.is_rotating && (
                  <div className="form-group">
                    <label>Quarter (1-4)</label>
                    <input type="number" min="1" max="4" value={ruleForm.quarter} onChange={(e) => setRuleForm({ ...ruleForm, quarter: e.target.value })} />
                  </div>
                )}
                <div className="modal-actions">
                  <button type="button" className="btn btn-ghost" onClick={() => setShowRuleModal(false)}>Cancel</button>
                  <button type="submit" className="btn btn-primary">Add Rule</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Add Benefit Modal */}
        {showBenefitModal && (
          <div className="modal-overlay" onClick={() => setShowBenefitModal(false)}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
              <h2>Add Benefit</h2>
              <form onSubmit={handleAddBenefit}>
                <div className="form-row">
                  <div className="form-group">
                    <label>Benefit Name</label>
                    <input required value={benefitForm.name} onChange={(e) => setBenefitForm({ ...benefitForm, name: e.target.value })} placeholder="e.g. TSA PreCheck Credit" />
                  </div>
                  <div className="form-group">
                    <label>Category</label>
                    <select value={benefitForm.category} onChange={(e) => setBenefitForm({ ...benefitForm, category: e.target.value as BenefitCategory })}>
                      {BENEFIT_CATEGORY_ORDER.map((c) => <option key={c} value={c}>{BENEFIT_CATEGORY_LABELS[c]}</option>)}
                    </select>
                  </div>
                </div>
                <div className="form-group">
                  <label>Description (optional)</label>
                  <input value={benefitForm.description} onChange={(e) => setBenefitForm({ ...benefitForm, description: e.target.value })} />
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label>Annual Value ($)</label>
                    <input required type="number" step="0.01" value={benefitForm.annual_value} onChange={(e) => setBenefitForm({ ...benefitForm, annual_value: Number(e.target.value) })} />
                  </div>
                  <div className="form-group">
                    <label>Reset Date (optional)</label>
                    <input type="date" value={benefitForm.reset_date} onChange={(e) => setBenefitForm({ ...benefitForm, reset_date: e.target.value })} />
                  </div>
                </div>
                <div className="modal-actions">
                  <button type="button" className="btn btn-ghost" onClick={() => setShowBenefitModal(false)}>Cancel</button>
                  <button type="submit" className="btn btn-primary">Add Benefit</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Edit Rule Modal */}
        {editRuleId !== null && editRuleForm && (
          <div className="modal-overlay" onClick={() => setEditRuleId(null)}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
              <h2>Edit Reward Rule</h2>
              <div className="form-row">
                <div className="form-group">
                  <label>Category</label>
                  <select value={editRuleForm.category} onChange={(e) => setEditRuleForm({ ...editRuleForm, category: e.target.value })}>
                    {ALL_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Base Rate ({card.reward_type === "cashback" ? "%" : "x"})</label>
                  <input type="number" step="0.01" value={editRuleForm.reward_rate} onChange={(e) => setEditRuleForm({ ...editRuleForm, reward_rate: e.target.value })} placeholder="e.g. 3" />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Bonus Rate (not affected by multiplier)</label>
                  <input type="number" step="0.01" value={editRuleForm.bonus_rate} onChange={(e) => setEditRuleForm({ ...editRuleForm, bonus_rate: e.target.value })} placeholder="0" />
                </div>
                <div className="form-group">
                  <label>Spending Cap ($, optional)</label>
                  <input type="number" step="0.01" value={editRuleForm.annual_cap} onChange={(e) => setEditRuleForm({ ...editRuleForm, annual_cap: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Description (optional)</label>
                  <input value={editRuleForm.description} onChange={(e) => setEditRuleForm({ ...editRuleForm, description: e.target.value })} />
                </div>
              </div>
              <label className="checkbox-label" style={{ marginBottom: 12 }}>
                <input type="checkbox" checked={editRuleForm.is_rotating} onChange={(e) => setEditRuleForm({ ...editRuleForm, is_rotating: e.target.checked })} />
                Rotating quarterly category
              </label>
              {editRuleForm.is_rotating && (
                <div className="form-group">
                  <label>Quarter (1-4)</label>
                  <input type="number" min="1" max="4" value={editRuleForm.quarter} onChange={(e) => setEditRuleForm({ ...editRuleForm, quarter: e.target.value })} />
                </div>
              )}
              <div className="modal-actions">
                <button className="btn btn-ghost" onClick={() => setEditRuleId(null)}>Cancel</button>
                <button className="btn btn-primary" onClick={saveEditRule}>Save</button>
              </div>
            </div>
          </div>
        )}

        {/* Edit Benefit Modal */}
        {editBenefitId !== null && editBenefitForm && (
          <div className="modal-overlay" onClick={() => setEditBenefitId(null)}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
              <h2>Edit Benefit</h2>
              <div className="form-row">
                <div className="form-group">
                  <label>Benefit Name</label>
                  <input value={editBenefitForm.name} onChange={(e) => setEditBenefitForm({ ...editBenefitForm, name: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Category</label>
                  <select value={editBenefitForm.category} onChange={(e) => setEditBenefitForm({ ...editBenefitForm, category: e.target.value })}>
                    {BENEFIT_CATEGORY_ORDER.map((c) => <option key={c} value={c}>{BENEFIT_CATEGORY_LABELS[c]}</option>)}
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label>Description (optional)</label>
                <input value={editBenefitForm.description} onChange={(e) => setEditBenefitForm({ ...editBenefitForm, description: e.target.value })} />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Annual Value ($)</label>
                  <input type="number" step="0.01" value={editBenefitForm.annual_value} onChange={(e) => setEditBenefitForm({ ...editBenefitForm, annual_value: e.target.value })} placeholder="0" />
                </div>
                <div className="form-group" style={{ display: "flex", alignItems: "end", paddingBottom: 4 }}>
                  <label className="checkbox-label">
                    <input type="checkbox" checked={!editBenefitForm.is_actionable} onChange={(e) => setEditBenefitForm({ ...editBenefitForm, is_actionable: !e.target.checked })} />
                    Passive perk (always on)
                  </label>
                </div>
              </div>
              <div className="modal-actions">
                <button className="btn btn-ghost" onClick={() => setEditBenefitId(null)}>Cancel</button>
                <button className="btn btn-primary" onClick={saveEditBenefit}>Save</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
