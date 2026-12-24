import { sizedUrl } from "./layout";
import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { SafeImage } from "../components/SafeImage";
import type { GalleryItem } from "./types";

/**
 * A hand of cards fanned out like a poker hand. The picked card lifts out to the front; the name sits on the
 * left of the fan and the role, bio and link on the right. Hover lifts a card, a click or a swipe up picks it.
 */

export interface CardHandGalleryProps {
  items: readonly GalleryItem[];
  /** Card width in px. Height follows a 5:7 ratio. Shrinks to fit narrow containers. */
  cardWidth?: number;
}

/** Flick speed, in px/s, that selects a card regardless of how far it travelled. */
const SELECT_VELOCITY = -600;
/** Cards waiting in the hand sit behind the active one, so they ride smaller. */
const HAND_SCALE = 0.72;

/** Spread each card into a symmetric arc around the middle of the hand. */
function fanTransform(index: number, count: number, spacing: number) {
  const offset = index - (count - 1) / 2;
  // The arc keeps a constant total sweep, so a bigger hand fans tighter.
  const stepDeg = count > 1 ? Math.min(9, 46 / (count - 1)) : 0;
  const rotate = offset * stepDeg;
  return { rotate, x: offset * spacing, y: Math.abs(rotate) * 1.9 };
}

