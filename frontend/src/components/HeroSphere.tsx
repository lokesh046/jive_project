/*
 * A field of photos on the inside of a slowly turning sphere, behind the JIVE wordmark.
 * The grid and turning logic are adapted from the "Closing scene" of floo.design (the Marquee portfolio by
 * Andrii Boichuk). © 2026 Andrii Boichuk · https://aboichuk.com · Code: MIT License, keep this notice
 * (https://aboichuk.com/privacy/#license) · ref ab-fbf82ebd
 */
import { useEffect, useRef, useState } from "react";
import { isLowEnd } from "../lib/device";
import { api } from "../api/client";
import { sizedUrl } from "../gallery/layout";

/** Shown until the admin adds their own (Admin → Hero photos). */
export const DEFAULT_HERO_IMAGES = ["dj-smoke.webp", "dj-club.webp", "dj-girl.webp"].map((n) => `/brand/hero/${n}`);

const RAD = Math.PI / 180;
const TAU = Math.PI * 2;
const clamp = (a: number, v: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp(0, (v - a) / (b - a), 1);
  return t * t * (3 - 2 * t);
};

type Rect = { x0: number; y0: number; x1: number; y1: number };
type Layout = { F: number; w: number; h: number; W: number; H: number; safe: Rect; lat: number[]; lon: number[]; img: number[] };

// A chessboard of cells on a sphere around the camera. `safe` is the area kept clear for the wordmark.
function layout(W: number, H: number, safe: Rect, rows: number, fov: number, fill: number, nImg: number): Layout {
  const F = Math.max(W, H * 1.2, 560) / 2 / Math.tan(clamp(25, fov, 65) * RAD);
  const span = 2 * Math.atan(Math.sqrt(W * H) / 2 / F);
  const l = clamp(0.7, Math.sqrt(W * H) / 1138, 1);
  const d = (span / clamp(2, rows * l, 16)) * 1.06;
  const c = clamp(0.4, fill, 0.9);
  const u = (safe.y1 - safe.y0) / 2;
  const p = Math.max(8, H / 2 - u);
  const big = F * d * c > 0.75 * p;
  const m = big ? Math.max(d, Math.atan((u + p / 2) / F)) : d;
  const h = big ? Math.min(0.6 * p, F * m * c) : F * m * c;
  const w = (h * 4) / 3;
  const I = Math.min(
    Math.floor((72 * RAD) / m),
    Math.max(1, Math.ceil((Math.atan((H / 2 + Math.abs(safe.y0 + safe.y1) / 2) / F) + h / F / 2) / m - 1e-9) - 1),
  );
  const B = Math.cos(Math.min(I * m + h / F / 2, Math.PI / 2 - 0.01));
  const D = 2 * Math.max(1, Math.floor((Math.PI * B) / ((m * 4) / 3)));
  const j = TAU / D;
  const lat: number[] = [];
  const lon: number[] = [];
  const img: number[] = [];
  for (let V = -I; V <= I; V++)
    for (let L = V & 1; L < D; L += 2) {
      lat.push(V * m);
      lon.push(L * j);
      img.push((((L >> 1) + (V + I) * 5) % nImg + nImg) % nImg);
    }
  return { F, w, h, W, H, safe, lat, lon, img };
}

