import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getAllBenefits, updateBenefit } from "../services/api";
import type { BenefitsSummary, BenefitWithCard, BenefitCategory } from "../types";
import { BENEFIT_CATEGORY_LABELS, BENEFIT_CATEGORY_ORDER } from "../types";
import { ChevronDown } from "lucide-react";

// Merge same-name $0 passive benefits into one row with multiple cards
interface MergedBenefit {
  name: string;
  description: string | null;
  cards: { card_id: number; card_name: string; card_color: string }[];
  // Use first benefit's data for display
  first: BenefitWithCard;
  merged: boolean;
}

function mergeBenefits(benefits: BenefitWithCard[]): (BenefitWithCard | MergedBenefit)[] {
  const actionable: BenefitWithCard[] = [];
  const passiveGroups = new Map<string, MergedBenefit>();

  for (const b of benefits) {
    if (b.is_actionable || b.annual_value > 0) {
      actionable.push(b);
    } else {
      const key = b.name.toLowerCase();
      const existing = passiveGroups.get(key);
      if (existing) {
        if (!existing.cards.some((c) => c.card_id === b.card_id)) {
          existing.cards.push({ card_id: b.card_id, card_name: b.card_name, card_color: b.card_color });
        }
      } else {
        passiveGroups.set(key, {
          name: b.name,
          description: b.description,
          cards: [{ card_id: b.card_id, card_name: b.card_name, card_color: b.card_color }],
          first: b,
          merged: true,
        });
      }
    }
  }
  return [...actionable, ...passiveGroups.values()];
}

function isMerged(item: BenefitWithCard | MergedBenefit): item is MergedBenefit {
  return "merged" in item && item.merged;
}

const fmt = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

type StatusFilter = "all" | "used" | "unused";

function MergedRow({ item }: { item: MergedBenefit }) {
  const [expanded, setExpanded] = useState(false);
  const MAX_DOTS = 2;
  const showDots = expanded ? item.cards : item.cards.slice(0, MAX_DOTS);
  const extra = item.cards.length - MAX_DOTS;

  return (
    <tr>
      <td>
        <div style={{ fontWeight: 500 }}>{item.name}</div>
        {item.description && <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>{item.description}</div>}
      </td>
      <td>
        <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
          {showDots.map((c) => (
            <span key={c.card_id} title={c.card_name} style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: c.card_color }} />
          ))}
          {!expanded && extra > 0 && (
            <span
              style={{ fontSize: 11, color: "var(--text-muted)", cursor: "pointer" }}
              onClick={() => setExpanded(true)}
            >+{extra}</span>
          )}
          <span style={{ fontSize: 12, color: "var(--text-muted)", marginLeft: 4 }}>{item.cards.length} cards</span>
        </div>
        {expanded && (
          <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
            {item.cards.map((c) => c.card_name).join(", ")}
          </div>
        )}
      </td>
      <td>—</td>
      <td><span className="badge" style={{ background: "rgba(99, 102, 241, 0.1)", color: "var(--primary)" }}>Always On</span></td>
    </tr>
  );
}

