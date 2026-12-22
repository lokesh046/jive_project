import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, ApiError } from "../../api/client";
import { EventForm } from "../../components/EventForm";
import { Loader } from "../../components/Loader";
import type { AdminEvent, EventInput } from "../../types";

export function EventEditor() {
  const { id } = useParams();
  const editing = id !== undefined;
  const nav = useNavigate();
  const [event, setEvent] = useState<AdminEvent>();
  const [loadErr, setLoadErr] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    document.title = `${editing ? "Edit" : "New"} event — Admin`;
    if (editing) api.adminGet(Number(id)).then(setEvent).catch((e: ApiError) => setLoadErr(e.status === 404 ? "Event not found." : e.message));
  }, [id, editing]);

  const submit = async (data: EventInput) => {
    setSaving(true);
    setError("");
    try {
      if (editing) await api.adminUpdate(Number(id), data);
      else await api.adminCreate(data);
      nav("/admin");
    } catch (e) { setError((e as Error).message); setSaving(false); }
  };

  return (
    <section className="section admin-page">
      <Link to="/admin" className="back">← Dashboard</Link>
      <h1 className="gold-text">{editing ? "Edit event" : "New event"}</h1>
      {loadErr ? <p className="form-error" role="alert">{loadErr}</p>
        : editing && !event ? <Loader />
        : <EventForm initial={event} submitting={saving} error={error} onSubmit={submit} />}
    </section>
  );
}
