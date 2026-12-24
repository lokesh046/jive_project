import { lazy, Suspense } from "react";
import { useNearViewport } from "../lib/useNearViewport";
import { StaticGallery } from "./StaticGallery";
import { ArtistSpotlight } from "./ArtistSpotlight";
import type { GalleryItem } from "./types";

// The fanned card hand (and its animation library) is only fetched when an event has artists to fan out.
const CardHandGallery = lazy(() => import("./CardHandGallery"));

interface Props { id: string; title: string; items: GalleryItem[] }

export function GallerySection({ id, title, items }: Props) {
  return items.length ? <ArtistGallery id={id} title={title} items={items} /> : null;
}

function ArtistGallery({ id, title, items }: Props) {
  const [section, nearby] = useNearViewport();
  return (
    <section ref={section} className={`film-lineup${items.length === 1 ? " is-single" : ""}`} aria-labelledby={id}>
      <h2 id={id} className="section-title" data-event-reveal>{title}</h2>
      {items.length >= 3
        ? !nearby ? <StaticGallery items={items} /> : <Suspense fallback={<StaticGallery items={items} />}><CardHandGallery items={items} /></Suspense>
        : <ArtistSpotlight items={items} />}
    </section>
  );
}
