import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import "./circular-split-roll.css";

gsap.registerPlugin(ScrollTrigger);

export interface CircularSplitRollLinkProps {
  className?: string;
  tabIndex?: number;
  "aria-hidden"?: boolean;
  children: ReactNode;
}

export interface CircularSplitRollItem {
  id: string | number;
  title: string;
  meta?: string;
  image: ReactNode;
  /** Wraps the title and the image in the item's own link. */
  renderLink: (props: CircularSplitRollLinkProps) => ReactNode;
  /** Extra content that unfolds under the title while the item is in focus. */
  details?: ReactNode;
}

interface Props {
  items: CircularSplitRollItem[];
  restore?: { scrollY: number; itemId: string };
  /** Arc radius in px at a 1200px wide window. */
  radius?: number;
  /** Image card width in px on a large window; the card is half as tall again. */
  cardSize?: number;
  /** Scroll distance per item, as a percentage of the screen height. */
  scrollPerItem?: number;
}

// Below this width, or with reduced motion, the items are shown as a plain list (see the stylesheet).
const WHEEL_QUERY = "(min-width: 1026px) and (prefers-reduced-motion: no-preference)";
// Position on the circle (0–1) where the focused title and image face each other.
const FOCUS = 0.75;

export default function CircularSplitRoll({ items, restore, radius = 500, cardSize = 330, scrollPerItem = 60 }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const moveWheel = useRef<((index: number) => void) | null>(null);
  const [active, setActive] = useState(0);
  const restored = useRef(false);
  useEffect(() => {
    const media = matchMedia("(max-width: 1025px) and (prefers-reduced-motion: no-preference)");
    let observer: IntersectionObserver | undefined;
    const nodes = Array.from(list.current?.querySelectorAll<HTMLElement>(".csr-mobile-meta, .csr-list-image, h3, .cd-facts, .cd-actions") ?? []);
    const setup = () => {
      observer?.disconnect();
      nodes.forEach((node) => node.classList.remove("csr-reveal"));
      if (!media.matches) return;
      observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.intersectionRatio >= .12) entry.target.classList.add("csr-reveal");
          else if (!entry.isIntersecting) entry.target.classList.remove("csr-reveal");
        });
      }, { threshold: [0, .12] });
      nodes.forEach((node) => observer!.observe(node));
    };
    setup();
    media.addEventListener("change", setup);
    return () => { observer?.disconnect(); media.removeEventListener("change", setup); };
  }, [items]);
  const go = (index: number) => {
    const next = Math.max(0, Math.min(items.length - 1, index));
    if (moveWheel.current) moveWheel.current(next);
    else if (list.current) {
      const card = list.current.children[next] as HTMLElement;
      list.current.scrollTo({ left: card.offsetLeft - (list.current.children[0] as HTMLElement).offsetLeft, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }
  };
  const controls = (className: string) => items.length > 1 && (
    <nav className={`csr-controls ${className}`} aria-label="Browse events">
      <button type="button" disabled={active === 0} onClick={() => go(active - 1)}>← Previous</button>
      <span aria-live="polite" aria-atomic="true">{active + 1} / {items.length}</span>
      <button type="button" disabled={active === items.length - 1} onClick={() => go(active + 1)}>Next event →</button>
    </nav>
  );

  // A layout effect, so the pinned stage is unwrapped again before React removes it.
  useLayoutEffect(() => {
    const mm = gsap.matchMedia();
    mm.add(WHEEL_QUERY, () => {
      const titles = gsap.utils.toArray<HTMLElement>(".csr-title", stage.current);
      const cards = gsap.utils.toArray<HTMLElement>(".csr-card", stage.current);
      const total = items.length;
      const steps = total - 1;
      let turned = 0; // 0 = first item in focus, `steps` = last

      const render = () => {
        setActive(Math.round(turned));
        const factor = Math.min(1, window.innerWidth / 1200);
        const card = Math.min(cardSize * factor, window.innerHeight * 0.46);
        root.current?.style.setProperty("--csr-card", `${card}px`);
        const r = radius * factor;

        const place = (node: HTMLElement, index: number, side: "left" | "right") => {
          const at = gsap.utils.wrap(0, 1, FOCUS + (index - turned) / total);
          const angle = at * Math.PI * 2 + (side === "left" ? Math.PI : 0);
          const facing = Math.sin(angle) * (side === "left" ? 1 : -1);
          const focus = Math.pow(gsap.utils.clamp(0, 1, ((facing + 1) / 2 - 0.45) / 0.55), 2.8);

          // The title stays on the circle; in focus it rises so title and details sit centred together.
          const details = node.querySelector<HTMLElement>(".csr-details");
          if (details) gsap.set(details, { autoAlpha: Math.pow(focus, 3) });
          const lift = details ? (details.offsetHeight / 2) * focus : 0;

          gsap.set(node, {
            x: Math.sin(angle) * r,
            y: Math.cos(angle) * r - lift,
            // Photos lean with the curve and stand upright in the middle.
            rotation: side === "right" ? -Math.cos(angle) * 14 : 0,
            xPercent: -50,
            yPercent: -50,
            scale: gsap.utils.interpolate(side === "left" ? 0.68 : 0.58, 1, focus),
            opacity: gsap.utils.interpolate(side === "left" ? 0.18 : 0.14, 1, focus),
            zIndex: Math.round(1 + focus * 40),
            pointerEvents: focus > 0.6 ? "auto" : "none",
          });
        };

        titles.forEach((node, i) => place(node, i, "left"));
        cards.forEach((node, i) => place(node, i, "right"));
      };

      render();
      if (steps < 1) {
        window.addEventListener("resize", render);
        return () => window.removeEventListener("resize", render);
      }

      const trigger = ScrollTrigger.create({
        trigger: stage.current,
        start: "top top",
        end: () => `+=${scrollPerItem * total}%`,
        pin: true,
        scrub: 1.2,
        invalidateOnRefresh: true,
        // Half a step of rest at each end, so the first and last items don't rush past.
        onUpdate: (self) => { turned = gsap.utils.clamp(0, steps, self.progress * total - 0.5); render(); },
        onRefresh: render,
      });
      moveWheel.current = (index) => {
        window.scrollTo({ top: trigger.start + ((index + 0.5) / total) * (trigger.end - trigger.start), behavior: "smooth" });
      };

      // Tabbing to an item turns the wheel to it.
      const stageNode = stage.current!;
      const onFocus = (e: FocusEvent) => {
        const target = e.target as HTMLElement;
        const index = titles.findIndex((node) => node.contains(target));
        if (index < 0 || !target.matches(":focus-visible") || Math.round(turned) === index) return;
        window.scrollTo({ top: trigger.start + ((index + 0.5) / total) * (trigger.end - trigger.start) });
      };
      stageNode.addEventListener("focusin", onFocus);

      // Sections above load late and change where this one starts.
      let timer = 0;
      let height = document.body.offsetHeight;
      const observer = new ResizeObserver(() => {
        if (document.body.offsetHeight === height) return;
        window.clearTimeout(timer);
        timer = window.setTimeout(() => { ScrollTrigger.refresh(); height = document.body.offsetHeight; }, 200);
      });
      observer.observe(document.body);

      return () => {
        moveWheel.current = null;
        observer.disconnect();
        window.clearTimeout(timer);
        stageNode.removeEventListener("focusin", onFocus);
      };
    });
    return () => mm.revert();
  }, [items, radius, cardSize, scrollPerItem]);

  useLayoutEffect(() => {
    if (!restore || restored.current || !items.length) return;
    // Wait for the lazy gallery and its pin spacer, not just the home page mount.
    const frame = requestAnimationFrame(() => {
      restored.current = true;
      ScrollTrigger.refresh();
      const index = Math.max(0, items.findIndex((item) => item.id === restore.itemId));
      const el = list.current;
      if (el && !matchMedia(WHEEL_QUERY).matches) {
        const first = el.children[0] as HTMLElement;
        const target = el.children[index] as HTMLElement;
        el.scrollTo({ left: target.offsetLeft - first.offsetLeft, behavior: "instant" });
        setActive(index);
      }
      window.scrollTo({ top: restore.scrollY, behavior: "instant" });
      ScrollTrigger.update();
    });
    return () => cancelAnimationFrame(frame);
  }, [restore, items]);

  return (
    <div className="csr" ref={root}>
      <div className="csr-stage" ref={stage}>
        {controls("csr-controls-desktop")}
        <div className="csr-side csr-side-left">
          {items.map((item) => (
            <div key={item.id} className="csr-title">
              {item.meta && <span>{item.meta}</span>}
              <h3>{item.renderLink({ children: item.title })}</h3>
              {item.details && <div className="csr-details">{item.details}</div>}
            </div>
          ))}
        </div>
        <div className="csr-side csr-side-right">
          {items.map((item) => (
            <div key={item.id} className="csr-card">
              {item.renderLink({ children: item.image, tabIndex: -1, "aria-hidden": true })}
            </div>
          ))}
        </div>
      </div>
      <ul className="csr-list" ref={list} onScroll={() => {
        const el = list.current;
        if (!el || !el.children.length) return;
        const start = (el.children[0] as HTMLElement).offsetLeft;
        let nearest = 0;
        Array.from(el.children).forEach((child, i) => {
          if (Math.abs((child as HTMLElement).offsetLeft - start - el.scrollLeft) < Math.abs((el.children[nearest] as HTMLElement).offsetLeft - start - el.scrollLeft)) nearest = i;
        });
        setActive(nearest);
      }}>
        {items.map((item) => (
          <li key={item.id}>
            <span className="csr-mobile-meta">{item.meta}</span>
            {item.renderLink({ className: "csr-list-image", children: item.image, tabIndex: -1, "aria-hidden": true })}
            <h3>{item.renderLink({ children: item.title })}</h3>
            {item.details}
          </li>
        ))}
      </ul>
      {controls("csr-controls-mobile")}
    </div>
  );
}
