import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { Loader } from "../../components/Loader";
import { SafeImage } from "../../components/SafeImage";
import { sizedUrl } from "../../gallery/layout";
import { formatDate, formatTime } from "../../lib/format";
import type { AdminEvent } from "../../types";

export function Dashboard() {
  const { email, logout } = useAuth();
  const [events, setEvents] = useState<AdminEvent[] | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "draft" | "published">("all");
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(() => {
    setError("");
    api.adminList().then(setEvents).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(() => { document.title = "Admin — JIVE Experiences"; load(); }, [load]);

  const shown = useMemo(
    () => (events ?? []).filter((e) => (filter === "all" || e.status === filter) && e.title.toLowerCase().includes(q.toLowerCase())),
    [events, q, filter],
  );

  const totalClicks = useMemo(() => (events ?? []).reduce((sum, e) => sum + e.ticket_clicks, 0), [events]);

  const toggle = async (ev: AdminEvent) => {
    setBusyId(ev.id);
    try {
      const u = await api.adminUpdate(ev.id, { status: ev.status === "published" ? "draft" : "published" });
      setEvents((p) => p!.map((x) => (x.id === u.id ? u : x)));
    } catch (e) { setError((e as Error).message); } finally { setBusyId(null); }
  };
  const remove = async (ev: AdminEvent) => {
    if (!window.confirm(`Delete "${ev.title}"? This cannot be undone.`)) return;
    setBusyId(ev.id);
    try { await api.adminDelete(ev.id); setEvents((p) => p!.filter((x) => x.id !== ev.id)); }
    catch (e) { setError((e as Error).message); } finally { setBusyId(null); }
  };

  const counts = useMemo(() => {
    const all = events ?? [];
    return { all: all.length, published: all.filter((e) => e.status === "published").length, draft: all.filter((e) => e.status === "draft").length };
  }, [events]);

  return (
    <section className="section admin-page">
      <header className="admin-head">
        <div><p className="eyebrow">{email}</p><h1 className="gold-text">Events</h1></div>
        <div className="head-actions">
          <Link className="btn btn-gold" to="/admin/events/new">+ New event</Link>
          <Link className="btn btn-ghost" to="/admin/hero">Hero photos</Link>
          <Link className="btn btn-ghost" to="/admin/contact">Contact form</Link>
          <button className="btn btn-ghost" onClick={logout}>Sign out</button>
        </div>
      </header>

      <div className="admin-tools">
        <div className="tabs" role="tablist" aria-label="Filter by status">
          {(["all", "published", "draft"] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={filter === k} className={filter === k ? "is-on" : ""} onClick={() => setFilter(k)}>
              {k === "all" ? "All" : k === "published" ? "Published" : "Drafts"} <span>{counts[k]}</span>
            </button>
          ))}
        </div>
        <input type="search" placeholder="Search events…" aria-label="Search events" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      {!events && !error && <Loader />}
      {events && shown.length === 0 && <div className="state"><p>{events.length ? "No events match." : "No events yet — create your first one."}</p></div>}

      {shown.length > 0 && (
        <div className="ev-list" role="list">
          <div className="ev-head" aria-hidden="true">
            <span /><span>Event</span><span>Date &amp; time</span><span>Venue</span><span>Status</span><span className="num">Ticket clicks</span><span />
          </div>
          {shown.map((ev) => (
            <div className="ev-row" role="listitem" key={ev.id}>
              <Link to={`/admin/events/${ev.id}`} className="ev-thumb" aria-label={`Edit ${ev.title}`}>
                <SafeImage src={sizedUrl(ev.image_url, 160, "q_auto:good")} alt="" loading="lazy" />
              </Link>
              <div className="ev-title">
                <Link to={`/admin/events/${ev.id}`}><strong>{ev.title}</strong></Link>
                {(ev.category || ev.tags.length > 0) && <small>{[ev.category, ...ev.tags.map((t) => `#${t}`)].filter(Boolean).join(" · ")}</small>}
              </div>
              <div className="ev-when"><span>{formatDate(ev.start_at, ev.timezone)}</span><small>{formatTime(ev.start_at, ev.timezone)}</small></div>
              <div className="ev-venue">{ev.venue_name}</div>
              <div className="ev-status"><span className={`badge ${ev.status}`}>{ev.status}</span></div>
              <div className="ev-clicks num"><b>{ev.ticket_clicks.toLocaleString("en-IN")}</b><small>clicks</small></div>
              <div className="ev-actions">
                <Link className="link" to={`/admin/events/${ev.id}`}>Edit</Link>
                <button className="link" disabled={busyId === ev.id} onClick={() => toggle(ev)}>{ev.status === "published" ? "Unpublish" : "Publish"}</button>
                {ev.status === "published" && <Link className="link" to={`/events/${ev.slug}`} target="_blank">View</Link>}
                <button className="link danger" disabled={busyId === ev.id} onClick={() => remove(ev)}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {events && events.length > 0 && <p className="hint ev-total">{totalClicks.toLocaleString("en-IN")} ticket clicks in total · each visitor counts once per event per visit.</p>}
    </section>
  );
}
