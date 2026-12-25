import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { EventItem } from "../types";
import { formatDate, formatTime } from "../lib/format";
import { sizedUrl } from "../gallery/layout";
import { isLowEnd } from "../lib/device";
import { EventLink } from "./EventLink";
import { PortalReveal } from "./PortalReveal";
import { TicketLink } from "./TicketLink";

const BANNER = { src: "/brand/jive-banner.webp", alt: "JIVE Experiences" };

/** Wide artwork shown here in place of an event's poster, by event slug. */
const WIDE_BANNERS: Record<string, string> = {
  "the-other-side-new-year-eve-2027": "/brand/the-other-side-banner.webp",
};

/** Under the hero: zoom through the R into party footage, then show the next event. */
export function NextEventPortal() {
  // undefined while loading, null when nothing is coming up
  const [event, setEvent] = useState<EventItem | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    api.listEvents("upcoming")
      .then((items) => { if (active) setEvent(items[0] ?? null); })
      .catch(() => { if (active) setEvent(null); });
    return () => { active = false; };
  }, []);

  // The section is on the page from the first paint (with the banner), so nothing below it jumps when the event arrives.
  const image = event ? { src: WIDE_BANNERS[event.slug] ?? sizedUrl(event.image_url, isLowEnd || innerWidth < 700 ? 1000 : 1800, "q_auto:good"), alt: event.title } : BANNER;
  return (
    <PortalReveal word="EXPERIENCE" ground="#050403" letter={4} video="/brand/experience.mp4" image={image} length={2} className={event && WIDE_BANNERS[event.slug] ? "has-wide-banner" : ""}>
      {event ? (
        <div className="portal-copy">
          <p className="eyebrow">Next event</p>
          <h3 className="portal-title">{event.title}</h3>
          <p className="portal-meta">{formatDate(event.start_at, event.timezone)} · {formatTime(event.start_at, event.timezone)} · {event.venue_name}</p>
          <div className="portal-actions">
            <TicketLink className="btn btn-gold" event={event}>Get tickets <span aria-hidden="true">↗</span></TicketLink>
            <EventLink className="btn btn-ghost" event={event}>View event <span aria-hidden="true">↗</span></EventLink>
          </div>
        </div>
      ) : event === null ? (
        <div className="portal-copy">
          <p className="eyebrow">JIVE Experiences</p>
          <div className="portal-actions"><Link className="btn btn-gold" to="/?when=past#events">See past events <span aria-hidden="true">↗</span></Link></div>
        </div>
      ) : null}
    </PortalReveal>
  );
}
