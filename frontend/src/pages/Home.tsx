import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { api, type EventWhen } from "../api/client";
import type { EventItem } from "../types";
import { useNearViewport } from "../lib/useNearViewport";
import { HeroSphere } from "../components/HeroSphere";
import { NextEventPortal } from "../components/NextEventPortal";
import { Loader } from "../components/Loader";

const EventWheel = lazy(() => import("../components/EventWheel").then((m) => ({ default: m.EventWheel })));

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

// The last list seen for each view, so coming back from an event page lays the programme out at once.
const seen: Partial<Record<EventWhen, EventItem[]>> = {};

export function Home() {
  const [params, setParams] = useSearchParams();
  const [events, setEvents] = useState<EventItem[] | null>(() => seen[params.get("when") === "past" ? "past" : "upcoming"] ?? null);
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
    setEvents(seen[when] ?? null);
    setError("");
    api.listEvents(when)
      .then((items) => {
        if (!active) return;
        // An unchanged list keeps the same array, so the wheel isn't rebuilt under the visitor.
        const same = JSON.stringify(items) === JSON.stringify(seen[when]);
        seen[when] = items;
        if (!same) setEvents(items);
      })
      .catch((e: Error) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [when, reload]);
  // On the home page the hero runs full screen and the header floats over it (see .home-hero in the stylesheet).
  useLayoutEffect(() => {
    document.body.classList.add("home-hero");
    return () => document.body.classList.remove("home-hero");
  }, []);

  // Arriving on /#events (the "All experiences" link) starts at the programme, not the hero. A saved
  // position from the programme is restored by the wheel instead.
  const { hash, state } = useLocation();
  const [programme, nearby] = useNearViewport();
  useLayoutEffect(() => {
    if (hash !== "#events" || (state as { restoreProgramme?: unknown } | null)?.restoreProgramme) return;
    const section = document.getElementById("events")!;
    window.scrollTo({ top: section.getBoundingClientRect().top + window.scrollY, behavior: "instant" });
  }, []);
  useEffect(() => { document.title = "JIVE Experiences — Live Music Events & Parties in Bengaluru"; }, []);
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
      <section ref={programme} className="section programme" id="events" aria-labelledby="programme-title">
        <div className="section-head">
          <div className="programme-heading">
            <h2 id="programme-title">{showPast ? "Past experiences" : "What's next"}</h2>
          </div>
          <div className="event-filters" role="group" aria-label="Filter events">
            <button type="button" aria-pressed={!showPast} onClick={() => choose({ when: "upcoming" })}>Upcoming</button>
            <button type="button" aria-pressed={showPast} onClick={() => choose({ when: "past" })}>Past events</button>
          </div>
          {(categories.length > 0 || tags.length > 0) && (
            <>
            <div className="mobile-event-filter">
              <label className="sr-only" htmlFor="mobile-programme-filter">Filter events by category or tag</label>
              <select id="mobile-programme-filter" value={filter ? JSON.stringify([filter.kind, filter.value.toLowerCase()]) : ""} onChange={(e) => {
                if (!e.target.value) { choose({ filter: null }); return; }
                const [kind, value] = JSON.parse(e.target.value) as ["category" | "tag", string];
                choose({ filter: { kind, value } });
              }}>
                <option value="">Filter</option>
                {filter && !(filter.kind === "category" ? categories : tags).some((value) => value.toLowerCase() === filter.value.toLowerCase()) && <option value={JSON.stringify([filter.kind, filter.value.toLowerCase()])}>{filter.value}</option>}
                {categories.length > 0 && <optgroup label="Categories">{categories.map((c) => <option key={c} value={JSON.stringify(["category", c.toLowerCase()])}>{c}</option>)}</optgroup>}
                {tags.length > 0 && <optgroup label="Tags">{tags.map((t) => <option key={t} value={JSON.stringify(["tag", t.toLowerCase()])}>#{t}</option>)}</optgroup>}
              </select>
              {filter && <button type="button" aria-label="Clear event filter" onClick={() => choose({ filter: null })}>Clear ×</button>}
            </div>
            <div className="chip-filters" role="group" aria-label="Filter by category or tag">
              <button type="button" aria-pressed={!filter} onClick={() => choose({ filter: null })}>All</button>
              {categories.map((c) => <button type="button" key={`c-${c}`} aria-pressed={filter?.kind === "category" && filter.value.toLowerCase() === c.toLowerCase()} onClick={() => choose({ filter: { kind: "category", value: c } })}>{c}</button>)}
              {tags.map((t) => <button type="button" key={`t-${t}`} className="is-tag" aria-pressed={filter?.kind === "tag" && filter.value.toLowerCase() === t.toLowerCase()} onClick={() => choose({ filter: { kind: "tag", value: t } })}>#{t}</button>)}
            </div>
            </>
          )}
        </div>
        {error && <div className="state" role="alert"><p>We couldn't load the programme.</p><p className="hint">Please try again in a moment.</p><button className="btn btn-ghost" onClick={load}>Try again ↗</button></div>}
        {!error && events === null && <Loader label="Loading events" />}
        {events && events.length === 0 && (showPast
          ? <div className="state empty-programme"><span className="eyebrow">The archive</span><h3>Nothing here yet.</h3><p>Events will be kept here once they have happened.</p></div>
          : <div className="state empty-programme"><span className="eyebrow">More to come</span><h3>The next night is taking shape.</h3><p>New dates will be announced here. Check back soon.</p></div>)}
        {events && events.length > 0 && shown && shown.length === 0 && <div className="state empty-programme"><span className="eyebrow">No match</span><h3>Nothing under “{filter?.value}”.</h3><p>Try another category, or see everything.</p><button className="btn btn-ghost" onClick={() => choose({ filter: null })}>Show all ↗</button></div>}
        {shown && shown.length > 0 && (nearby || hash === "#events" || state?.restoreProgramme) && <Suspense fallback={<Loader label="Loading events" />}><EventWheel key={`${when}-${filter?.kind}-${filter?.value}-${reload}`} events={shown} /></Suspense>}
      </section>
      <section className="section about-jive" id="about" aria-labelledby="about-title">
        <figure className="about-media"><img src="/brand/jive-gold-3d-1600.webp" alt="JIVE Experiences" loading="lazy" width={1600} height={583} decoding="async" /></figure>
        <div className="about-copy">
          <p className="about-kicker">About Jive · Music. People. Culture.</p>
          <h2 id="about-title">Beyond the<br />Expected</h2>
          <p>JIVE is a contemporary lifestyle and entertainment house, where artistry, culture and refined creativity converge.</p>
          <p>Our ambition is to create a lasting presence in the world of entertainment, bringing people and culture together across boundaries.</p>
          <p>Rooted in creativity and guided by a global outlook, JIVE is dedicated to shaping the future of entertainment with elegance and purpose.</p>
          <p className="about-closing">Experience the extraordinary.</p>
          <a className="text-link" href="#events">Find your next experience <span aria-hidden="true">↗</span></a>
        </div>
      </section>
    </>
  );
}
