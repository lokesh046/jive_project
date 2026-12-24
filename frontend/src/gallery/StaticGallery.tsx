import { sizedUrl } from "./layout";
import { SafeImage } from "../components/SafeImage";
import type { GalleryItem } from "./types";

/** Plain, accessible grid. Used while the 3D gallery loads, when WebGL is unavailable, and for 1–2 items. A single item is centred. */
export function StaticGallery({ items }: { items: GalleryItem[] }) {
  return (
    <ul className={`artist-grid${items.length === 1 ? " is-single" : ""}`}>
      {items.map((a) => (
        <li key={a.id} className="artist-card">
          <div className="artist-photo"><SafeImage src={sizedUrl(a.image, innerWidth < 768 ? 640 : 960, "q_auto:good")} decoding="async" alt={a.label} loading="lazy" /></div>
          <div className="artist-info">
            {a.kicker && <span className="eyebrow">{a.kicker}</span>}
            <h3>{a.label}</h3>
            {a.description && <p>{a.description}</p>}
            {a.href && <a className="text-link" href={a.href} target="_blank" rel="noopener noreferrer">Follow ↗</a>}
          </div>
        </li>
      ))}
    </ul>
  );
}
