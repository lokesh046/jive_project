import { useEffect, useRef, useState, type ReactNode } from "react";
import { isLowEnd, maxPixelRatio } from "../lib/device";

export type PortalPhoto = { src: string; alt: string };

type Props = {
  /** The wordmark. */
  word: string;
  /** Which letter's counter becomes the window (0 is the first). It should be a round one: o, O or 0. Defaults to the first of those. */
  letter?: number;
  /** The photo seen through the counter. */
  image: PortalPhoto;
  /** Shown over the photo once it fills the screen. */
  children?: ReactNode;
  /** How much page scroll the zoom takes, in screen heights. */
  length?: number;
  /** The ground around the wordmark, and the wordmark's colour: any CSS colour or variable. */
  ground?: string;
  ink?: string;
  /** The wordmark's weight. */
  weight?: number;
  className?: string;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Turns any CSS colour, including a variable such as var(--bg), into an rgb() the canvas can paint. */
function resolveColour(value: string, within: HTMLElement, fallback: string) {
  const probe = document.createElement("span");
  probe.style.cssText = "position:absolute;width:0;height:0;visibility:hidden";
  probe.style.color = fallback;
  probe.style.color = value;
  within.appendChild(probe);
  const css = getComputedStyle(probe).color;
  probe.remove();
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.fillStyle = fallback;
  g.fillStyle = css;
  g.fillRect(0, 0, 1, 1);
  const [r, gr, b] = g.getImageData(0, 0, 1, 1).data;
  return `rgb(${r}, ${gr}, ${b})`;
}

type Mark = { font: string; size: number; x: number; y: number; cx: number; cy: number; hx: number; hy: number; ax: number; ay: number };

/**
 * Finds a letter's counter, the hole inside it: draws the letter large, then floods outward from its middle
 * through the empty pixels. Returns the counter's box and the letter's ink box, both as shares of the font
 * size from the letter's origin on the baseline.
 */
const counters = new Map<string, ReturnType<typeof findCounter>>();
/** The counter search scans a 600 x 600 canvas, so it runs once per letter and font, not on every resize. */
function counterOf(ch: string, family: string, weight: number) {
  const key = `${ch}|${family}|${weight}`;
  let found = counters.get(key);
  if (!found) counters.set(key, (found = findCounter(ch, family, weight)));
  return found;
}

function findCounter(ch: string, family: string, weight: number) {
  const S = isLowEnd ? 160 : 300;
  const c = document.createElement("canvas");
  c.width = c.height = S * 2;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.font = `${weight} ${S}px ${family}`;
  g.fillText(ch, S * 0.5, S * 1.4);
  const { data } = g.getImageData(0, 0, S * 2, S * 2);
  const ink = (x: number, y: number) => data[(y * S * 2 + x) * 4 + 3] > 127;
  let [l, t, r, b] = [S * 2, S * 2, 0, 0];
  for (let y = 0; y < S * 2; y++)
    for (let x = 0; x < S * 2; x++)
      if (ink(x, y)) {
        l = Math.min(l, x);
        r = Math.max(r, x);
        t = Math.min(t, y);
        b = Math.max(b, y);
      }
  const box = { l, t, r, b };
  // Start from the middle of the ink, or the first empty pixel to its right.
  let sx = Math.round((l + r) / 2);
  const sy = Math.round((t + b) / 2);
  while (sx < r && ink(sx, sy)) sx++;
  const seen = new Uint8Array(S * S * 4);
  const stack = [sx, sy];
  let [cl, ct, cr, cb] = [sx, sy, sx, sy];
  let open = false;
  while (stack.length) {
    const y = stack.pop()!;
    const x = stack.pop()!;
    if (x <= l || x >= r || y <= t || y >= b) {
      open = true;
      break;
    }
    const i = y * S * 2 + x;
    if (seen[i] || ink(x, y)) continue;
    seen[i] = 1;
    cl = Math.min(cl, x);
    cr = Math.max(cr, x);
    ct = Math.min(ct, y);
    cb = Math.max(cb, y);
    stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
  }
  // A letter with no closed counter: fall back to a hole half the size of the letter.
  if (open) [cl, ct, cr, cb] = [l + (r - l) * 0.3, t + (b - t) * 0.3, r - (r - l) * 0.3, b - (b - t) * 0.3];
  const f = (v: number, o: number) => (v - o) / S;
  return {
    ink: { l: f(box.l, S * 0.5), r: f(box.r, S * 0.5), t: f(box.t, S * 1.4), b: f(box.b, S * 1.4) },
    hole: { l: f(cl, S * 0.5), r: f(cr + 1, S * 0.5), t: f(ct, S * 1.4), b: f(cb + 1, S * 1.4) },
  };
}

/**
 * A big wordmark on a plain ground with a photo showing through the counter of one of its letters. Scrolling
 * zooms into that counter: the wordmark swells past the edges of the screen until the counter is the whole
 * screen and the photo fills it, then your content plays in and the page carries on.
 */
export function PortalReveal({ word, letter, image, children, length = 2.5, ground = "var(--bg)", ink = "var(--gold-2)", weight = 400, className = "" }: Props) {
  const host = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const hint = useRef<HTMLParagraphElement>(null);
  const [arrived, setArrived] = useState(false);
  const pick = letter ?? Math.max(0, [...word].findIndex((ch) => "oO0".includes(ch)));

  useEffect(() => {
    const el = host.current!;
    const cv = canvas.current!;
    const g = cv.getContext("2d")!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let p = 0;
    let frame = 0;
    let running = false;
    let visible = false;
    let landed = false;
    let then = performance.now();
    let mark: Mark | null = null;
    let size = { w: 0, h: 0, dpr: 1 };
    let drawn = "";
    let k = 0;
    // The wordmark rises in on load; the photo behind it waits until it has settled.
    let risen = reduced || getComputedStyle(cv).animationName === "none";
    const settle = () => {
      risen = true;
      drawn = "";
      draw(k);
    };
    cv.addEventListener("animationend", settle);
    // If the rise is cut short (the page was restored, a page transition cancelled it, the tab was hidden) the
    // end event never comes, so it is also ended by a cancel and, at the latest, by a timer.
    cv.addEventListener("animationcancel", settle);
    const riseTimer = window.setTimeout(settle, 1600);
    // The two colours, read from the theme (or the props) and read again when the theme changes.
    let colours = { ground: "#000000", ink: "#d5be82" };
    const recolour = () => {
      colours = { ground: resolveColour(ground, el, "#000000"), ink: resolveColour(ink, el, "#d5be82") };
      drawn = "";
      draw(k);
    };

    // Sizes the wordmark to the screen and finds where its window is.
    const measure = (force = false) => {
      const w = cv.clientWidth;
      const h = cv.clientHeight;
      // Not laid out yet (a hidden tab or a frame still sizing): wait for the resize that follows.
      if (!w || !h) return;
      // Resizing a canvas clears it and costs a repaint: skip resizes that change nothing (a phone's address bar, a font event).
      if (!force && w === size.w && h === size.h && mark) return;
      const dpr = Math.min(maxPixelRatio, window.devicePixelRatio || 1);
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      size = { w, h, dpr };
      const family = getComputedStyle(cv).fontFamily;
      g.font = `${weight} 100px ${family}`;
      g.letterSpacing = "-4px";
      // Fitted by its ink, overhangs and all, so no letter ever runs off the side at rest.
      const probe = g.measureText(word);
      const fit = Math.min(((w * (w < 640 ? 0.9 : 0.86)) / (probe.actualBoundingBoxRight + probe.actualBoundingBoxLeft)) * 100, h * 0.55);
      const font = `${weight} ${fit}px ${family}`;
      g.font = font;
      g.letterSpacing = `${-0.04 * fit}px`;
      const whole = g.measureText(word);
      // Centred on its ink, not its advance, so the side bearings and the tracking don't push it over.
      const x = w / 2 - (whole.actualBoundingBoxRight - whole.actualBoundingBoxLeft) / 2;
      const y = h / 2 + (whole.actualBoundingBoxAscent - whole.actualBoundingBoxDescent) / 2;
      const lx = x + g.measureText(word.slice(0, pick)).width;
      const { ink: box, hole } = counterOf(word[pick] ?? "o", family, weight);
      // The hole is cut halfway between the counter and the letter's outside edge; the letter, drawn over it,
      // trims it back to exactly the counter's shape.
      const ax = ((hole.r - hole.l) / 2) * fit;
      const ay = ((hole.b - hole.t) / 2) * fit;
      const hx = (ax + ((box.r - box.l) / 2) * fit) / 2;
      const hy = (ay + ((box.b - box.t) / 2) * fit) / 2;
      mark = { font, size: fit, x, y, cx: lx + ((hole.l + hole.r) / 2) * fit, cy: y + ((hole.t + hole.b) / 2) * fit, hx, hy, ax, ay };
      drawn = "";
      // Drawn straight away, on or off screen, so the wordmark is there from the first frame.
      draw(k);
      wake();
    };

    const draw = (k: number) => {
      if (!mark || !size.w) return;
      const { w, h, dpr } = size;
      // The photo is shown as soon as the wordmark has settled, wherever the page is scrolled to: coming back to
      // the page can land deep in the zoom, where nothing is drawn but the photo must still be there.
      if (risen) photo.current!.style.opacity = "1";
      const key = `${k.toFixed(5)}|${w}|${h}|${colours.ground}|${colours.ink}`;
      if (key === drawn) return;
      drawn = key;
      // How far in: enough that the screen's corners sit inside the counter.
      const full = Math.hypot(w / 2 / (mark.ax * 0.96), h / 2 / (mark.ay * 0.96));
      const z = k * 0.7 + smooth(k) * 0.3;
      const s = full ** z;
      const m = smooth(clamp(k * 1.25, 0, 1));
      const tx = mark.cx + (w / 2 - mark.cx) * m;
      const ty = mark.cy + (h / 2 - mark.cy) * m;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, cv.width, cv.height);
      if (k >= 1) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.globalCompositeOperation = "source-over";
      g.fillStyle = colours.ground;
      g.fillRect(0, 0, w, h);
      g.setTransform(dpr * s, 0, 0, dpr * s, dpr * (tx - mark.cx * s), dpr * (ty - mark.cy * s));
      g.globalCompositeOperation = "destination-out";
      g.beginPath();
      g.ellipse(mark.cx, mark.cy, mark.hx, mark.hy, 0, 0, Math.PI * 2);
      g.fill();
      g.globalCompositeOperation = "source-over";
      g.font = mark.font;
      g.letterSpacing = `${-0.04 * mark.size}px`;
      g.fillStyle = colours.ink;
      g.fillText(word, mark.x, mark.y);
    };

    // The loop runs only while the zoom is catching up with the scroll, and only on screen: a scroll, a resize
    // or the font arriving wakes it, and it sleeps once it has caught up.
    const wake = () => {
      if (running || !visible) return;
      running = true;
      then = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      wake();
    });
    io.observe(el);
    recolour();
    window.addEventListener("scroll", wake, { passive: true });
    const ro = new ResizeObserver(() => measure());
    const remeasure = () => measure(true);
    ro.observe(cv);
    // Measured again once the font has loaded, so the window lines up with the real letter.
    document.fonts.ready.then(remeasure);
    document.fonts.addEventListener("loadingdone", remeasure);

    function tick(now: number) {
      const dt = Math.min(0.05, (now - then) / 1000);
      then = now;
      const b = el.getBoundingClientRect();
      const target = clamp(-b.top / Math.max(1, b.height - window.innerHeight), 0, 1);
      p = reduced || Math.abs(target - p) > 0.5 ? target : p + (target - p) * (1 - Math.exp(-dt * 7));
      if (Math.abs(target - p) < 0.0002) p = target;
      k = clamp(p / 0.86, 0, 1);
      draw(k);
      // The photo sits a little deeper than the wordmark: it drifts up and eases back as you go in, so it reads
      // as a view through the letter rather than a picture pasted behind it.
      const e = k * 0.6 + smooth(k) * 0.4;
      photo.current!.style.transform = `translate3d(0, ${((1 - e) * window.innerHeight * 0.07).toFixed(1)}px, 0) scale(${((isLowEnd ? 1.12 : 1.3) - (isLowEnd ? 0.12 : 0.3) * e).toFixed(4)})`;
      hint.current!.style.opacity = (0.75 * (1 - clamp(p / 0.05, 0, 1))).toFixed(3);
      if (!landed && p > 0.93) {
        landed = true;
        setArrived(true);
      } else if (landed && p < 0.88) {
        landed = false;
        setArrived(false);
      }
      running = visible && p !== target;
      if (running) frame = requestAnimationFrame(tick);
    }
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", wake);
      io.disconnect();
      ro.disconnect();
      cv.removeEventListener("animationend", settle);
      cv.removeEventListener("animationcancel", settle);
      window.clearTimeout(riseTimer);
      document.fonts.removeEventListener("loadingdone", remeasure);
    };
  }, [word, pick, ground, ink, weight]);

  return (
    <section ref={host} className={`portal ${className}`} style={{ height: `${(length + 1) * 100}svh`, background: ground }} aria-labelledby="portal-word">
      <div className="portal-stick">
        <img ref={photo} src={image.src} alt={image.alt} className="portal-photo" />
        <canvas ref={canvas} aria-hidden="true" className="portal-canvas" />
        <h2 id="portal-word" className="sr-only">{word}</h2>
        <p ref={hint} aria-hidden="true" className="portal-hint">Scroll</p>
        <div data-arrived={arrived} className="portal-outro">
          <div className="portal-scrim" aria-hidden="true" />
          {children}
        </div>
      </div>
    </section>
  );
}

export default PortalReveal;
