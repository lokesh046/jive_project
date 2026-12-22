import { useRef, useState } from "react";
import { api } from "../api/client";
import { SafeImage } from "./SafeImage";

const MAX = 5 * 1024 * 1024;

export function ImageUploader({ value, onChange, compact = false, label = "Event image" }: { value: string; onChange: (url: string) => void; compact?: boolean; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const pick = async (file?: File) => {
    if (!file) return;
    setErr("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return setErr("Use a JPEG, PNG or WebP image.");
    if (file.size > MAX) return setErr("Image must be 5 MB or smaller.");
    setBusy(true);
    try { onChange((await api.upload(file)).url); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  };

  const [drag, setDrag] = useState(false);
  const choose = () => input.current?.click();

  return (
    <div className={`uploader${compact ? " compact" : ""}`}>
      <div
        className={`preview dropzone${drag ? " is-drag" : ""}`} role="button" tabIndex={0}
        aria-label={`${value ? "Replace" : "Upload"} ${label.toLowerCase()}`}
        onClick={choose}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(); } }}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files?.[0]); }}
      >
        {value ? <SafeImage src={value} alt={`${label} preview`} /> : <span>{busy ? "Uploading…" : compact ? "Add photo" : "Click or drop an image here"}</span>}
        {value && <em className="preview-hint">{busy ? "Uploading…" : "Click or drop to replace"}</em>}
      </div>
      <div className="uploader-side">
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => pick(e.target.files?.[0])} />
        {!compact && (
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={choose}>
            {busy ? "Uploading…" : value ? "Replace image" : "Upload image"}
          </button>
        )}
        <details className="uploader-url">
          <summary>{compact ? "Use a link" : "…or use an image link"}</summary>
          <input type="url" placeholder="https://…" value={value} onChange={(e) => onChange(e.target.value)} aria-label={`${label} URL`} />
        </details>
        {err && <p className="form-error" role="alert">{err}</p>}
        {!compact && <p className="hint">JPEG, PNG or WebP · max 5 MB · wide 3:2 images look best</p>}
      </div>
    </div>
  );
}
