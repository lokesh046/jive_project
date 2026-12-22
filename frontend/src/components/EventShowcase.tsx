import { useEffect, useRef, useState } from "react";
import type { EventItem } from "../types";
import { EventLink } from "./EventLink";
import { SafeImage } from "./SafeImage";
import { TicketLink } from "./TicketLink";
import { sizedUrl } from "../gallery/layout";
import { formatDate, formatTime, isPast } from "../lib/format";
import type { DiscControls } from "../discs/discScene";

let lastSelectedSlug = "";

export function EventShowcase({ events }: { events: EventItem[] }) {
  const initial = Math.max(0, events.findIndex((event) => event.slug === lastSelectedSlug));
  const [index, setIndex] = useState(initial);
  const [ready, setReady] = useState(false);
  const [fallback, setFallback] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const controls = useRef<DiscControls | null>(null);
  const links = useRef<Array<HTMLAnchorElement | null>>([]);
  const event = events[index];

  useEffect(() => {
    if (!host.current) return;
    let cancelled = false;
    let controller: DiscControls | null = null;
    import("../discs/discScene").then(({ createDiscScene }) => {
      if (cancelled || !host.current) return;
      try {
        controller = createDiscScene(host.current, {
          events, initial,
          onSelect: (next) => { lastSelectedSlug = events[next].slug; setIndex(next); },
          onOpen: (next) => { links.current[next]?.click(); },
          onFailure: () => { setFallback(true); controller?.destroy(); controls.current = null; },
        });
        controls.current = controller;
        setReady(true);
      } catch { setFallback(true); }
    }).catch(() => { if (!cancelled) setFallback(true); });
    return () => { cancelled = true; controller?.destroy(); controls.current = null; };
  }, [events]);

  // Page scroll drives the discs continuously: they move as soon as you scroll, and settle on the
  // nearest event when you stop.
  useEffect(() => {
    const el = track.current;
    if (!el || events.length < 2) return;
    let frame = 0;
    let idle: ReturnType<typeof setTimeout> | undefined;
    let current = -1;
    const update = () => {
      frame = 0;
      const rect = el.getBoundingClientRect();
      // Short holds at both ends: the first and last discs stay put for a moment instead of the page rushing on.
      const head = window.innerHeight * .6, tail = window.innerHeight * .6;
      const span = Math.max(1, rect.height - window.innerHeight - head - tail);
      const progress = Math.min(1, Math.max(0, (-rect.top - head) / span));
      const value = progress * (events.length - 1);
      if (controls.current) controls.current.scrub(value);
      else {
        const next = Math.round(value);
        if (next !== current) { current = next; setIndex(next); lastSelectedSlug = events[next].slug; }
      }
      clearTimeout(idle);
      idle = setTimeout(() => {
        if (progress > 0 && progress < 1) controls.current?.select(Math.round(value));
      }, 380);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); cancelAnimationFrame(frame); clearTimeout(idle); };
  }, [events]);

  const select = (next: number) => {
    const target = Math.max(0, Math.min(events.length - 1, next));
    if (controls.current) controls.current.select(target);
    else { setIndex(target); lastSelectedSlug = events[target].slug; }
  };

  return (
    <div className="showcase-track cd-track" ref={track} style={{ "--event-count": events.length } as React.CSSProperties}>
    <div className="cd-showcase">
      <div className="cd-layout">
        <div className="cd-gallery">
          <div ref={host} className="cd-stage" tabIndex={fallback ? -1 : 0} role="group" aria-roledescription="3D event gallery" aria-label={`${event.title}, ${index + 1} of ${events.length}`} aria-describedby="cd-help" aria-keyshortcuts="ArrowLeft ArrowRight Home End Space Enter" hidden={fallback} />
          {(!ready || fallback) && <div className="cd-fallback"><EventLink event={event} aria-label={`Open ${event.title}`}><span className="event-disc"><SafeImage key={event.image_url} src={sizedUrl(event.image_url, 1200, "q_auto:best")} alt={event.title} /></span></EventLink>{!fallback && <span className="hint">Preparing the collection…</span>}</div>}
          <div className="cd-gallery-controls"><button type="button" disabled={index === 0} onClick={() => select(index - 1)} aria-label="Previous event">←</button><button type="button" disabled={index === events.length - 1} onClick={() => select(index + 1)} aria-label="Next event">→</button></div>
        </div>
        <div className="cd-info" key={event.slug}>
          <div className="cd-meta">
            <p className="eyebrow">EVENT {String(index + 1).padStart(2, "0")}</p>
            <h3><EventLink event={event}>{event.title}</EventLink></h3>
            <dl className="cd-facts"><div><dt>Date</dt><dd>{formatDate(event.start_at, event.timezone)}</dd></div><div><dt>Time</dt><dd>{formatTime(event.start_at, event.timezone)}</dd></div><div><dt>Venue</dt><dd>{event.venue_name}</dd></div></dl>
            <p className="cd-description">{event.description}</p>
          </div>
          <div className="cd-actions"><EventLink className="text-link" event={event} onClick={(e) => { if (controls.current && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) { e.preventDefault(); controls.current.open(); } }}>Explore event ↗</EventLink>{!isPast(event.start_at) && <TicketLink className="btn btn-gold" event={event}>Get tickets ↗</TicketLink>}{isPast(event.start_at) && <span className="eyebrow">Event ended</span>}</div>
        </div>
      </div>
      <p id="cd-help" className="sr-only">{fallback ? "Choose an event using the arrows." : "Scroll or drag to browse. Drag a disc to rotate. Press Enter to open."}</p>
      <div className="cd-route-links" aria-hidden="true">{events.map((item, i) => <EventLink key={item.slug} event={item} ref={(el) => { links.current[i] = el; }} tabIndex={-1}>{item.title}</EventLink>)}</div>
    </div>
    </div>
  );
}
