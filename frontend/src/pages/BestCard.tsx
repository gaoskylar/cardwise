import { useEffect, useState } from "react";
import { getBestCardsAll } from "../services/api";
import { useSettings } from "../context/SettingsContext";
import type { CategoryBestCards, SpendingCategory } from "../types";
import { CATEGORY_LABELS } from "../types";
import {
  Utensils, ShoppingCart, Fuel, Plane, Hotel, ShoppingBag, Tv,
  Pill, Home, Train, Ticket, Zap, Phone, Dumbbell, Globe, Ellipsis,
} from "lucide-react";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, useSortable, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

const CATEGORY_ICONS: Record<SpendingCategory, React.ReactNode> = {
  dining: <Utensils size={20} />,
  groceries: <ShoppingCart size={20} />,
  gas: <Fuel size={20} />,
  travel: <Globe size={20} />,
  flights: <Plane size={20} />,
  hotels: <Hotel size={20} />,
  online_shopping: <ShoppingBag size={20} />,
  streaming: <Tv size={20} />,
  drugstores: <Pill size={20} />,
  home_improvement: <Home size={20} />,
  transit: <Train size={20} />,
  entertainment: <Ticket size={20} />,
  utilities: <Zap size={20} />,
  phone: <Phone size={20} />,
  gym: <Dumbbell size={20} />,
  other: <Ellipsis size={20} />,
};

const MEDAL_COLORS = ["#FFD700", "#C0C0C0", "#CD7F32"];

function SortableCategoryCard({ group }: { group: CategoryBestCards }) {
  const { showAsPercent } = useSettings();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: group.category });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    cursor: "grab",
  };

  return (
    <div ref={setNodeRef} style={style} className="best-cards-category" {...attributes} {...listeners}>
      <div className="best-cards-category-header">
        <span className="best-cards-category-icon">
          {CATEGORY_ICONS[group.category]}
        </span>
        <h3>{CATEGORY_LABELS[group.category]}</h3>
      </div>

      {group.recommendations.length === 0 ? (
        <p className="best-cards-empty">No cards</p>
      ) : (
        <div className="best-cards-list">
          {group.recommendations.map((rec, i) => (
            <div key={rec.card.id} className="best-cards-row">
              <div
                className="best-cards-rank"
                style={{ color: MEDAL_COLORS[i] || "var(--text-muted)" }}
              >
                #{i + 1}
              </div>
              <div
                className="best-cards-color-dot"
                style={{ background: rec.card.color }}
              />
              <div className="best-cards-info">
                <span className="best-cards-name">{rec.card.name}</span>
                <span className="best-cards-issuer">{rec.card.issuer}</span>
              </div>
              <div className="best-cards-rate-col">
                <span className="best-cards-rate">
                  {rec.card.reward_type === "cashback" || showAsPercent
                    ? `${rec.effective_value % 1 === 0 ? rec.effective_value : parseFloat(rec.effective_value.toFixed(2))}%`
                    : `${parseFloat(rec.effective_value.toFixed(1))}¢/$`}
                </span>
                {(rec.card.relationship_multiplier > 1 || rec.card.reward_type !== "cashback") && (
                  <span className="best-cards-value">
                    {rec.card.reward_type === "cashback" ? `${rec.reward_rate}% base` : `${rec.reward_rate}x`}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const BEST_CARD_ORDER_KEY = "cardwise-bestcard-order";

function loadBestCardOrder(): SpendingCategory[] | null {
  try {
    const saved = localStorage.getItem(BEST_CARD_ORDER_KEY);
    if (saved) return JSON.parse(saved);
  } catch { /* ignore */ }
  return null;
}

export default function BestCard() {
  const [data, setData] = useState<CategoryBestCards[]>([]);
  const [loading, setLoading] = useState(true);
  const { showAsPercent } = useSettings();

  useEffect(() => {
    getBestCardsAll()
      .then((fetched) => {
        const savedOrder = loadBestCardOrder();
        if (savedOrder) {
          const byCategory = new Map(fetched.map((g) => [g.category, g]));
          const ordered = savedOrder
            .map((cat) => byCategory.get(cat))
            .filter((g): g is CategoryBestCards => g != null);
          // Append any new categories not in saved order
          for (const g of fetched) {
            if (!savedOrder.includes(g.category)) ordered.push(g);
          }
          setData(ordered);
        } else {
          setData(fetched);
        }
      })
      .catch(() => setData([]))
      .finally(() => setLoading(false));
  }, []);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = data.findIndex((g) => g.category === active.id);
    const newIndex = data.findIndex((g) => g.category === over.id);
    const reordered = arrayMove(data, oldIndex, newIndex);
    setData(reordered);
    localStorage.setItem(BEST_CARD_ORDER_KEY, JSON.stringify(reordered.map((g) => g.category)));
  };

  return (
    <div>
      <div className="page-header">
        <h1>Best Card Finder</h1>
        <p>Your top cards for every spending category — drag to reorder</p>
      </div>

      {loading ? (
        <p style={{ color: "var(--text-muted)" }}>Loading...</p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={data.map((g) => g.category)} strategy={rectSortingStrategy}>
            <div className="best-cards-grid">
              {data.map((group) => (
                <SortableCategoryCard key={group.category} group={group} />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}