export default function Benefits() {
  const [data, setData] = useState<BenefitsSummary | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<BenefitCategory | "all">("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const navigate = useNavigate();

  const load = () => {
    const params: any = {};
    if (categoryFilter !== "all") params.category = categoryFilter;
    if (statusFilter === "used") params.is_used = true;
    if (statusFilter === "unused") params.is_used = false;
    getAllBenefits(params).then(setData).catch(() => {});
  };

  useEffect(() => { load(); }, [categoryFilter, statusFilter]);

  const toggleUsed = async (b: BenefitWithCard) => {
    await updateBenefit(b.card_id, b.id, { is_used: !b.is_used });
    // Update local state without re-fetching to preserve order
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        used_count: prev.used_count + (b.is_used ? -1 : 1),
        benefits: prev.benefits.map((x) => x.id === b.id ? { ...x, is_used: !x.is_used } : x),
      };
    });
  };

  if (!data) return <p style={{ color: "var(--text-muted)" }}>Loading...</p>;

  // Group benefits by category, passive perks at bottom within each group
  const grouped: Record<string, BenefitWithCard[]> = {};
  for (const b of data.benefits) {
    if (!grouped[b.category]) grouped[b.category] = [];
    grouped[b.category].push(b);
  }
  for (const cat of Object.keys(grouped)) {
    grouped[cat].sort((a, b) => {
      const rank = (x: typeof a) => x.is_actionable && !x.is_hidden ? 0 : x.is_hidden ? 1 : 2;
      return rank(a) - rank(b);
    });
  }

  const netValue = data.total_value - data.total_annual_fees;

  return (
    <div>
      <div className="page-header">
        <h1>All Benefits</h1>
        <p>Browse and track benefits across all your cards</p>
      </div>

      {/* Summary */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="label">Total Benefits Value</div>
          <div className="value success">{fmt(data.total_value)}/yr</div>
        </div>
        <div className="stat-card">
          <div className="label">Net Value</div>
          <div className={`value ${netValue >= 0 ? "success" : "danger"}`}>{netValue >= 0 ? "+" : ""}{fmt(netValue)}</div>
        </div>
        <div className="stat-card">
          <div className="label">This Month</div>
          <div className="value">{data.monthly_used} <span style={{ fontSize: 16, color: "var(--text-muted)" }}>/ {data.monthly_total}</span></div>
          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>{fmt(data.monthly_value_used)} / {fmt(data.monthly_value_total)}</div>
        </div>
        <div className="stat-card">
          <div className="label">All Benefits Used</div>
          <div className="value">{data.used_count} <span style={{ fontSize: 16, color: "var(--text-muted)" }}>/ {data.total_count}</span></div>
        </div>
      </div>

      {/* Filters */}
      <div style={{ display: "flex", gap: 12, marginBottom: 24, flexWrap: "wrap", alignItems: "center" }}>
        <button
          className={`category-btn ${categoryFilter === "all" ? "active" : ""}`}
          onClick={() => setCategoryFilter("all")}
        >
          All
        </button>
        {BENEFIT_CATEGORY_ORDER.map((cat) => (
          <button
            key={cat}
            className={`category-btn ${categoryFilter === cat ? "active" : ""}`}
            onClick={() => setCategoryFilter(cat)}
          >
            {BENEFIT_CATEGORY_LABELS[cat]}
          </button>
        ))}
        <div style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
          {(["all", "unused", "used"] as StatusFilter[]).map((s) => (
            <button
              key={s}
              className={`btn ${statusFilter === s ? "btn-primary" : "btn-ghost"}`}
              style={{ padding: "6px 12px", fontSize: 13 }}
              onClick={() => setStatusFilter(s)}
            >
              {s === "all" ? "All" : s === "used" ? "Used" : "Unused"}
            </button>
          ))}
        </div>
      </div>

      {/* Grouped benefits */}
      {data.benefits.length === 0 ? (
        <div className="empty-state">
          <h3>No benefits found</h3>
          <p>Add cards with benefits to see them here</p>
        </div>
      ) : (
        BENEFIT_CATEGORY_ORDER.filter((cat) => grouped[cat]?.length).map((cat) => {
          const benefits = grouped[cat];
          const catValue = benefits.reduce((s, b) => s + b.annual_value, 0);
          return (
            <div key={cat} className="section">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <h2>{BENEFIT_CATEGORY_LABELS[cat]}</h2>
                <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
                  <span style={{ color: "var(--text-muted)", fontSize: 13 }}>{benefits.length} benefit{benefits.length !== 1 ? "s" : ""}</span>
                  {catValue > 0 && <span style={{ fontWeight: 600, color: "var(--success)" }}>{fmt(catValue)}/yr</span>}
                </div>
              </div>
              <table className="table">
                <thead>
                  <tr>
                    <th>Benefit</th>
                    <th>Card</th>
                    <th>Value</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {mergeBenefits(benefits).map((item) => {
                    if (isMerged(item)) {
                      return <MergedRow key={`m-${item.name}`} item={item} />;
                    }
                    const b = item;
                    return (
                    <tr key={b.id}>
                      <td>
                        <div style={{ fontWeight: 500 }}>{b.name}</div>
                        {b.description && <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>{b.description}</div>}
                      </td>
                      <td>
                        <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: b.card_color }} />
                          {b.card_name}
                        </span>
                      </td>
                      <td style={{ fontWeight: 600 }}>
                        {b.annual_value > 0 ? (
                          <div>
                            <div>{fmt(b.period_value)}{b.reset_period !== "none" && b.reset_period !== "annual" ? <span style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 400 }}>/{b.reset_period === "monthly" ? "mo" : b.reset_period === "quarterly" ? "qtr" : "6mo"}</span> : ""}</div>
                            {b.reset_period !== "none" && b.reset_period !== "annual" && (
                              <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 400 }}>{fmt(b.annual_value)}/yr</div>
                            )}
                          </div>
                        ) : "—"}
                      </td>
                      <td>
                        {b.is_hidden ? (
                          <span className="badge" style={{ background: "var(--surface-2)", color: "var(--text-muted)" }}>Hidden</span>
                        ) : b.is_actionable ? (
                          <button
                            className={`badge ${b.is_used ? "badge-success" : "badge-warning"}`}
                            style={{ cursor: "pointer", border: "none" }}
                            onClick={() => toggleUsed(b)}
                            title="Click to toggle"
                          >
                            {b.is_used ? "Used" : "Unused"}
                          </button>
                        ) : (
                          <span className="badge" style={{ background: "rgba(99, 102, 241, 0.1)", color: "var(--primary)" }}>Always On</span>
                        )}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        })
      )}
    </div>
  );
}
