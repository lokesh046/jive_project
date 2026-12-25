import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api/client";

const EMPTY = { name: "", email: "", phone: "", category: "", message: "", website: "" };

export function Contact() {
  const [f, setF] = useState(EMPTY);
  const [categories, setCategories] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    document.title = "Contact us — JIVE Experiences";
    window.scrollTo(0, 0);
    api.contactCategories().then((r) => setCategories(r.categories)).catch(() => {});
  }, []);

  const set = (k: keyof typeof EMPTY, v: string) => setF((p) => ({ ...p, [k]: v }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try { await api.sendContact(f); setSent(true); setF(EMPTY); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <section className="section contact-page">
      <p className="eyebrow">JIVE Experiences</p>
      <h1>Contact us</h1>
      {sent ? (
        <div className="panel form" role="status">
          <p>Thank you. We have your details and will get in touch.</p>
          <div className="form-actions"><button type="button" className="btn btn-ghost" onClick={() => setSent(false)}>Send another</button></div>
        </div>
      ) : (
        <form className="panel form" onSubmit={submit}>
          <label>Name<input required minLength={2} maxLength={80} autoComplete="name" value={f.name} onChange={(e) => set("name", e.target.value)} /></label>
          <label>Email<input type="email" required maxLength={254} autoComplete="email" placeholder="you@gmail.com" value={f.email} onChange={(e) => set("email", e.target.value)} /></label>
          <label>Phone number<input type="tel" required maxLength={20} autoComplete="tel" placeholder="+91 " value={f.phone} onChange={(e) => set("phone", e.target.value)} /></label>
          <label>Category
              <select required value={f.category} onChange={(e) => set("category", e.target.value)}>
                <option value="" disabled>Choose one</option>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          <label>Description (optional)
            <textarea rows={4} maxLength={1000} placeholder="Your requirement or anything else" value={f.message} onChange={(e) => set("message", e.target.value)} />
          </label>
          <input className="hp" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={(e) => set("website", e.target.value)} />
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="form-actions"><button className="btn btn-gold btn-lg" disabled={busy}>{busy ? "Sending…" : "Send"}</button></div>
        </form>
      )}
    </section>
  );
}