// How washed out a tile is: 1 = hidden (off screen, behind us, or over the wordmark), 0 = fully visible.
function wash(o: Layout, lat: number, lon: number) {
  const { F, w, h, W, H, safe } = o;
  const cl = Math.cos(lat), sl = Math.sin(lat), co = Math.cos(lon), so = Math.sin(lon);
  const ctr = [F * cl * so, F * sl, F * cl * co];
  const ex = [co, 0, -so];
  const ey = [-sl * so, cl, -sl * co];
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) {
    const z = ctr[2] + (a * w * ex[2] + b * h * ey[2]) / 2;
    if (z < 0.15 * F) return 1;
    xs.push((F * (ctr[0] + (a * w * ex[0] + b * h * ey[0]) / 2)) / z);
    ys.push((-F * (ctr[1] + (a * w * ex[1] + b * h * ey[1]) / 2)) / z);
  }
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (x0 > W / 2 || x1 < -W / 2 || y0 > H / 2 || y1 < -H / 2) return 1;
  const A = cl * co;
  const mx = (F * cl * so) / A;
  const my = (-F * sl) / A;
  const k = 1.08;
  const bx0 = mx + (x0 - mx) * k, bx1 = mx + (x1 - mx) * k, by0 = my + (y0 - my) * k, by1 = my + (y1 - my) * k;
  const ft = Math.max(
    smooth(0, 1.5 * w, Math.max(safe.x0 - 2 - bx1, bx0 - safe.x1 - 2)),
    smooth(0, 0.15 * h, Math.max(safe.y0 - 2 - by1, by0 - safe.y1 - 2)),
  );
  const X = 0.34 * smooth(0.7, 1.3, Math.hypot(mx / (W / 2), my / (H / 2)));
  const facing = cl * co - (w * Math.abs(so) + h * Math.abs(sl * co)) / 2 / F;
  return 1 - (1 - X) * ft * smooth(0.15, 0.32, facing);
}

const SPEED = 1.3;
const ROWS = 10;
const FOV = 47;
const FILL = 0.9;

