import { useState } from "react";
import type { Artist } from "../types";
import { ImageUploader } from "./ImageUploader";

export interface ArtistDraft extends Artist { key: string }

export const MAX_ARTISTS = 30;
const ROLES = ["Headliner", "DJ", "Live act", "Special guest", "Support", "Host"];
const newKey = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
export const blankArtist = (): ArtistDraft => ({ key: newKey(), name: "", role: "", photo_url: "", bio: "", link: "" });
export const toDrafts = (a: Artist[]): ArtistDraft[] => a.map((x) => ({ ...x, key: newKey() }));
export const fromDrafts = (d: ArtistDraft[]): Artist[] =>
  d.map(({ key: _key, ...a }) => ({ ...a, name: a.name.trim(), role: a.role.trim(), bio: a.bio.trim(), link: a.link.trim(), photo_url: a.photo_url.trim() }));

export function ArtistsEditor({ value, onChange }: { value: ArtistDraft[]; onChange: (v: ArtistDraft[]) => void }) {
  const [focusKey, setFocusKey] = useState("");
  const patch = (i: number, p: Partial<ArtistDraft>) => onChange(value.map((a, j) => (j === i ? { ...a, ...p } : a)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const add = () => { const a = blankArtist(); setFocusKey(a.key); onChange([...value, a]); };

  return (
    <div className="field artists-editor">
      <span className="label">Artists <small>({value.length}/{MAX_ARTISTS})</small></span>
      {value.length === 0 && (
        <button type="button" className="venue-drop" onClick={add}>
          <b>+ Add the first artist</b>
          <span>A photo and a name is all you need. The Lineup section stays hidden until you add one.</span>
        </button>
      )}
      {value.map((a, i) => (
        <fieldset key={a.key} className="artist-row">
          <legend className="sr-only">Artist {i + 1}</legend>
          <ImageUploader compact label={`Artist ${i + 1} photo`} value={a.photo_url} onChange={(v) => patch(i, { photo_url: v })} />
          <div className="artist-fields">
            <div className="row">
              <label>Name <small>(required)</small>
                <input required maxLength={100} autoFocus={a.key === focusKey} value={a.name} onChange={(e) => patch(i, { name: e.target.value })} />
              </label>
              <label>Role
                <input maxLength={100} placeholder="e.g. Headliner" value={a.role} onChange={(e) => patch(i, { role: e.target.value })} />
              </label>
            </div>
            <div className="chips" aria-label="Quick roles">
              {ROLES.map((r) => (
                <button type="button" key={r} className={a.role === r ? "is-on" : ""} onClick={() => patch(i, { role: a.role === r ? "" : r })}>{r}</button>
              ))}
            </div>
            <details className="uploader-url" open={!!(a.bio || a.link)}>
              <summary>{a.bio || a.link ? "Bio & link" : "+ Add a short bio or a link (optional)"}</summary>
              <label>Short bio
                <textarea rows={2} maxLength={500} value={a.bio} onChange={(e) => patch(i, { bio: e.target.value })} />
              </label>
              <label>Link <small>(Instagram, Spotify…)</small>
                <input type="url" placeholder="https://…" value={a.link} onChange={(e) => patch(i, { link: e.target.value })} />
              </label>
            </details>
          </div>
          <div className="artist-actions">
            <span className="artist-num">Artist {i + 1}</span>
            <button type="button" className="link" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move artist ${i + 1} up`}>↑ Up</button>
            <button type="button" className="link" disabled={i === value.length - 1} onClick={() => move(i, 1)} aria-label={`Move artist ${i + 1} down`}>↓ Down</button>
            <button type="button" className="link danger" onClick={() => onChange(value.filter((_, j) => j !== i))}>Remove</button>
          </div>
        </fieldset>
      ))}
      {value.length > 0 && (
        <button type="button" className="btn btn-ghost add-artist" disabled={value.length >= MAX_ARTISTS} onClick={add}>+ Add another artist</button>
      )}
    </div>
  );
}
