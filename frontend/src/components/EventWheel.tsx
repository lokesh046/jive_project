import { useMemo } from "react";
import { useLocation } from "react-router-dom";
import type { ProgrammeReturn } from "./AllExperiencesLink";
import type { EventItem } from "../types";
import CircularSplitRoll, { type CircularSplitRollItem } from "./ui/circular-split-roll";
import { EventLink } from "./EventLink";
import { EventArtwork } from "./EventArtwork";
import { TicketLink } from "./TicketLink";
import { formatDate, formatTime, isPast } from "../lib/format";
import "./event-objects.css";

/** The home page programme: event details and artwork turning together as the page scrolls. */
export function EventWheel({ events }: { events: EventItem[] }) {
  const { state } = useLocation();
  const restore = (state as { restoreProgramme?: ProgrammeReturn } | null)?.restoreProgramme;
  const items = useMemo<CircularSplitRollItem[]>(() => events.map((event, index) => ({
    id: event.slug,
    meta: `Event ${String(index + 1).padStart(2, "0")}`,
    title: event.title,
    image: <EventArtwork event={event} />,
    renderLink: (props) => <EventLink {...props} event={event} />,
    details: (
      <>
        <dl className="cd-facts">
          <div><dt>Date</dt><dd>{formatDate(event.start_at, event.timezone)}</dd></div>
          <div><dt>Time</dt><dd>{formatTime(event.start_at, event.timezone)}</dd></div>
          <div><dt>Venue</dt><dd>{event.venue_name}</dd></div>
        </dl>
        <p className="cd-description">{event.description}</p>
        <div className="cd-actions">
          <EventLink className="text-link" event={event}>Explore event ↗</EventLink>
          {isPast(event.start_at)
            ? <span className="eyebrow">Event ended</span>
            : <TicketLink className="btn btn-gold" event={event}>Get tickets ↗</TicketLink>}
        </div>
      </>
    ),
  })), [events]);

  return <CircularSplitRoll items={items} restore={restore} />;
}
