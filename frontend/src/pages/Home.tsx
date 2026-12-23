import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api, type EventWhen } from "../api/client";
import type { EventItem } from "../types";
import { EventShowcase } from "../components/EventShowcase";
import { HeroSphere } from "../components/HeroSphere";
import { NextEventPortal } from "../components/NextEventPortal";
import { Loader } from "../components/Loader";

function Hero() {
  return (
    <section className="hero hero-3d" aria-labelledby="hero-title">
      <HeroSphere />
      <div className="brand-stage">
        <h1 id="hero-title" className="sculpted-logo sculpted-logo-image">
          <img src="/brand/jive-gold-3d-1600.webp" srcSet="/brand/jive-gold-3d-800.webp 800w, /brand/jive-gold-3d-1600.webp 1600w" sizes="(max-width: 1100px) 100vw, 1040px" alt="JIVE Experiences" width={1600} height={583} fetchPriority="high" decoding="async" />
        </h1>
      </div>
      <div className="hero-bottom"><a href="#events" className="text-link">Discover the events <span aria-hidden="true">↓</span></a></div>
    </section>
  );
}

type Filter = { kind: "category" | "tag"; value: string } | null;

export function Home() {
  const [params, setParams] = useSearchParams();
  const [events, setEvents] = useState<EventItem[] | null>(null);
  const [error, setError] = useState("");
  // The address carries the choices (/?when=past&tag=techno), so a filtered view can be shared or linked to.
  const when: EventWhen = params.get("when") === "past" ? "past" : "upcoming";
  const filter: Filter = params.get("category") ? { kind: "category", value: params.get("category")! }
    : params.get("tag") ? { kind: "tag", value: params.get("tag")! } : null;
  const [reload, setReload] = useState(0);
  const showPast = when === "past";
  const choose = useCallback((next: { when?: EventWhen; filter?: Filter }) => {
    const out = new URLSearchParams();
    const w = next.when ?? when;
    const f = next.filter === undefined ? filter : next.filter;
    if (w === "past") out.set("when", "past");
    if (f) out.set(f.kind, f.value);
    setParams(out, { replace: true, preventScrollReset: true });
  }, [when, filter, setParams]);
  const load = useCallback(() => setReload((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    setEvents(null);
    setError("");
    api.listEvents(when)
      .then((items) => { if (active) setEvents(items); })
      .catch((e: Error) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [when, reload]);
  useEffect(() => { document.title = "JIVE Experiences — Upcoming Events"; }, []);
  // On the home page the hero runs full screen and the header floats over it (see .home-hero in the stylesheet).
  useEffect(() => {
    document.body.classList.add("home-hero");
    return () => document.body.classList.remove("home-hero");
  }, []);

  const categories = useMemo(() => [...new Set((events ?? []).map((e) => e.category).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [events]);
  const tags = useMemo(() => [...new Set((events ?? []).flatMap((e) => e.tags))].sort((a, b) => a.localeCompare(b)), [events]);
  const shown = useMemo(() => {
    if (!events || !filter) return events;
    const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
    return events.filter((e) => filter.kind === "category" ? same(e.category, filter.value) : e.tags.some((t) => same(t, filter.value)));
  }, [events, filter]);

  return (
    <>
      <Hero />
      <NextEventPortal />
      <section className="section programme" id="events" aria-labelledby="programme-title">
        <div className="section-head">
          <h2 id="programme-title">{showPast ? "Past experiences" : "What's next"}</h2>
          <div className="event-filters" role="group" aria-label="Filter events">
            <button type="button" aria-pressed={!showPast} onClick={() => choose({ when: "upcoming" })}>Upcoming</button>
            <button type="button" aria-pressed={showPast} onClick={() => choose({ when: "past" })}>Past events</button>
          </div>
          {(categories.length > 0 || tags.length > 0) && (
            <div className="chip-filters" role="group" aria-label="Filter by category or tag">
              <button type="button" aria-pressed={!filter} onClick={() => choose({ filter: null })}>All</button>
              {categories.map((c) => <button type="button" key={`c-${c}`} aria-pressed={filter?.kind === "category" && filter.value.toLowerCase() === c.toLowerCase()} onClick={() => choose({ filter: { kind: "category", value: c } })}>{c}</button>)}
              {tags.map((t) => <button type="button" key={`t-${t}`} className="is-tag" aria-pressed={filter?.kind === "tag" && filter.value.toLowerCase() === t.toLowerCase()} onClick={() => choose({ filter: { kind: "tag", value: t } })}>#{t}</button>)}
            </div>
          )}
        </div>
        {error && <div className="state" role="alert"><p>We couldn't load the programme.</p><p className="hint">Please try again in a moment.</p><button className="btn btn-ghost" onClick={load}>Try again ↗</button></div>}
        {!error && events === null && <Loader label="Loading events" />}
        {events && events.length === 0 && (showPast
          ? <div className="state empty-programme"><span className="eyebrow">The archive</span><h3>Nothing here yet.</h3><p>Events will be kept here once they have happened.</p></div>
          : <div className="state empty-programme"><span className="eyebrow">More to come</span><h3>The next night is taking shape.</h3><p>New dates will be announced here. Check back soon.</p></div>)}
        {events && events.length > 0 && shown && shown.length === 0 && <div className="state empty-programme"><span className="eyebrow">No match</span><h3>Nothing under “{filter?.value}”.</h3><p>Try another category, or see everything.</p><button className="btn btn-ghost" onClick={() => choose({ filter: null })}>Show all ↗</button></div>}
        {shown && shown.length > 0 && <EventShowcase key={`${when}-${filter?.kind}-${filter?.value}-${reload}`} events={shown} />}
      </section>
      <section className="section about-jive" id="about" aria-labelledby="about-title">
        <figure className="about-media"><img src="/brand/jive-banner.jpg" alt="JIVE Experiences" loading="lazy" width={1280} height={800} /></figure>
        <div className="about-copy"><h2 id="about-title">Some nights<br />stay with you.</h2><p>That moment when the music hits and the whole room moves together. That's what brings us here. That's JIVE.</p><a className="text-link" href="#events">Find your next experience <span aria-hidden="true">↗</span></a></div>
      </section>
    </>
  );
}
