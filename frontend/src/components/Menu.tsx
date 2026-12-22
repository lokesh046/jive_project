import { useEffect, useRef, useState, type ReactNode } from "react";

/** A small dropdown built on <details>: it closes on outside click, on Escape, and when an item asks it to. */
export function Menu({ label, children }: { label: string; children: (close: () => void) => ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => { if (ref.current) ref.current.open = false; };

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      close();
      ref.current?.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);

  return (
    <details className="menu" ref={ref} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{label} <span aria-hidden="true">▾</span></summary>
      <div className="menu-panel">{children(close)}</div>
    </details>
  );
}
