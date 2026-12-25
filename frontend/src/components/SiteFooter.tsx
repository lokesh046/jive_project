import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";

const COLUMNS = [
  { title: "Explore", links: [{ label: "Upcoming events", href: "/#events" }, { label: "About JIVE", href: "/#about" }, { label: "Contact us", to: "/contact" }] },
  { title: "Organisers", links: [{ label: "Admin sign in", to: "/admin" }] },
];
/** Each icon is drawn on a 24 x 24 grid in the link's own colour. */
const SOCIAL = [
  { label: "Instagram", url: "https://www.instagram.com/jive_experiences/", icon: (
    <><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="17.2" cy="6.8" r="1.3" /></>
  ) },
  { label: "YouTube", url: "https://www.youtube.com/@JiveExperiences", icon: (
    <path fillRule="evenodd" d="M21.6 7.2a2.7 2.7 0 0 0-1.9-1.9C18 4.8 12 4.8 12 4.8s-6 0-7.7.5a2.7 2.7 0 0 0-1.9 1.9C2 8.9 2 12 2 12s0 3.1.4 4.8a2.7 2.7 0 0 0 1.9 1.9c1.700.5 7.700.5 7.700.5s6 0 7.700-.5a2.7 2.7 0 0 0 1.900-1.9c.4-1.7.4-4.8.4-4.8s0-3.1-.4-4.800zM10 15.2V8.8l5.500 3.200z" />
  ) },
  { label: "Facebook", url: "https://www.facebook.com/profile.php?id=61598074613192", icon: (
    <path d="M22 12a10 10 0 1 0-11.6 9.900v-7H7.900V12h2.500V9.800c0-2.5 1.500-3.900 3.800-3.900 1.100 0 2.200.2 2.200.2v2.500h-1.300c-1.200 0-1.6.8-1.6 1.600V12h2.800l-.4 2.900h-2.400v7A10 10 0 0 0 22 12z" />
  ) },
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
          <p>Live music nights and New Year's Eve parties in Bengaluru.</p>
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
          <nav aria-label="Follow us">
            <p className="ft-h">Follow us</p>
            <ul className="ft-social">
              {SOCIAL.map((s) => (
                <li key={s.label}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.label} title={s.label}>
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">{s.icon}</svg>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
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
