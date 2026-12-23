import { useState, type CSSProperties } from "react";
import type { EventItem } from "../types";
import { SafeImage } from "./SafeImage";
import { sizedUrl } from "../gallery/layout";
import "./event-objects.css";

const posterShapes = new Map<string, number>();

/** Use the same silhouette and image on both sides of the page transition. */
export function EventArtwork({ event, detail = false }: { event: EventItem; detail?: boolean }) {
  // The poster card takes the poster's own shape, so none of it is cut off.
  const [shape, setShape] = useState<number>(() => posterShapes.get(event.image_url) ?? 2 / 3);
  return (
    <span style={shape ? ({ "--poster": shape } as CSSProperties) : undefined} data-event-artwork={event.slug} className={`obj obj-${event.display_object ?? "cd"}${detail ? " film-object" : ""}`}>
      <span className="obj-art">
        <SafeImage key={event.image_url} src={sizedUrl(event.image_url, 800, "q_auto:good")} alt={detail ? "" : event.title} loading={detail ? "eager" : "lazy"} decoding="async" fetchPriority={detail ? "high" : "auto"} onLoad={(e) => {
          const ratio = e.currentTarget.naturalWidth / e.currentTarget.naturalHeight;
          posterShapes.set(event.image_url, ratio);
          setShape(ratio);
        }} />
      </span>
    </span>
  );
}
