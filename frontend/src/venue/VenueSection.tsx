import type { EventItem } from "../types";
import { VenueReel, type VenueReelLabels } from "./VenueReel";
import { SafeImage } from "../components/SafeImage";
import { sizedUrl } from "../gallery/layout";
import { formatDate } from "../lib/format";

/** Small print for the reel, taken from the event itself so nothing is invented. */
function reelLabels(event: EventItem, count: number): VenueReelLabels {
  const date = formatDate(event.start_at, event.timezone);
  const photos = `${count} photo${count === 1 ? "" : "s"}`;
  return {
    top: [date, event.venue_name],
    bottom: ["The venue", photos],
    cube: [event.venue_name, photos],
    cubeNote: [date],
    cubeSide: ["The venue"],
    ring: [event.venue_name, date],
    ringNote: [photos],
    ringSide: ["The venue"],
    print: [event.venue_name, date],
    printNote: [photos],
  };
}

/** Left: the venue's own text (edited in the admin). Right: the venue photos as a tumbling deck. */
export function VenueSection({ event }: { event: EventItem }) {
  const photos = event.venue_images;
  const caps = photos.map((_, i) => (event.venue_captions?.[i] ?? "").trim());
  const captioned = caps.map((c, i) => ({ c, n: i + 1 })).filter((x) => x.c);
  const paragraphs = event.venue_about.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (photos.length === 0 && paragraphs.length === 0) return null;

  const where = [event.venue_name, event.address].filter(Boolean).join(", ");
  return (
    <section className={`film-venue${photos.length >= 2 ? " has-deck" : ""}`} aria-labelledby="film-venue-title">
      <h2 id="film-venue-title" className="section-title" data-event-reveal>The venue</h2>
      <div className={`venue-layout${photos.length === 0 ? " is-solo" : ""}`}>
        <div className="venue-copy">
          <h3 data-event-reveal>{event.venue_name}</h3>
          {event.address && <p className="venue-address" data-event-reveal>{event.address}</p>}
          {paragraphs.length > 0 && (
            <div className="venue-about" data-event-reveal>
              {paragraphs.map((p, i) => <p key={i}>{p}</p>)}
            </div>
          )}
          {event.map_link && (
            <a className="text-link" data-event-reveal href={event.map_link} target="_blank" rel="noopener noreferrer" aria-label={`Get directions to ${where}`}>
              Get directions ↗
            </a>
          )}
        </div>
        {photos.length >= 2 && (
          <div className="venue-deck">
            <VenueReel
              images={photos.map((src) => sizedUrl(src, 720, "q_auto:good"))}
              text={event.venue_name}
              title={event.title}
              headline={event.title}
              labels={reelLabels(event, photos.length)}
              place={event.venue_name.replace(/[^A-Za-z0-9]/g, "").slice(0, 3).toUpperCase()}
              ariaLabel={`${event.venue_name}: photo reel`}
            />
            {captioned.length > 0 && (
              <ol className="venue-captions" aria-label="Photo captions">
                {captioned.map((x) => <li key={x.n}><span>{String(x.n).padStart(2, "0")}</span>{x.c}</li>)}
              </ol>
            )}
          </div>
        )}
        {photos.length === 1 && (
          <div className="venue-single">
            <SafeImage src={photos[0]} alt={caps[0] || `${event.venue_name} — photo`} loading="lazy" />
            {caps[0] && <p className="venue-caption-single">{caps[0]}</p>}
          </div>
        )}
      </div>
    </section>
  );
}
