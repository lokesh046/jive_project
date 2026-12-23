import type { EventItem } from "../types";
import { SafeImage } from "./SafeImage";
import { sizedUrl } from "../gallery/layout";
import "./event-objects.css";

/** Use the same silhouette and image on both sides of the page transition. */
export function EventArtwork({ event, detail = false }: { event: EventItem; detail?: boolean }) {
  return (
    <span data-event-artwork={event.slug} className={`obj obj-${event.display_object ?? "cd"}${detail ? " film-object" : ""}`}>
      <span className="obj-art">
        <SafeImage src={sizedUrl(event.image_url, 1200, "q_auto:best")} alt={detail ? "" : event.title} fetchPriority={detail ? "high" : "auto"} />
      </span>
    </span>
  );
}
