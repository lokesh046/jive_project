import { useEffect, useRef, useState } from "react";

interface GsiApi {
  accounts: { id: {
    initialize: (c: { client_id: string; callback: (r: { credential: string }) => void }) => void;
    renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
  } };
}
declare global { interface Window { google?: GsiApi } }

const SRC = "https://accounts.google.com/gsi/client";
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

function loadScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google) return resolve();
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SRC}"]`);
    const s = existing ?? Object.assign(document.createElement("script"), { src: SRC, async: true });
    s.addEventListener("load", () => resolve());
    s.addEventListener("error", () => reject(new Error("Could not load Google Sign-In")));
    if (!existing) document.head.appendChild(s);
  });
}

export function GoogleButton({ onCredential }: { onCredential: (credential: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const cb = useRef(onCredential);
  cb.current = onCredential;
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!CLIENT_ID) { setErr("Google Client ID is not configured (VITE_GOOGLE_CLIENT_ID)."); return; }
    let cancelled = false;
    loadScript().then(() => {
      if (cancelled || !box.current || !window.google) return;
      window.google.accounts.id.initialize({ client_id: CLIENT_ID, callback: (r) => cb.current(r.credential) });
      window.google.accounts.id.renderButton(box.current, { theme: "filled_black", size: "large", shape: "pill", text: "signin_with", width: 280 });
    }).catch((e: Error) => setErr(e.message));
    return () => { cancelled = true; };
  }, []);

  return err ? <p className="form-error" role="alert">{err}</p> : <div ref={box} className="gsi" />;
}
