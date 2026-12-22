import { Link } from "react-router-dom";
import type { EventItem } from "../types";
import { dayParts, formatDate, formatTime, isPast } from "../lib/format";
import { SafeImage } from "./SafeImage";
import { TicketLink } from "./TicketLink";

export function EventCard({ event }: { event: EventItem }) {
  const { day, month } = dayParts(event.start_at, event.timezone);
  const past = isPast(event.start_at);
  return (
    <div className="card-wrap">
      <article className={`card ${past ? "is-past" : ""}`}>
        <Link to={`/events/${event.slug}`} className="card-media" aria-label={`${event.title} — details`}>
          <SafeImage src={event.image_url} alt={event.title} loading="lazy" />
          <div className="date-plate" aria-hidden="true"><strong>{day}</strong><span>{month}</span></div>
          {past && <span className="ended-tag">Ended</span>}
        </Link>
        <div className="card-body">
          <h3><Link to={`/events/${event.slug}`}>{event.title}</Link></h3>
          <p className="meta"><span aria-hidden="true">◷</span> {formatDate(event.start_at, event.timezone)} · {formatTime(event.start_at, event.timezone)}</p>
          <p className="meta"><span aria-hidden="true">⌖</span> {event.venue_name}{event.address ? `, ${event.address}` : ""}</p>
          <div className="card-actions">
            <Link className="btn btn-ghost" to={`/events/${event.slug}`}>View event ↗</Link>
            {!past && <TicketLink className="btn btn-gold" event={event}>Get tickets ↗</TicketLink>}
          </div>
        </div>
      </article>
    </div>
  );
}
