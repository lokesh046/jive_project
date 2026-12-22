import { useRef, useState } from "react";
import type { EventItem } from "../types";
import { formatDate } from "../lib/format";
import { copyText, eventPageUrl, whatsappUrl } from "../lib/links";
import { Menu } from "./Menu";

export function ShareMenu({ event }: { event: EventItem }) {
  const [status, setStatus] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const url = eventPageUrl(event.slug);
  const line = `${event.title} · ${formatDate(event.start_at, event.timezone)}`;

  const flash = (message: string, close: () => void) => {
    setStatus(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { setStatus(""); close(); }, 1800);
  };
  const copy = async (close: () => void, message: string) => {
    flash((await copyText(url)) ? message : "Couldn't copy — long-press the address bar instead.", close);
  };
  // Instagram has no "share this link" address, so on a phone we open the system share sheet (which lists
  // Instagram); anywhere else we copy the link to paste into a story, post or message.
  const instagram = async (close: () => void) => {
    if (typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ title: event.title, text: line, url }); close(); } catch { /* cancelled */ }
      return;
    }
    await copy(close, "Link copied — paste it into Instagram.");
  };

  return (
    <Menu label="Share">
      {(close) => (
        <>
          <a href={whatsappUrl(`${line}\n${url}`)} target="_blank" rel="noopener noreferrer" onClick={close}>WhatsApp</a>
          <button type="button" onClick={() => instagram(close)}>Instagram</button>
          <button type="button" onClick={() => copy(close, "Link copied.")}>Copy link</button>
          <p className="menu-status" role="status" aria-live="polite">{status}</p>
        </>
      )}
    </Menu>
  );
}
