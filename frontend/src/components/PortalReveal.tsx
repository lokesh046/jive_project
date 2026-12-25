import { useEffect, useRef, useState, type ReactNode } from "react";
import { isLowEnd, maxPixelRatio } from "../lib/device";

export type PortalPhoto = { src: string; alt: string };

type Props = {
  /** The wordmark. */
  word: string;
  /** Which letter's counter becomes the window (0 is the first). Defaults to the first o, O or 0. */
  letter?: number;
  /** The photo seen through the counter. */
  image: PortalPhoto;
  video?: string;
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

/**
 * A colour the canvas can paint, from any CSS colour or a variable such as var(--bg). The variable is read
 * directly: asking a probe element for its computed colour gives black in Safari while the page is starting.
 */
function resolveColour(value: string, within: HTMLElement, fallback: string) {
  const name = value.match(/^var\((--[\w-]+)\)$/)?.[1];
  return (name ? getComputedStyle(within).getPropertyValue(name).trim() : value) || fallback;
}

type Mark = { paint: () => void; cx: number; cy: number; windowPath: Path2D; ax: number; ay: number };

/**
 * Finds a letter's counter, the hole inside it: draws the letter large, then floods outward from inside the counter
 * through the empty pixels. Returns the counter's box and outline, both as shares of the font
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
  // The R encloses space only in its upper bowl.
  let sx = Math.round((l + r) / 2);
  const sy = Math.round(t + (b - t) * (ch === "R" ? 0.24 : 0.5));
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
  // Trace both sides of the enclosed area. Slight overlap under the gold
  // stroke keeps the opening seamless when magnified.
  const path = new Path2D();
  const right: number[][] = [];
  for (let y = Math.ceil(ct); y <= cb; y++) {
    let left = Math.ceil(cl), end = Math.floor(cr);
    const row = y * S * 2;
    if (!open) {
      while (left <= end && !seen[row + left]) left++;
      while (end >= left && !seen[row + end]) end--;
    }
    if (left > end) continue;
    path.lineTo(f(left - 1, S * 0.5), f(y, S * 1.4));
    right.push([f(end + 2, S * 0.5), f(y, S * 1.4)]);
  }
  for (const [x, y] of right.reverse()) path.lineTo(x, y);
  path.closePath();
  return {
    path,
    hole: { l: f(cl, S * 0.5), r: f(cr + 1, S * 0.5), t: f(ct, S * 1.4), b: f(cb + 1, S * 1.4) },
  };
}

/**
 * A big wordmark on a plain ground with a photo showing through the counter of one of its letters. Scrolling
 * zooms into that counter: the wordmark swells past the edges of the screen until the counter is the whole
 * screen and the photo fills it, then your content plays in and the page carries on.
 */
export function PortalReveal({ word, letter, image, video, children, length = 2.5, ground = "var(--bg)", ink = "var(--gold-2)", weight = 400, className = "" }: Props) {
  const host = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const photo = useRef<HTMLDivElement>(null);
  const clip = useRef<HTMLVideoElement>(null);
  const hint = useRef<HTMLParagraphElement>(null);
  const [arrived, setArrived] = useState(false);
  const pick = letter ?? Math.max(0, [...word].findIndex((ch) => "oO0".includes(ch)));

  useEffect(() => {
    const el = host.current!;
    const cv = canvas.current!;
    const g = cv.getContext("2d")!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const movie = reduced ? null : clip.current;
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
      g.letterSpacing = "0px";
      // Fitted by its ink, overhangs and all, so no letter ever runs off the side at rest.
      const prefix = word.slice(0, pick);
      const probe = g.measureText(word);
      const fit = Math.min(((w * (w < 640 ? 0.9 : 0.86)) / (probe.actualBoundingBoxRight + probe.actualBoundingBoxLeft)) * 100, h * 0.55);
      const font = `${weight} ${fit}px ${family}`;
      g.font = font;
      g.letterSpacing = "0px";
      const whole = g.measureText(word);
      // Centred on its ink, not its advance, so the side bearings and the tracking don't push it over.
      const x = w / 2 - (whole.actualBoundingBoxRight - whole.actualBoundingBoxLeft) / 2;
      const y = h / 2 + (whole.actualBoundingBoxAscent - whole.actualBoundingBoxDescent) / 2;
      const lx = x + g.measureText(prefix).width;
      const { path, hole } = counterOf(word[pick] ?? "o", family, weight);
      const windowPath = new Path2D();
      windowPath.addPath(path, new DOMMatrix([fit, 0, 0, fit, lx, y]));
      const ax = ((hole.r - hole.l) / 2) * fit;
      const ay = ((hole.b - hole.t) / 2) * fit;
      mark = { paint: () => {
        g.font = font;
        g.letterSpacing = "0px";
        g.fillText(word, x, y);
      }, cx: lx + hole.l * fit + ax, cy: y + hole.t * fit + ay, windowPath, ax, ay };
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
      // Start with a wider view of the crowd inside the small opening.
      if (movie) {
        const scale = Math.min(1, Math.max(mark.ax * s * 3 / w, mark.ay * s * 3 / h, 0.22));
        movie.style.transform = `translate(${tx - w / 2}px, ${ty - h / 2 - (1 - scale) * h * 0.07}px) scale(${scale})`;
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, cv.width, cv.height);
      if (k >= 1) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.globalCompositeOperation = "source-over";
      g.fillStyle = colours.ground;
      g.fillRect(0, 0, w, h);
      g.setTransform(dpr * s, 0, 0, dpr * s, dpr * (tx - mark.cx * s), dpr * (ty - mark.cy * s));
      g.globalCompositeOperation = "destination-out";
      g.fill(mark.windowPath);
      g.globalCompositeOperation = "source-over";
      g.fillStyle = colours.ink;
      mark.paint();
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
      if (!visible) movie?.pause();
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
      p = reduced || Math.abs(target - p) > 0.5 ? target : p + (target - p) * (1 - Math.exp(-dt * 9));
      if (Math.abs(target - p) < 0.0002) p = target;
      k = clamp(p / (movie ? 0.73 : 0.86), 0, 1);
      if (movie) {
        movie.style.opacity = String(1 - smooth(clamp((p - 0.81) / 0.12, 0, 1)));
        if (!visible || p >= 0.93) movie.pause();
        else if (movie.paused && !movie.error) void movie.play().catch(() => {});
      }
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
      movie?.pause();
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", wake);
      io.disconnect();
      ro.disconnect();
      cv.removeEventListener("animationend", settle);
      cv.removeEventListener("animationcancel", settle);
      window.clearTimeout(riseTimer);
      document.fonts.removeEventListener("loadingdone", remeasure);
    };
  }, [word, pick, ground, ink, weight, video]);

  return (
    <section ref={host} className={`portal ${className}`} style={{ height: `${(length + 1) * 100}svh`, background: ground }} aria-labelledby="portal-word">
      <div className="portal-stick">
        <div ref={photo} className="portal-photo">
          <img src={image.src} alt="" aria-hidden="true" className="portal-photo-backdrop" decoding="async" />
          <img src={image.src} alt={image.alt} className="portal-photo-artwork" decoding="async" />
          {video && <video ref={clip} src={video} className="portal-video" muted playsInline loop preload="none" aria-hidden="true" />}
        </div>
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
