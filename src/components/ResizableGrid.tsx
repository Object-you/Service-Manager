import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Maximize2, Minimize2, RectangleHorizontal, StretchHorizontal } from "lucide-react";
import { useI18n } from "../contexts/I18nContext";
import { GridCardSizeEnum } from "../types/ui";

interface ResizableGridProps {
  children: ReactNode;
}

const CARD_COLUMN_MAP: Record<GridCardSizeEnum, number> = {
  [GridCardSizeEnum.Small]: 6,
  [GridCardSizeEnum.Medium]: 4,
  [GridCardSizeEnum.Large]: 2,
  [GridCardSizeEnum.ExtraLarge]: 1
};
const GRID_CARD_SIZE_STORAGE_KEY = "local-service-manager:grid-card-size";

function readStoredCardSize() {
  if (typeof window === "undefined") {
    return GridCardSizeEnum.Medium;
  }
  const stored = window.localStorage.getItem(GRID_CARD_SIZE_STORAGE_KEY);
  if (!stored) {
    return GridCardSizeEnum.Medium;
  }
  return Object.values(GridCardSizeEnum).includes(stored as GridCardSizeEnum)
    ? (stored as GridCardSizeEnum)
    : GridCardSizeEnum.Medium;
}

function ResizableGrid({ children }: ResizableGridProps) {
  const { t } = useI18n();
  const [cardSize, setCardSize] = useState(readStoredCardSize);
  const columnCount = CARD_COLUMN_MAP[cardSize];
  const cardSizeOptions = [
    { key: GridCardSizeEnum.Small, label: t.sizeSmall, icon: Minimize2, desc: t.sizeSmallDesc },
    { key: GridCardSizeEnum.Medium, label: t.sizeMedium, icon: RectangleHorizontal, desc: t.sizeMediumDesc },
    { key: GridCardSizeEnum.Large, label: t.sizeLarge, icon: Maximize2, desc: t.sizeLargeDesc },
    { key: GridCardSizeEnum.ExtraLarge, label: t.sizeExtraLarge, icon: StretchHorizontal, desc: t.sizeExtraLargeDesc }
  ] as const;

  useEffect(() => {
    window.localStorage.setItem(GRID_CARD_SIZE_STORAGE_KEY, cardSize);
  }, [cardSize]);

  const style = useMemo(
    () =>
      ({
        gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`
      }) as CSSProperties,
    [columnCount]
  );

  return (
    <div className="grid-wrapper">
      <div className="grid-resizer">
        <span className="grid-resizer-title">{t.cardSize}</span>
        <div className="size-segment">
          {cardSizeOptions.map((option) => {
            const Icon = option.icon;
            return (
              <button
                key={option.key}
                type="button"
                className={`size-segment-btn ${cardSize === option.key ? "active" : ""}`}
                onClick={() => setCardSize(option.key)}
              >
                <Icon size={14} />
                {option.label}
                <span className="size-segment-hint">{option.desc}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="service-grid" style={style}>
        {children}
      </div>
    </div>
  );
}

export default ResizableGrid;
