import { useRef, useState } from "react";
import { api } from "../api/client";
import { SafeImage } from "./SafeImage";

export const MAX_VENUE_IMAGES = 12;
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

type EditorProps = {
  value: string[];
  onChange: (v: string[]) => void;
  /** Wording and limit; the defaults are the venue-gallery ones. */
  max?: number;
  label?: string;
  noun?: string;
  emptyHint?: string;
  help?: string;
  /** Optional one-line caption per photo (same order). Shown only when `onCaptions` is given. */
  captions?: string[];
  onCaptions?: (c: string[]) => void;
};

export function VenueImagesEditor({
  value, onChange, max = MAX_VENUE_IMAGES, label = "Venue images", noun = "venue image",
  emptyHint = "No venue photos yet. The venue gallery stays hidden until you add some.",
  help = "Upload images for the 3D gallery. Links pasted from other websites may not display in it (the site must allow it).",
  captions, onCaptions,
}: EditorProps) {
  const capOf = (i: number) => captions?.[i] ?? "";
  /** Every change to the photo list goes through here so captions never slip out of step. */
  const commit = (urls: string[], caps: string[]) => { onChange(urls); onCaptions?.(caps); };
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [url, setUrl] = useState("");
  const [drag, setDrag] = useState(false);
  const choose = () => input.current?.click();

  const addFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErr("");
    const room = max - value.length;
    const picked = Array.from(files).slice(0, room);
    if (files.length > room) setErr(`Only ${max} ${noun}s are allowed; the extra files were skipped.`);
    let acc = [...value];
    let accCaps = value.map((_, i) => capOf(i));
    for (let i = 0; i < picked.length; i++) {
      const f = picked[i];
      if (!TYPES.includes(f.type)) { setErr(`${f.name}: use a JPEG, PNG or WebP image.`); continue; }
      if (f.size > MAX_BYTES) { setErr(`${f.name}: image must be 5 MB or smaller.`); continue; }
      setBusy(`Uploading ${i + 1} of ${picked.length}…`);
      try { acc = [...acc, (await api.upload(f)).url]; accCaps = [...accCaps, ""]; commit(acc, accCaps); }
      catch (e) { setErr(`${f.name}: ${(e as Error).message}`); }
    }
    setBusy("");
    if (input.current) input.current.value = "";
  };

  const addUrl = () => {
    const u = url.trim();
    if (!/^https?:\/\/\S+$/.test(u)) return setErr("Enter a valid http(s) image URL.");
    if (value.length >= max) return setErr(`Only ${max} ${noun}s are allowed.`);
    setErr(""); commit([...value, u], [...value.map((_, i) => capOf(i)), ""]); setUrl("");
  };
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j], next[i]];
    const caps = value.map((_, k) => capOf(k));
    [caps[i], caps[j]] = [caps[j], caps[i]];
    commit(next, caps);
  };
  const setCaption = (i: number, text: string) => onCaptions?.(value.map((_, k) => (k === i ? text : capOf(k))));

  const full = value.length >= max;
  return (
    <div
      className={`field venue-editor${drag ? " is-drag" : ""}`}
      onDragOver={(e) => { if (full) return; e.preventDefault(); setDrag(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false); }}
      onDrop={(e) => { e.preventDefault(); setDrag(false); if (!full) addFiles(e.dataTransfer.files); }}
    >
      <span className="label">{label} <small>({value.length}/{max})</small></span>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => addFiles(e.target.files)} />
      {value.length === 0 ? (
        <button type="button" className="venue-drop" disabled={!!busy} onClick={choose}>
          <b>{busy || "Click to choose photos, or drop them here"}</b>
          <span>You can pick several at once · {emptyHint}</span>
        </button>
      ) : (
        <ul className="venue-grid">
          {value.map((u, i) => (
            <li key={`${u}-${i}`} className="venue-item">
             <div className="venue-thumb">
              <SafeImage src={u} alt={capOf(i) || `${label} ${i + 1}`} loading="lazy" />
              <div className="venue-thumb-actions">
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${noun} ${i + 1} earlier`}>←</button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === value.length - 1} aria-label={`Move ${noun} ${i + 1} later`}>→</button>
                <button type="button" className="danger" onClick={() => commit(value.filter((_, j) => j !== i), value.map((_, k) => capOf(k)).filter((_, j) => j !== i))} aria-label={`Remove ${noun} ${i + 1}`}>✕</button>
              </div>
             </div>
             {onCaptions && (
               <input className="venue-caption" maxLength={120} placeholder="Caption, e.g. Main hall" value={capOf(i)} onChange={(e) => setCaption(i, e.target.value)} aria-label={`Caption for ${noun} ${i + 1}`} />
             )}
            </li>
          ))}
          {!full && (
            <li className="venue-item">
              <div className="venue-thumb is-add">
                <button type="button" disabled={!!busy} onClick={choose} aria-label={`Add ${noun}s`}><b>+</b><span>{busy || "Add photos"}</span></button>
              </div>
            </li>
          )}
        </ul>
      )}
      <details className="uploader-url">
        <summary>…or add a photo from a link</summary>
        <div className="venue-add">
          <input type="url" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} aria-label={`${label} URL`} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addUrl(); } }} />
          <button type="button" className="btn btn-ghost" onClick={addUrl}>Add</button>
        </div>
      </details>
      {err && <p className="form-error" role="alert">{err}</p>}
      <p className="hint">{help}</p>
    </div>
  );
}