export function CardHandGallery({ items, cardWidth = 440 }: CardHandGalleryProps) {
  const reduce = useReducedMotion();
  const fanRef = React.useRef<HTMLDivElement>(null);
  // Set while a pointer drag is in flight so the trailing click is ignored.
  const draggingRef = React.useRef(false);
  const [fanWidth, setFanWidth] = React.useState<number | null>(null);
  const [activeId, setActiveId] = React.useState(items[0]?.id);
  const [hoveredId, setHoveredId] = React.useState<string | null>(null);
  // Dragging claims the vertical touch axis, so swipe-to-pick is for pointer devices only.
  const [canDrag, setCanDrag] = React.useState(false);

  const current = items.some((i) => i.id === activeId) ? activeId : items[0]?.id;
  const activeIndex = items.findIndex((i) => i.id === current);
  const active = items[activeIndex];

  React.useEffect(() => { setCanDrag(!window.matchMedia("(pointer: coarse)").matches); }, []);
  React.useEffect(() => {
    const node = fanRef.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setFanWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Cards shrink rather than overflow once the column gets narrow.
  const width = fanWidth === null ? cardWidth : Math.min(cardWidth, fanWidth * 0.8);
  const height = width * 1.4;
  const baseBottom = height * 0.09;
  const hoverLift = height * 0.34;
  const activeLift = height * 0.62;
  const selectDistance = -height * 0.5;

  const hand = items.filter((i) => i.id !== current);
  const hoveredIndex = hoveredId ? hand.findIndex((i) => i.id === hoveredId) : -1;
  const maxOffset = (hand.length - 1) / 2;
  const halfAvailable = fanWidth === null ? Number.POSITIVE_INFINITY : fanWidth / 2 - width * 0.45;
  const spacing = maxOffset > 0
    ? Math.min(width * (hand.length > 5 ? 0.43 : 0.52), Math.max(width * 0.23, halfAvailable / maxOffset))
    : 0;

  const cardTransition = reduce
    ? { duration: 0.16, ease: "easeOut" as const }
    : { damping: 30, mass: 0.9, stiffness: 340, type: "spring" as const };
  const textTransition = { duration: reduce ? 0 : 0.32 };
  const textOffset = reduce ? 0 : 10;

  const clearHover = (id: string) => setHoveredId((c) => (c === id ? null : c));
  const select = (item: GalleryItem) => {
    if (item.id === current) return;
    clearHover(item.id);
    setActiveId(item.id);
  };

  return (
    <div className="ch-wrap">
      <div className="ch-side ch-left">
        {active && (
          <motion.div key={active.id} initial={{ opacity: 0, y: textOffset }} animate={{ opacity: 1, y: 0 }} transition={textTransition}>
            <p className="ch-count">{String(activeIndex + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}</p>
            <h3 className="ch-name">{active.label}</h3>
          </motion.div>
        )}
      </div>

      <div className="ch-fan" ref={fanRef} style={{ minHeight: height * 1.78 }}>
        {items.map((item) => {
          const isActive = item.id === current;
          const handIndex = hand.findIndex((c) => c.id === item.id);
          let slot: { rotate: number; scale: number; x: number; y: number };
          let lift = { rotate: 0, scale: 1, x: 0, y: 0 };
          let zIndex: number;

          if (isActive) {
            slot = { rotate: 0, scale: 1, x: 0, y: -activeLift };
            zIndex = 100;
          } else {
            const fan = fanTransform(handIndex, hand.length, spacing);
            const isHovered = item.id === hoveredId;
            // Neighbours step aside, and the push falls off with distance.
            const dx = hoveredIndex !== -1 && !isHovered
              ? (Math.sign(handIndex - hoveredIndex) * width * 0.14) / Math.max(1, Math.abs(handIndex - hoveredIndex))
              : 0;
            // Lift to a constant height so hovered cards clear the bottom edge however far they droop.
            const dy = isHovered ? -hoverLift - fan.y : 0;
            // The inner layer lives in the slot's rotated, scaled frame, so map the screen-space offset back into it.
            const rad = (-fan.rotate * Math.PI) / 180;
            slot = { rotate: fan.rotate, scale: HAND_SCALE, x: fan.x, y: fan.y };
            lift = {
              rotate: isHovered ? -fan.rotate * 0.45 : 0,
              scale: isHovered ? 1.08 : 1,
              x: (dx * Math.cos(rad) - dy * Math.sin(rad)) / HAND_SCALE,
              y: (dx * Math.sin(rad) + dy * Math.cos(rad)) / HAND_SCALE,
            };
            zIndex = isHovered ? 60 : 10 + handIndex;
          }

          return (
            <motion.div
              key={item.id}
              className="ch-slot"
              animate={slot}
              initial={false}
              transition={cardTransition}
              onHoverStart={() => { if (!isActive) setHoveredId(item.id); }}
              onHoverEnd={() => clearHover(item.id)}
              style={{ bottom: baseBottom, marginLeft: -width / 2, zIndex }}
            >
              <motion.div animate={lift} initial={false} transition={cardTransition}>
                <motion.button
                  type="button"
                  className={`ch-card${isActive ? " is-active" : ""}`}
                  aria-label={item.label}
                  aria-pressed={isActive}
                  drag={canDrag && !isActive ? "y" : false}
                  dragConstraints={{ bottom: 0, top: -height * 1.65 }}
                  dragElastic={0.12}
                  dragSnapToOrigin
                  onBlur={() => clearHover(item.id)}
                  onFocus={() => { if (!isActive) setHoveredId(item.id); }}
                  onPointerDown={() => { draggingRef.current = false; }}
                  onDragStart={() => { draggingRef.current = true; }}
                  onDragEnd={(_e, info) => {
                    if (info.offset.y < selectDistance || info.velocity.y < SELECT_VELOCITY) select(item);
                  }}
                  // Enter and Space reach this natively; a drag never does, because the pointer sequence sets the flag first.
                  onClick={() => {
                    if (draggingRef.current) { draggingRef.current = false; return; }
                    select(item);
                  }}
                >
                  <span className="ch-face" style={{ width }}>
                    <SafeImage src={sizedUrl(item.image, innerWidth < 768 ? 640 : 960, "q_auto:good")} decoding="async" alt="" loading={isActive ? "eager" : "lazy"} />
                  </span>
                </motion.button>
              </motion.div>
            </motion.div>
          );
        })}
      </div>

      <div className="ch-side ch-right" aria-live="polite">
        {active && (
          <motion.div key={active.id} initial={{ opacity: 0, y: textOffset }} animate={{ opacity: 1, y: 0 }} transition={textTransition}>
            {active.kicker && <p className="ch-role">{active.kicker}</p>}
            {active.description && <p className="ch-bio">{active.description}</p>}
            {active.href && <a className="text-link ch-link" href={active.href} target="_blank" rel="noopener noreferrer">Follow ↗</a>}
          </motion.div>
        )}
      </div>
    </div>
  );
}

export default CardHandGallery;
