import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import { Loader } from "../../components/Loader";
import type { ContactMessage } from "../../types";

export function Contacts() {
  const [categories, setCategories] = useState<string[] | null>(null);
  const [messages, setMessages] = useState<ContactMessage[] | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    document.title = "Contact form — Admin";
    const fail = (e: Error) => setError(e.message);
    api.adminContactCategories().then((r) => setCategories(r.categories)).catch(fail);
    api.adminContactMessages().then(setMessages).catch(fail);
  }, []);

  const save = async (next: string[]) => {
    setBusy(true); setError("");
    try { setCategories((await api.adminSetContactCategories(next)).categories); setName(""); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) save([...(categories ?? []), name]);
  };
  const remove = async (m: ContactMessage) => {
    if (!window.confirm(`Delete the message from ${m.name}? This cannot be undone.`)) return;
    try { await api.adminDeleteContactMessage(m.id); setMessages((p) => p!.filter((x) => x.id !== m.id)); }
    catch (e) { setError((e as Error).message); }
  };

  return (
    <section className="section admin-page">
      <Link to="/admin" className="back">← Dashboard</Link>
      <header className="admin-head"><div><h1 className="gold-text">Contact form</h1></div></header>
      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="panel form">
        <span className="label">Categories visitors can choose</span>
        {!categories && !error && <Loader />}
        {categories && categories.length === 0 && <p className="hint">None yet, so visitors see only “General enquiry”.</p>}
        {categories && categories.length > 0 && (
          <ul className="contact-cats">
            {categories.map((c) => (
              <li key={c}><span>{c}</span><button type="button" className="link danger" disabled={busy} onClick={() => save(categories.filter((x) => x !== c))}>Remove</button></li>
            ))}
          </ul>
        )}
        {categories && (
          <form className="contact-add" onSubmit={add}>
            <input aria-label="New category" maxLength={60} placeholder="e.g. VIP table" value={name} onChange={(e) => setName(e.target.value)} />
            <button className="btn btn-gold" disabled={busy || !name.trim()}>Add</button>
          </form>
        )}
      </div>

      <h2 className="contact-h">Messages</h2>
      {!messages && !error && <Loader />}
      {messages && messages.length === 0 && <div className="state"><p>No messages yet.</p></div>}
      {messages && messages.length > 0 && (
        <ul className="contact-list">
          {messages.map((m) => (
            <li className="panel" key={m.id}>
              <strong>{m.name}</strong>
              <a href={`mailto:${m.email}`}>{m.email}</a>
              <a href={`tel:${m.phone}`}>{m.phone}</a>
              <span>{m.category || "—"}</span>
              {m.message && <p className="contact-msg">{m.message}</p>}
              <small>{new Date(m.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}{m.emailed ? "" : " · not emailed"}</small>
              <button type="button" className="link danger" onClick={() => remove(m)}>Delete</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
