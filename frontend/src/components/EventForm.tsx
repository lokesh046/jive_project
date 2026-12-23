import { useMemo, useState, type FormEvent } from "react";
import type { AdminEvent, EventInput, DisplayObject } from "../types";
import { timezoneList, utcToZonedLocal, zonedToUtcIso } from "../lib/format";
import { ImageUploader } from "./ImageUploader";
import { VenueImagesEditor } from "./VenueImagesEditor";
import { ArtistsEditor, fromDrafts, toDrafts, type ArtistDraft } from "./ArtistsEditor";

const CATEGORY_IDEAS = ["Live music", "Club night", "Festival", "Concert", "Comedy", "Workshop", "Private event"];

interface Props {
  initial?: AdminEvent;
  submitting: boolean;
  error: string;
  onSubmit: (data: EventInput) => void;
}

export function EventForm({ initial, submitting, error, onSubmit }: Props) {
  const tz0 = initial?.timezone ?? "Asia/Kolkata";
  const [f, setF] = useState({
    title: initial?.title ?? "",
    description: initial?.description ?? "",
    local: initial ? utcToZonedLocal(initial.start_at, tz0) : "",
    timezone: tz0,
    image_url: initial?.image_url ?? "",
    display_object: initial?.display_object ?? "cd",
    venue_name: initial?.venue_name ?? "",
    address: initial?.address ?? "",
    map_link: initial?.map_link ?? "",
    ticket_url: initial?.ticket_url ?? "",
    whatsapp_number: initial?.whatsapp_number ?? "",
    call_number: initial?.call_number ?? "",
    category: initial?.category ?? "",
    status: initial?.status ?? "draft",
  });
  const [tagsText, setTagsText] = useState((initial?.tags ?? []).join(", "));
  const [artists, setArtists] = useState<ArtistDraft[]>(() => toDrafts(initial?.artists ?? []));
  const [venueAbout, setVenueAbout] = useState(initial?.venue_about ?? "");
  const [venueImages, setVenueImages] = useState<string[]>(initial?.venue_images ?? []);
  const [venueCaptions, setVenueCaptions] = useState<string[]>(initial?.venue_captions ?? []);
  const [rulesText, setRulesText] = useState((initial?.rules ?? []).join("\n"));
  const [localErr, setLocalErr] = useState("");
  const zones = useMemo(timezoneList, []);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setLocalErr("");
    if (!f.image_url) return setLocalErr("Please add an event image.");
    if (!f.local) return setLocalErr("Please choose a date and time.");
    const bad = artists.findIndex((a) => !a.name.trim() || !a.photo_url.trim());
    if (bad >= 0) return setLocalErr(`Artist ${bad + 1} needs a name and a photo (or remove that artist).`);
    onSubmit({
      title: f.title.trim(), description: f.description.trim(),
      start_at: zonedToUtcIso(f.local, f.timezone), timezone: f.timezone,
      image_url: f.image_url.trim(), venue_name: f.venue_name.trim(), address: f.address.trim(),
      map_link: f.map_link.trim(), ticket_url: f.ticket_url.trim(), status: f.status,
      whatsapp_number: f.whatsapp_number.trim(), call_number: f.call_number.trim(),
      category: f.category.trim(),
      display_object: f.display_object,
      tags: tagsText.split(",").map((t) => t.trim().replace(/^#+/, "").trim()).filter(Boolean),
      artists: fromDrafts(artists),
      venue_about: venueAbout.trim(),
      venue_images: venueImages,
      venue_captions: venueImages.map((_, i) => (venueCaptions[i] ?? "").trim()),
      rules: rulesText.split("\n").map((r) => r.trim()).filter(Boolean),
    });
  };

  const shown = localErr || error;
  return (
    <form className="form ef" onSubmit={submit} noValidate>
      <div className="ef-cols">
        <div className="ef-main">
          <label>Title
            <input required maxLength={200} value={f.title} onChange={(e) => set("title", e.target.value)} />
          </label>

          <div className="row">
            <label>Date &amp; time
              <input type="datetime-local" required value={f.local} onChange={(e) => set("local", e.target.value)} />
            </label>
            <label>Timezone
              <select value={f.timezone} onChange={(e) => set("timezone", e.target.value)}>
                {zones.includes(f.timezone) ? null : <option>{f.timezone}</option>}
                {zones.map((z) => <option key={z}>{z}</option>)}
              </select>
            </label>
          </div>

          <label>Ticket booking link
            <input type="url" required placeholder="https://…" value={f.ticket_url} onChange={(e) => set("ticket_url", e.target.value)} />
          </label>

          <div className="row">
            <label>WhatsApp number <small>(optional — shows a WhatsApp button)</small>
              <input type="tel" maxLength={25} placeholder="+91 98765 43110" value={f.whatsapp_number} onChange={(e) => set("whatsapp_number", e.target.value)} />
            </label>
            <label>Call number <small>(optional — shows a Call button)</small>
              <input type="tel" maxLength={25} placeholder="+91 98765 43110" value={f.call_number} onChange={(e) => set("call_number", e.target.value)} />
            </label>
          </div>

          <div className="row">
            <label>Category <small>(one main type — visitors can filter by it)</small>
              <input list="event-categories" maxLength={50} placeholder="Live music" value={f.category} onChange={(e) => set("category", e.target.value)} />
              <datalist id="event-categories">{CATEGORY_IDEAS.map((c) => <option key={c} value={c} />)}</datalist>
            </label>
            <label>Tags <small>(separate with commas, up to 10)</small>
              <input placeholder="techno, after party, 18+" value={tagsText} onChange={(e) => setTagsText(e.target.value)} />
            </label>
          </div>

          <label>Details
            <textarea required rows={8} maxLength={5000} value={f.description} onChange={(e) => set("description", e.target.value)} />
          </label>
        </div>

        <aside className="ef-side">
          <label>Showcase object
            <select value={f.display_object} onChange={(e) => set("display_object", e.target.value as DisplayObject)}>
              <option value="cd">CD — full artwork</option>
              <option value="vinyl">Vinyl record — artwork label</option>
              <option value="cassette">Cassette tape</option>
              <option value="ticket">Event ticket</option>
              <option value="card">Poster card — whole poster</option>
            </select>
            <small className="hint">Choose how this event appears in “What's next”. Your event image becomes its artwork.</small>
          </label>
          <div className="field"><span className="label">Event image</span>
            <ImageUploader value={f.image_url} onChange={(v) => set("image_url", v)} />
          </div>
        </aside>
      </div>

      <section className="ef-band">
        <div className="ef-band-label"><h2>Lineup</h2><p>Who is performing. Each artist needs a name and a photo.</p></div>
        <div className="ef-band-body"><ArtistsEditor value={artists} onChange={setArtists} /></div>
      </section>

      <section className="ef-band">
        <div className="ef-band-label"><h2>Venue</h2><p>Where it happens: the name, the address, a map link, a few words about the place and photos of it.</p></div>
        <div className="ef-band-body">
          <div className="row">
            <label>Venue name <small>(required)</small>
              <input required maxLength={200} value={f.venue_name} onChange={(e) => set("venue_name", e.target.value)} />
            </label>
            <label>Address / city
              <input maxLength={500} value={f.address} onChange={(e) => set("address", e.target.value)} />
            </label>
          </div>
          <label>Map link <small>(optional — paste the Share link from Google Maps)</small>
            <input type="url" placeholder="https://maps.google.com/…" value={f.map_link} onChange={(e) => set("map_link", e.target.value)} />
            {/^https?:\/\/\S+$/.test(f.map_link.trim()) && <a className="link map-test" href={f.map_link.trim()} target="_blank" rel="noopener noreferrer">Open the map to check it ↗</a>}
          </label>
          <label>About the venue <small>(leave a blank line between paragraphs · {venueAbout.length}/3000)</small>
            <textarea rows={6} maxLength={3000} value={venueAbout} onChange={(e) => setVenueAbout(e.target.value)} placeholder={"Describe the venue: layout, capacity, parking, facilities, how to get there…"} />
          </label>
          <VenueImagesEditor value={venueImages} onChange={setVenueImages} captions={venueCaptions} onCaptions={setVenueCaptions} />
        </div>
      </section>

      <section className="ef-band">
        <div className="ef-band-label"><h2>Event rules</h2><p>One rule per line. Shown to visitors as a numbered list.</p></div>
        <div className="ef-band-body">
          <label>Rules
            <textarea rows={6} value={rulesText} placeholder={"18+ only, valid ID required\nNo outside food or drinks\nDoors close at 11 PM"} onChange={(e) => setRulesText(e.target.value)} />
          </label>
        </div>
      </section>

      <div className="ef-bar">
        <div className="ef-bar-msg" aria-live="polite">{shown && <p className="form-error" role="alert">{shown}</p>}</div>
        <label className="ef-status">Status
          <select value={f.status} onChange={(e) => set("status", e.target.value as EventInput["status"])}>
            <option value="draft">Draft — hidden</option>
            <option value="published">Published — visible</option>
          </select>
        </label>
        <button className="btn btn-gold" disabled={submitting}>{submitting ? "Saving…" : initial ? "Save changes" : "Create event"}</button>
      </div>
    </form>
  );
}
