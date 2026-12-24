import { sizedUrl } from "./layout";
import { SafeImage } from "../components/SafeImage";
import type { GalleryItem } from "./types";

/**
 * Layout for one or two artists: each gets a large portrait with the name, role, bio and link beside or
 * under it, all visible at once. (Three or more artists use the fanned card hand instead.)
 */
export function ArtistSpotlight({ items }: { items: GalleryItem[] }) {
  return (
    <div className={`spot spot-${items.length}`}>
      {items.map((a, i) => (
        <article key={a.id} className="spot-card" data-event-reveal>
          <div className="spot-photo">
            <SafeImage src={sizedUrl(a.image, innerWidth < 768 ? 640 : 960, "q_auto:good")} decoding="async" alt={a.label} loading="lazy" />
            <span className="spot-photo-shade" aria-hidden="true" />
            <span className="spot-live" aria-hidden="true">LIVE / JIVE</span>
            <span className="spot-photo-index" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
          </div>
          <div className="spot-info">
            {a.kicker && <span className="eyebrow">{a.kicker}</span>}
            <h3 className="spot-name">{a.label}</h3>
            {a.description && <p className="spot-bio">{a.description}</p>}
            {a.href && <a className="text-link" href={a.href} target="_blank" rel="noopener noreferrer">Listen / follow ↗</a>}
          </div>
        </article>
      ))}
    </div>
  );
}