export function HeroSphere() {
  const layer = useRef<HTMLDivElement>(null);
  const tileEls = useRef<(HTMLDivElement | null)[]>([]);
  const [images, setImages] = useState<string[]>(DEFAULT_HERO_IMAGES);
  const [lay, setLay] = useState<Layout | null>(null);
  const [focus, setFocus] = useState(-1);
  const focusNow = useRef(-1);
  focusNow.current = focus;

  useEffect(() => {
    let live = true;
    api.heroImages()
      .then((r) => { if (live) setImages(r.images.length ? r.images : DEFAULT_HERO_IMAGES); })
      .catch(() => { if (live) setImages(DEFAULT_HERO_IMAGES); });
    return () => { live = false; };
  }, []);

  // Lay the grid out from the hero's size and where the wordmark sits.
  useEffect(() => {
    const root = layer.current?.parentElement;
    if (!root || !images?.length) return;
    const copy = Array.from(root.querySelectorAll<HTMLElement>(".sculpted-logo, .hero-descriptor"));
    const run = () => {
      const r = root.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const boxes = copy.map((el) => el.getBoundingClientRect());
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const mg = r.width < 768 ? 32 / 3 : 16;
      const safe = boxes.length
        ? {
            x0: Math.min(...boxes.map((b) => b.left)) - cx - mg, y0: Math.min(...boxes.map((b) => b.top)) - cy - mg,
            x1: Math.max(...boxes.map((b) => b.right)) - cx + mg, y1: Math.max(...boxes.map((b) => b.bottom)) - cy + mg,
          }
        : { x0: -r.width / 4, y0: -r.height / 8, x1: r.width / 4, y1: r.height / 8 };
      setLay(layout(r.width, r.height, safe, isLowEnd ? 7 : r.width < 768 ? 8 : ROWS, FOV, FILL, images.length));
    };
    run();
    const ro = new ResizeObserver(run);
    ro.observe(root);
    copy.forEach((el) => ro.observe(el));
    return () => ro.disconnect();
  }, [images]);

  // Turn the sphere: slow spin, drag with inertia, paused when off screen or a photo is open.
  useEffect(() => {
    const field = layer.current;
    if (!lay || !field) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let t = 0, drag = 0, vel = 0, push = 0, rate = reduce ? 1 : 2.5;
    let last = performance.now();
    let raf = 0;
    let visible = true;
    let down: { x: number; id: number; moved: boolean } | null = null;

    const frame = (now: number) => {
      if (!down && innerWidth < 768 && now - last < 30) {
        raf = visible ? requestAnimationFrame(frame) : 0;
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      rate += (1 - rate) * (1 - Math.exp(-dt / 1.17)); // starts fast, settles to the base speed
      if (!reduce && focusNow.current < 0) t += dt * SPEED * rate;
      if (!down) {
        vel = reduce ? 0 : (vel + push) * 0.972;
        push *= 0.965;
        drag += vel * dt * 60;
      }
      for (let i = 0; i < lay.lat.length; i++) {
        const el = tileEls.current[i];
        if (!el) continue;
        let lon = (lay.lon[i] + 4 * RAD * t + drag) % TAU;
        if (lon < 0) lon += TAU;
        if (lon > Math.PI) lon -= TAU;
        const lat = lay.lat[i];
        const wsh = Math.abs(lon) > 1.45 ? 1 : wash(lay, lat, lon);
        if (wsh >= 0.995) {
          if (el.style.visibility !== "hidden") el.style.visibility = "hidden";
          continue;
        }
        el.style.visibility = "visible";
        el.style.opacity = (1 - wsh).toFixed(3);
        el.style.pointerEvents = wsh > 0.6 ? "none" : "auto";
        el.style.transform = `translateZ(${lay.F}px) rotateY(${-lon}rad) rotateX(${-lat}rad) translateZ(${-lay.F}px)`;
      }
      raf = visible ? requestAnimationFrame(frame) : 0;
    };
    raf = requestAnimationFrame(frame);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    });
    io.observe(field);

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      down = { x: e.clientX, id: e.pointerId, moved: false };
      vel = push = 0;
    };
    const onMove = (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return;
      const dx = e.clientX - down.x;
      if (!down.moved && Math.abs(dx) < 4) return;
      if (!down.moved) { down.moved = true; field.setPointerCapture(e.pointerId); field.style.cursor = "grabbing"; }
      down.x = e.clientX;
      drag += dx / lay.F;
      push += ((dx / lay.F) * 0.24 - push) * 0.36;
    };
    const onUp = (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return;
      const moved = down.moved;
      down = null;
      field.style.cursor = "";
      if (field.hasPointerCapture(e.pointerId)) field.releasePointerCapture(e.pointerId);
      if (!moved) {
        const hit = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest("[data-tile]");
        if (hit && field.contains(hit)) setFocus(Number((hit as HTMLElement).dataset.tile));
      }
    };
    field.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      field.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [lay]);

  // Fade the wordmark out while a photo is open, and close on Escape.
  useEffect(() => {
    const root = layer.current?.parentElement;
    root?.classList.toggle("sphere-open", focus >= 0);
    if (focus < 0) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFocus(-1);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); root?.classList.remove("sphere-open"); };
  }, [focus]);

  const thumbnails = images.map((url) => {
    if (innerWidth >= 768) return sizedUrl(url, 420, "q_auto:good");
    return DEFAULT_HERO_IMAGES.includes(url) && !url.includes("smoke")
      ? url.replace(".webp", "-300.webp") : sizedUrl(url, 300, "q_auto:good");
  });
  const opened = focus >= 0 && lay && images ? images[lay.img[focus]] : null;

  return (
    <>
      <div className="hsp-layer" ref={layer} aria-hidden="true"
        style={{ perspective: lay ? `${lay.F}px` : undefined, opacity: lay ? 1 : 0, zIndex: opened ? 4 : 0 }}>
        <div className="hsp-world">
          {lay && images && lay.lat.map((_, i) => (
            <div key={i} data-tile={i} className="hsp-tile"
              ref={(el) => { tileEls.current[i] = el; }}
              style={{ width: lay.w, height: lay.h, left: -lay.w / 2, top: -lay.h / 2 }}>
              <img src={thumbnails[lay.img[i] % thumbnails.length]} alt="" draggable={false} decoding="async" />
            </div>
          ))}
        </div>
      </div>
      {opened && (
        <div className="hsp-open" role="dialog" aria-label="Photo preview" onClick={() => setFocus(-1)}>
          <img src={sizedUrl(opened, 1400, "q_auto:good")} alt="" />
          <button type="button" className="hsp-close" aria-label="Close photo" onClick={() => setFocus(-1)}>✕</button>
        </div>
      )}
    </>
  );
}
