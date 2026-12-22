import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";

const COLUMNS = [
  { title: "Explore", links: [{ label: "Upcoming events", href: "/#events" }, { label: "About JIVE", href: "/#about" }] },
  { title: "Organisers", links: [{ label: "Admin sign in", to: "/admin" }] },
];
const WORD = "JIVE";

/**
 * Site footer: links on top, then a large wordmark whose letters rise through a floor line the first time
 * it scrolls into view, with a faint reflection below. Hovering a letter lifts it.
 */
export function SiteFooter() {
  const root = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);
  const [hover, setHover] = useState(-1);

  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === "undefined") { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const letters = [...WORD];
  const lift = (i: number): CSSProperties | undefined => (hover === i ? { transform: "translateY(-8px)" } : undefined);

  return (
    <footer className="ft" ref={root} data-in={seen ? "true" : "false"}>
      <div className="ft-wrap">
      <div className="ft-top">
        <div className="ft-brand">
          <Link className="ft-mark" to="/" aria-label="JIVE Experiences — home">JIVE</Link>
          <p>Intimate live music evenings in converted mills, vaults and warehouses.</p>
        </div>
        <div className="ft-cols">
          {COLUMNS.map((c) => (
            <nav key={c.title} aria-label={c.title}>
              <p className="ft-h">{c.title}</p>
              <ul>
                {c.links.map((l) => (
                  <li key={l.label}>{"to" in l ? <Link to={l.to!}>{l.label}</Link> : <a href={l.href}>{l.label}</a>}</li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>

      <div className="ft-word" role="img" aria-label={WORD} onPointerLeave={() => setHover(-1)}>
        <div className="ft-row" aria-hidden="true">
          {letters.map((l, i) => (
            <span key={i} className="ft-l" style={{ "--i": i } as CSSProperties} onPointerEnter={() => setHover(i)}>
              <span className="ft-g" style={lift(i)}>{l}</span>
            </span>
          ))}
        </div>
        <div className="ft-floor" aria-hidden="true" />
        <div className="ft-refl" aria-hidden="true">
          <div className="ft-row mirror">
            {letters.map((l, i) => <span key={i} className="ft-g" style={lift(i)}>{l}</span>)}
          </div>
        </div>
      </div>

      <div className="ft-legal">
        <span>© {new Date().getFullYear()} JIVE Experiences</span>
        <span>Music brings us together.</span>
      </div>
      </div>
    </footer>
  );
}
