import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import { DEFAULT_HERO_IMAGES } from "../../components/HeroSphere";
import { Loader } from "../../components/Loader";
import { SafeImage } from "../../components/SafeImage";
import { VenueImagesEditor } from "../../components/VenueImagesEditor";

const MAX = 12;

export function HeroImages() {
  const [saved, setSaved] = useState<string[] | null>(null);
  const [images, setImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    document.title = "Hero photos — Admin";
    api.adminHeroImages().then((r) => { setSaved(r.images); setImages(r.images); }).catch((e: Error) => setError(e.message));
  }, []);

  const save = async (next: string[], message: string) => {
    setBusy(true); setError(""); setNote("");
    try { const r = await api.adminSetHeroImages(next); setSaved(r.images); setImages(r.images); setNote(message); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };
  const dirty = saved !== null && JSON.stringify(saved) !== JSON.stringify(images);

  return (
    <section className="section admin-page">
      <Link to="/admin" className="back">← Dashboard</Link>
      <header className="admin-head">
        <div><h1 className="gold-text">Hero photos</h1></div>
      </header>
      {!saved && !error && <Loader />}
      {saved && (
        <div className="form ef">
          <section className="ef-band first">
            <div className="ef-band-label">
              <h2>On the home page</h2>
              <p>These photos turn around the JIVE logo like a slowly spinning globe. Visitors can drag it or tap a photo to see it larger.</p>
            </div>
            <div className="ef-band-body">
              {saved.length === 0 && (
                <div className="field">
                  <span className="label">Showing the built-in DJ photos</span>
                  <ul className="venue-grid">
                    {DEFAULT_HERO_IMAGES.map((u) => <li key={u} className="venue-thumb"><SafeImage src={u} alt="" loading="lazy" /></li>)}
                  </ul>
                  <p className="hint">Add your own photos and they replace these.</p>
                </div>
              )}
              {saved.length > 0 && <p className="hint">Showing your {saved.length} photo{saved.length === 1 ? "" : "s"}. Changes appear on the home page within about a minute.</p>}
            </div>
          </section>

          <section className="ef-band">
            <div className="ef-band-label">
              <h2>Your photos</h2>
              <p>Up to {MAX}. The more you add, the less they repeat. Landscape photos (4:3) fill the tiles best.</p>
            </div>
            <div className="ef-band-body">
              <VenueImagesEditor
                value={images} onChange={(v) => { setImages(v); setNote(""); }} max={MAX} label="Hero photos" noun="hero photo"
                emptyHint="No photos of your own yet, so the built-in DJ photos are showing."
                help="Upload JPEG, PNG or WebP up to 5 MB each."
              />
            </div>
          </section>

          <div className="ef-bar">
            <div className="ef-bar-msg" aria-live="polite">
              {error && <p className="form-error" role="alert">{error}</p>}
              {!error && note && <p className="hint" role="status">{note}</p>}
              {!error && !note && dirty && <p className="hint">You have unsaved changes.</p>}
            </div>
            {saved.length > 0 && (
              <button type="button" className="btn btn-ghost" disabled={busy}
                onClick={() => { if (window.confirm("Remove your photos and go back to the built-in DJ photos?")) save([], "Back to the built-in DJ photos."); }}>
                Use built-in photos
              </button>
            )}
            <button type="button" className="btn btn-gold" disabled={busy || !dirty} onClick={() => save(images, "Saved. The home page now uses these photos.")}>{busy ? "Saving…" : "Save photos"}</button>
          </div>
        </div>
      )}
      {!saved && error && <p className="form-error" role="alert">{error}</p>}
    </section>
  );
}
