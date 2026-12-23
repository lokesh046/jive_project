import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { EventItem } from "../types";
import { formatDate, formatTime, isPast } from "../lib/format";
import { Loader } from "../components/Loader";
import { SafeImage } from "../components/SafeImage";
import { EventArtwork } from "../components/EventArtwork";
import { AllExperiencesLink } from "../components/AllExperiencesLink";
import { EventLink } from "../components/EventLink";
import { TicketLink } from "../components/TicketLink";
import { AddToCalendar } from "../components/AddToCalendar";
import { ShareMenu } from "../components/ShareMenu";
import { GallerySection } from "../gallery/GallerySection";
import type { GalleryItem } from "../gallery/types";
import { ContactButtons } from "../components/ContactButtons";
import { sizedUrl } from "../gallery/layout";
import { VenueSection } from "../venue/VenueSection";

function EventFilm({ event, next }: { event: EventItem; next: EventItem | null }) {
  const page = useRef<HTMLElement>(null);
  const artwork = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const past = isPast(event.start_at);
  const where = [event.venue_name, event.address].filter(Boolean).join(", ");
  const artistItems = useMemo<GalleryItem[]>(() => event.artists.map((a, i) => ({
    id: `artist-${i}`, label: a.name, kicker: a.role || undefined, description: a.bio || undefined, image: a.photo_url, href: a.link || undefined,
  })), [event.artists]);
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    document.title = `${event.title} — JIVE Experiences`;
    heading.current?.focus({ preventScroll: true });
  }, [event.slug, event.title]);

  useEffect(() => {
    const root = page.current;
    if (!root) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-revealed");
          observer.unobserve(entry.target);
        }
      }
    }, { threshold: .1 });
    root.querySelectorAll("[data-event-reveal]").forEach((node) => observer.observe(node));
    let frame = 0;
    const paint = () => {
      frame = 0;
      if (!artwork.current) return;
      const rect = artwork.current.getBoundingClientRect();
      const height = window.innerHeight;
      if (rect.bottom < 0 || rect.top > height) return;
      const entered = 1 - rect.top / height;
      const ramp = (start: number, end: number) => {
        if (reduced.matches) return 1;
        const x = Math.min(1, Math.max(0, (entered - start) / (end - start)));
        return x * x * (3 - 2 * x);
      };
      const style = artwork.current.style;
      style.setProperty("--wave-lift", String(ramp(.45, 1)));
      style.setProperty("--image-scale", String(1 + .22 * (1 - ramp(.1, 1.28))));
      style.setProperty("--first-line", String(ramp(.35, .76)));
      style.setProperty("--second-line", String(ramp(.53, .94)));
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(paint); };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    reduced.addEventListener("change", schedule);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      reduced.removeEventListener("change", schedule);
    };
  }, [event.slug, next?.slug]);

  return (
    <article className="event-film" ref={page}>
      <section className="film-intro" aria-labelledby="film-title">
        <div className="film-navigation"><AllExperiencesLink>← All experiences</AllExperiencesLink><span>JIVE / {past ? "ARCHIVE" : "LIVE"}</span><a href="#film-image">Discover ↓</a></div>
        <div className="film-title-wrap"><EventArtwork event={event} detail /><p className="eyebrow">A JIVE experience</p><h1 ref={heading} tabIndex={-1} id="film-title">{event.title}</h1>{(event.category || event.tags.length > 0) && <ul className="film-tags" aria-label="Category and tags">{event.category && <li><Link className="is-category" to={`/?${past ? "when=past&" : ""}category=${encodeURIComponent(event.category)}#events`}>{event.category}</Link></li>}{event.tags.map((t) => <li key={t}><Link to={`/?${past ? "when=past&" : ""}tag=${encodeURIComponent(t)}#events`}>#{t}</Link></li>)}</ul>}</div>
        <div className="film-credit"><span>Presented by</span><strong>JIVE Experiences</strong><span>At</span><strong>{event.venue_name}</strong></div>
        <dl className="film-details">
          <div><dt>Date</dt><dd>{formatDate(event.start_at, event.timezone)}</dd></div>
          <div><dt>Time</dt><dd>{formatTime(event.start_at, event.timezone)} <span className="film-timezone">/ {event.timezone}</span></dd></div>
          <div><dt>Location</dt><dd>{event.map_link ? <a href={event.map_link} target="_blank" rel="noopener noreferrer">{where} ↗</a> : where}</dd></div>
          <div><dt>Status</dt><dd>{past ? "Event ended" : "Upcoming experience"}</dd></div>
        </dl>
        <div className="film-booking">
          <span className="film-cross top-left" aria-hidden="true">+</span><span className="film-cross top-right" aria-hidden="true">+</span><span className="film-cross bottom-left" aria-hidden="true">+</span><span className="film-cross bottom-right" aria-hidden="true">+</span>
          {!past && <TicketLink className="film-action" event={event}><span>Get tickets</span><span aria-hidden="true">↗</span></TicketLink>}
          <a className="film-action" href="#film-story"><span>{past ? "The experience" : "Discover more"}</span><span aria-hidden="true">↓</span></a>
        </div>
        <div className="film-tools">{!past && <AddToCalendar event={event} />}<ShareMenu event={event} /></div>
      </section>
      <div ref={artwork} className="film-reveal">
        <section id="film-image" className="film-image" aria-label={`${event.title} artwork`}>
          <div className="film-image-media"><SafeImage key={event.image_url} src={sizedUrl(event.image_url, 1600, "q_auto:good")} alt={event.title} loading="lazy" decoding="async" /></div>
          <div className="film-image-shade" />
          <div className="film-image-content">
            <p className="film-image-eyebrow">JIVE EXPERIENCES / {past ? "THE ARCHIVE" : "BE PART OF IT"}</p>
            <div className="film-image-line"><span>Be here.</span></div>
            <div className="film-image-line"><span>Feel it all.</span></div>
            <div className="film-image-line film-image-link"><a href="#film-story">Explore the experience <span aria-hidden="true">↓</span></a></div>
            <div className="film-image-bottom"><span>{event.venue_name}</span><span>{formatDate(event.start_at, event.timezone)}</span></div>
          </div>
        </section>
      </div>
      <section className="film-story" id="film-story" aria-labelledby="film-story-title">
        <div className="film-story-copy" data-event-reveal>
          <h2 id="film-story-title" className="eyebrow">The experience</h2>
          <div className="film-story-description">
            {event.description.replace(/\\\s*\n/g, "\n").split(/\n\s*\n/).filter((text) => text.trim()).map((text, index) => {
              const category = text.trim().match(/^([A-Z][A-Z ]+)(\s*\([^)]*\))?:\s*([\s\S]+)$/);
              return category ? (
                <section className="film-ticket-category" key={index}>
                  <h3>{category[1].trim()}</h3>
                  {category[2] && <p className="film-ticket-note">{category[2].trim().slice(1, -1)}</p>}
                  <p>{category[3]}</p>
                </section>
              ) : <p className="film-story-paragraph" key={index}>{text.trim()}</p>;
            })}
          </div>
          {!past && <ContactButtons event={event} />}
        </div>
        <aside className="film-story-aside" data-event-reveal><p className="eyebrow">Be part of the room</p><p>{where}</p>{(event.map_link || !past) && <div className="film-story-links">{event.map_link && <a className="text-link" href={event.map_link} target="_blank" rel="noopener noreferrer">Get directions ↗</a>}{!past && <TicketLink className="text-link" event={event}>Book your place ↗</TicketLink>}</div>}</aside>
      </section>
      <GallerySection id="film-lineup-title" title={artistItems.length === 1 ? "Artist performing tonight" : "Artists performing tonight"} items={artistItems} />
      <VenueSection event={event} />
      {event.rules.length > 0 && <section className="film-rules" aria-labelledby="film-rules-title">
        <h2 id="film-rules-title" className="section-title" data-event-reveal>Event rules</h2>
        <ol className="rules-list" data-event-reveal>
          {event.rules.map((r, i) => <li key={i}><span aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>{r}</li>)}
        </ol>
      </section>}
      {!past && <div className="film-cta" data-event-reveal>
        <TicketLink className="btn btn-gold film-cta-btn" event={event}>Get tickets <span aria-hidden="true">↗</span></TicketLink>
      </div>}
      {next ? <section className="film-next" aria-label="Next experience">
        <div className="film-next-rules" aria-hidden="true"><span /><span /><span /><span /></div>
        <EventLink event={next} className="film-next-link"><span className="eyebrow">Next experience ↗</span><div className="film-next-poster"><SafeImage key={next.image_url} src={next.image_url} alt="" loading="lazy" /></div><h2>{next.title}</h2><span className="film-next-label">Discover the next experience <span aria-hidden="true">→</span></span></EventLink>
      </section> : <div className="film-return"><AllExperiencesLink className="film-action">Explore all experiences ↗</AllExperiencesLink></div>}
    </article>
  );
}

export function EventDetail() {
  const { slug = "" } = useParams();
  const { state } = useLocation();
  const preview = (state as { event?: EventItem } | null)?.event;
  const seed = preview?.slug === slug ? preview : null;
  const [event, setEvent] = useState<EventItem | null>(seed);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [error, setError] = useState<{ status: number; msg: string } | null>(null);

  useEffect(() => {
    let active = true;
    api.listEvents("all").then((items) => { if (active) setEvents(items); }).catch(() => {});
    return () => { active = false; };
  }, []);
  useEffect(() => {
    let active = true;
    window.scrollTo({ top: 0, behavior: "instant" });
    setEvent(seed);
    setError(null);
    api.getEvent(slug).then((item) => { if (active) setEvent(item); })
      .catch((e: ApiError) => { if (active) setError({ status: e.status, msg: e.message }); });
    return () => { active = false; };
  }, [slug, seed]);

  if (error) return <section className="section state"><h1 className="gold-text">{error.status === 404 ? "Event not found" : "Something went wrong"}</h1><p>{error.status === 404 ? "This event doesn't exist or is no longer available." : error.msg}</p><Link className="btn btn-gold" to="/">Back to events</Link></section>;
  const current = event?.slug === slug ? event : seed;
  if (!current) return <Loader label="Loading event" />;
  const index = events.findIndex((item) => item.slug === slug);
  const next = events.length > 1 && index >= 0 ? events[(index + 1) % events.length] : events.find((item) => item.slug !== slug) ?? null;
  return <EventFilm key={current.slug} event={current} next={next} />;
}
