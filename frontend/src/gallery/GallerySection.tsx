import { lazy, Suspense } from "react";
import { StaticGallery } from "./StaticGallery";
import { ArtistSpotlight } from "./ArtistSpotlight";
import type { GalleryItem } from "./types";

// The fanned card hand (and its animation library) is only fetched when an event has artists to fan out.
const CardHandGallery = lazy(() => import("./CardHandGallery"));

interface Props { id: string; title: string; items: GalleryItem[] }

export function GallerySection({ id, title, items }: Props) {
  if (items.length === 0) return null;
  return (
    <section className={`film-lineup${items.length === 1 ? " is-single" : ""}`} aria-labelledby={id}>
      <h2 id={id} className="section-title" data-event-reveal>{title}</h2>
      {items.length >= 3
        ? <Suspense fallback={<StaticGallery items={items} />}><CardHandGallery items={items} /></Suspense>
        : <ArtistSpotlight items={items} />}
    </section>
  );
}
