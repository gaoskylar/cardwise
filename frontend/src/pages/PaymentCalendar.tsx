import { useEffect, useState } from "react";
import { getCards } from "../services/api";
import type { CreditCard } from "../types";
import CardDetail from "./CardDetail";

const fmt = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

interface PaymentEvent {
  cardId: number;
  cardName: string;
  color: string;
  amount: number;
  date: Date;
  daysUntil: number;
  isPast: boolean;
}

function formatDate(d: Date): string {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${days[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}`;
}

function buildPayments(cards: CreditCard[]): PaymentEvent[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const events: PaymentEvent[] = [];

  for (const card of cards) {
    if (!card.payment_due_day || card.statement_balance <= 0) continue;

    // Generate due date for this month only
    const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    const day = Math.min(card.payment_due_day, daysInMonth);
    const due = new Date(today.getFullYear(), today.getMonth(), day);
    due.setHours(0, 0, 0, 0);

    const diff = Math.round((due.getTime() - today.getTime()) / 86400000);
    if (diff >= -7) {
      events.push({
        cardId: card.id,
        cardName: card.name,
        color: card.color,
        amount: card.statement_balance,
        date: due,
        daysUntil: diff,
        isPast: diff < 0,
      });
    }
  }

  // Deduplicate (same card can't appear twice for the same date)
  const seen = new Set<string>();
  const unique = events.filter((e) => {
    const key = `${e.cardId}-${e.date.toISOString()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  unique.sort((a, b) => a.date.getTime() - b.date.getTime());
  return unique;
}

function daysLabel(d: number): string {
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  if (d === -1) return "Yesterday";
  if (d < 0) return `${Math.abs(d)}d ago`;
  return `in ${d}d`;
}

function urgencyClass(d: number): string {
  if (d < 0) return "badge-danger";
  if (d <= 3) return "badge-danger";
  if (d <= 7) return "badge-warning";
  return "badge-success";
}

export default function PaymentCalendar() {
  const [cards, setCards] = useState<CreditCard[]>([]);
  const [detailCardId, setDetailCardId] = useState<number | null>(null);

  const loadCards = () => getCards().then((c) => setCards(c.filter((card) => card.is_active))).catch(() => {});

  useEffect(() => {
    loadCards();
  }, []);

  const payments = buildPayments(cards);

  // Group by date string for section headers
  const groups: { label: string; dateStr: string; isToday: boolean; events: PaymentEvent[] }[] = [];
  let totalUpcoming = 0;

  for (const p of payments) {
    const dateStr = p.date.toDateString();
    const last = groups[groups.length - 1];
    if (last && last.dateStr === dateStr) {
      last.events.push(p);
    } else {
      groups.push({
        label: formatDate(p.date),
        dateStr,
        isToday: p.daysUntil === 0,
        events: [p],
      });
    }
    if (!p.isPast) totalUpcoming += p.amount;
  }

  // Due within buckets
  const now = new Date();
  const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  endOfMonth.setHours(0, 0, 0, 0);
  const daysToEom = Math.round((endOfMonth.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000);

  // Two rolling date milestones: always show the next 15th and next end-of-month
  const today2 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const milestones: { date: Date }[] = [];
  // Current month 15th
  const mid1 = new Date(now.getFullYear(), now.getMonth(), 15);
  // Current month end
  const eom1 = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  // Next month 15th
  const mid2 = new Date(now.getFullYear(), now.getMonth() + 1, 15);
  // Next month end
  const eom2 = new Date(now.getFullYear(), now.getMonth() + 2, 0);

  for (const d of [mid1, eom1, mid2, eom2]) {
    d.setHours(0, 0, 0, 0);
    if (d > today2 && milestones.length < 2) milestones.push({ date: d });
  }

  const dateBuckets: { label: string; maxDays: number }[] = [
    { label: "Due in 3 days", maxDays: 3 },
    { label: "Due in 7 days", maxDays: 7 },
    ...milestones.map((m) => ({
      label: `Due by ${m.date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`,
      maxDays: Math.round((m.date.getTime() - today2.getTime()) / 86400000),
    })),
  ];

  const dueCounts = dateBuckets.map((b) => ({
    label: b.label,
    total: payments.filter((p) => p.daysUntil >= 0 && p.daysUntil <= b.maxDays).reduce((s, p) => s + p.amount, 0),
    count: payments.filter((p) => p.daysUntil >= 0 && p.daysUntil <= b.maxDays).length,
  }));

  // Find where "today" falls to insert a marker if there's no payment today
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const hasToday = groups.some((g) => g.isToday);

  // Find the index to insert the "today" marker (between past and future)
  let todayInsertIdx = 0;
  if (!hasToday) {
    for (let i = 0; i < groups.length; i++) {
      if (groups[i].events[0].daysUntil >= 0) break;
      todayInsertIdx = i + 1;
    }
  }

  // Date markers: 15th and end of current month
  const dateMarkers: { date: Date; label: string }[] = [];
  {
    const daysInMo = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const mid = new Date(now.getFullYear(), now.getMonth(), 15);
    mid.setHours(0, 0, 0, 0);
    const eom = new Date(now.getFullYear(), now.getMonth(), daysInMo);
    eom.setHours(0, 0, 0, 0);

    if (mid > today) dateMarkers.push({ date: mid, label: mid.toLocaleDateString("en-US", { month: "short", day: "numeric" }) });
    if (eom > today) dateMarkers.push({ date: eom, label: eom.toLocaleDateString("en-US", { month: "short", day: "numeric" }) });
  }

  // For each group, check if a date marker falls before it
  const getGroupDate = (gi: number) => groups[gi]?.events[0]?.date ?? new Date(9999, 0);

  return (
    <div>
      <div className="page-header">
        <h1>Payments</h1>
        <p>Upcoming payments for the next 30 days</p>
      </div>

      {/* Summary buckets */}
      <div className="pay-summary">
        {dueCounts.map((b) => (
          <div key={b.label} className="pay-summary-item">
            <span className="pay-summary-label">{b.label}</span>
            <span className="pay-summary-value">{fmt(b.total)}</span>
            <span className="pay-summary-count">{b.count} payment{b.count !== 1 ? "s" : ""}</span>
          </div>
        ))}
      </div>

      {payments.length === 0 ? (
        <div className="empty-state">
          <h3>No upcoming payments</h3>
          <p>All clear! No payments due in the next 30 days.</p>
        </div>
      ) : (
        <div className="pay-timeline">
          {groups.map((group, gi) => {
            // Collect markers that fall before this group's date
            const markersHere = dateMarkers.filter((dm) => {
              const groupDate = getGroupDate(gi);
              const prevDate = gi > 0 ? getGroupDate(gi - 1) : new Date(0);
              return dm.date > prevDate && dm.date <= groupDate && dm.date.toDateString() !== groupDate.toDateString();
            });

            return (
              <div key={group.dateStr}>
                {/* Date markers before this group */}
                {markersHere.map((dm) => (
                  <div key={dm.label} className="pay-date-marker">
                    <div className="pay-date-marker-line" />
                    <span className="pay-date-marker-label">{dm.label}</span>
                    <div className="pay-date-marker-line" />
                  </div>
                ))}

                {/* Insert today marker if needed */}
                {!hasToday && gi === todayInsertIdx && (
                  <div className="pay-today-marker">
                    <div className="pay-today-line" />
                    <span className="pay-today-label">Today</span>
                    <div className="pay-today-line" />
                  </div>
                )}

                <div className={`pay-date-group ${group.isToday ? "is-today" : ""}`}>
                  <div className="pay-date-header">
                    <span className="pay-date-label">{group.label}</span>
                    {group.isToday && <span className="badge badge-success" style={{ marginLeft: 8 }}>Today</span>}
                    {group.events[0].daysUntil !== 0 && (
                      <span style={{ fontSize: 12, color: "var(--text-muted)", marginLeft: 8 }}>
                        {daysLabel(group.events[0].daysUntil)}
                      </span>
                    )}
                  </div>

                  {group.events.map((p) => (
                    <div key={p.cardId} className={`pay-event ${p.isPast ? "past" : ""}`} style={{ cursor: "pointer" }} onClick={() => setDetailCardId(p.cardId)}>
                      <div className="pay-event-dot" style={{ background: p.color }} />
                      <div className="pay-event-info">
                        <span className="pay-event-name">{p.cardName}</span>
                      </div>
                      <span className={`badge ${urgencyClass(p.daysUntil)}`}>{daysLabel(p.daysUntil)}</span>
                      <span className="pay-event-amount">{fmt(p.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          {/* Insert today marker at end if all payments are past */}
          {!hasToday && todayInsertIdx === groups.length && (
            <div className="pay-today-marker">
              <div className="pay-today-line" />
              <span className="pay-today-label">Today</span>
              <div className="pay-today-line" />
            </div>
          )}

          {/* Trailing date markers after last group */}
          {dateMarkers
            .filter((dm) => groups.length === 0 || dm.date > getGroupDate(groups.length - 1))
            .map((dm) => (
              <div key={dm.label} className="pay-date-marker">
                <div className="pay-date-marker-line" />
                <span className="pay-date-marker-label">{dm.label}</span>
                <div className="pay-date-marker-line" />
              </div>
            ))}
        </div>
      )}

      {detailCardId !== null && (
        <CardDetail
          cardId={detailCardId}
          onClose={() => setDetailCardId(null)}
          onDeleted={() => { setDetailCardId(null); loadCards(); }}
          onUpdated={loadCards}
        />
      )}
    </div>
  );
}
