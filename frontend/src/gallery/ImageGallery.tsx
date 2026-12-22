import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { StaticGallery } from "./StaticGallery";
import { CARD_FRAGMENT, CARD_VERTEX } from "./shaders";
import { PITCH, cardPt, copiesFor, getGridRect, randomCode, sizedUrl, wrapX, type GridRect } from "./layout";
import type { GalleryItem } from "./types";

const BLOCKS = 35;
const pad = (n: number) => String(n).padStart(2, "0");

interface Props { items: GalleryItem[]; label: string }

interface CardState {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  idx: number;
  xNorm: number;
  hover: number;
  scale: number;
  alpha: number;
  rev: number;
  revStart: number;
  revActive: boolean;
  wasVisible: boolean;
  introDone: boolean;
  grid: GridRect;
}

export default function ImageGallery({ items, label }: Props) {
  const n = items.length;
  const copies = copiesFor(n);
  const total = n * copies;
  const span = total * PITCH;
  const sig = useMemo(() => items.map((i) => `${i.id}|${i.image}|${i.label}`).join("\n"), [items]);

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const labelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const targetRef = useRef(0);
  const posRef = useRef(0);
  const gridModeRef = useRef(false);
  const detailOpenRef = useRef(false);
  const revealGridRef = useRef<() => void>(() => {});
  const pickWinnersRef = useRef<() => void>(() => {});
  const blockTimers = useRef<number[]>([]);

  const [gridMode, setGridMode] = useState(false);
  const [detail, setDetail] = useState<number | null>(null);
  const [blocksHidden, setBlocksHidden] = useState<boolean[]>(() => Array(BLOCKS).fill(false));
  const [detailImgError, setDetailImgError] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const detailOpen = detail !== null;
  useEffect(() => { detailOpenRef.current = detailOpen; }, [detailOpen]);

  const clearBlockTimers = () => { blockTimers.current.forEach((t) => window.clearTimeout(t)); blockTimers.current = []; };

  const openDetail = useCallback((i: number) => {
    clearBlockTimers();
    setDetailImgError(false);
    setDetail(i);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setBlocksHidden(Array(BLOCKS).fill(true));
      return;
    }
    setBlocksHidden(Array(BLOCKS).fill(false));
    for (let b = 0; b < BLOCKS; b++) {
      blockTimers.current.push(window.setTimeout(() => setBlocksHidden((p) => { const x = [...p]; x[b] = true; return x; }), 300 + Math.random() * 700));
    }
  }, []);

  const closeDetail = useCallback(() => {
    clearBlockTimers();
    setDetail(null);
    stageRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => { if (detailOpen) closeRef.current?.focus({ preventScroll: true }); }, [detailOpen]);
  useEffect(() => () => clearBlockTimers(), []);

  const step = useCallback((dir: 1 | -1) => {
    if (gridModeRef.current || detailOpenRef.current) return;
    targetRef.current = Math.round(targetRef.current / PITCH + dir) * PITCH;
  }, []);

  const toggleGrid = useCallback(() => {
    const next = !gridModeRef.current;
    gridModeRef.current = next;
    if (next) pickWinnersRef.current();
    revealGridRef.current();
    setGridMode(next);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const list = itemsRef.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let W = Math.max(1, stage.clientWidth);
    let H = Math.max(1, stage.clientHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      setWebglFailed(true);
      return;
    }
    renderer.setClearColor(0x000000, 0); // transparent: cards float directly on the page
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);

    const scene = new THREE.Scene();
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
    const res = new THREE.Vector2(W, H);

    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");
    const textures: Array<THREE.Texture | null> = Array(n).fill(null);
    const aspects: number[] = Array(n).fill(0.68);
    const cardGeo = new THREE.PlaneGeometry(1, 1, 48, 1);
    const cards: CardState[] = [];
    const winners = new Array<number>(n).fill(total);
    const mobile = W < 760;

    for (let i = 0; i < total; i++) {
      const idx = i % n;
      const gr = getGridRect(idx, n, W, H);
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uX: { value: 0 }, uRes: { value: res }, uS: { value: 1 }, uGrid: { value: 0 },
          uGR: { value: new THREE.Vector4(gr.x, gr.y, gr.w, gr.h) },
          uTopBase: { value: mobile ? 0.26 : 0.217 }, uBotBase: { value: mobile ? 0.6 : 0.659 }, uDistMul: { value: mobile ? 1.6 : 1 },
          uTex: { value: null }, uLoaded: { value: 0 }, uImgAspect: { value: 0.68 }, uRev: { value: 0 },
          uSeed: { value: i * 1.37 + 0.23 }, uHover: { value: 0 }, uAlpha: { value: 1 },
        },
        vertexShader: CARD_VERTEX, fragmentShader: CARD_FRAGMENT, transparent: true, depthTest: false, depthWrite: false,
      });
      const mesh = new THREE.Mesh(cardGeo, mat);
      mesh.frustumCulled = false;
      scene.add(mesh);
      const x0 = wrapX(i * PITCH - posRef.current, span);
      cards.push({ mesh, mat, idx, xNorm: x0, hover: 0, scale: 1, alpha: 1, rev: reduced ? 1 : 0, revStart: 0, revActive: false, wasVisible: Math.abs(x0) < 0.62, introDone: reduced, grid: gr });
    }

    list.forEach((it, idx) => {
      loader.load(sizedUrl(it.image, 800), (tex) => {
        tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
        textures[idx] = tex;
        const img = tex.image as { width?: number; height?: number } | undefined;
        if (img?.width && img?.height) aspects[idx] = img.width / img.height;
        for (const c of cards) if (c.idx === idx) { c.mat.uniforms.uTex.value = tex; c.mat.uniforms.uLoaded.value = 1; c.mat.uniforms.uImgAspect.value = aspects[idx]; }
      }, undefined, () => { /* e.g. host without CORS: card stays dark; detail view still shows the <img> */ });
    });

    pickWinnersRef.current = () => {
      for (let e = 0; e < n; e++) {
        let best = e, bestD = Infinity;
        for (let k = 0; k < copies; k++) {
          const m = k * n + e;
          const d = Math.abs(wrapX(m * PITCH - posRef.current, span));
          if (d < bestD) { bestD = d; best = m; }
        }
        winners[e] = best;
      }
    };
    pickWinnersRef.current();
    revealGridRef.current = () => {
      if (reduced) return;
      const now = performance.now();
      for (const c of cards) { c.introDone = true; c.rev = 0; c.revStart = now + Math.random() * 120; c.revActive = true; }
    };

    let gridProg = 0, hovered = -1, scramble = 0;
    let dragging = false, dragX = 0, dragY = 0, dragTarget = 0, dragMoved = 0;
    let inView = false, running = false, introStart = -1, raf = 0, lastTime = performance.now();

    const local = (cx: number, cy: number) => { const r = canvas.getBoundingClientRect(); return { x: cx - r.left, y: cy - r.top, inside: cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom }; };
    const pick = (x: number, y: number) => {
      for (let i = 0; i < cards.length; i++) {
        const c = cards[i];
        if (c.alpha < 0.25) continue;
        const tl = cardPt(c.xNorm, 0, 1, c.scale, gridProg, c.grid, W, H);
        const tr = cardPt(c.xNorm, 1, 1, c.scale, gridProg, c.grid, W, H);
        const bl = cardPt(c.xNorm, 0, 0, c.scale, gridProg, c.grid, W, H);
        if (x < tl.x || x > tr.x) continue;
        const u = (x - tl.x) / Math.max(1, tr.x - tl.x);
        if (y >= tl.y + (tr.y - tl.y) * u && y <= bl.y) return i;
      }
      return -1;
    };

    const resize = () => {
      W = Math.max(1, stage.clientWidth); H = Math.max(1, stage.clientHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
      res.set(W, H);
      const mob = W < 760;
      for (const c of cards) {
        c.grid = getGridRect(c.idx, n, W, H);
        c.mat.uniforms.uGR.value.set(c.grid.x, c.grid.y, c.grid.w, c.grid.h);
        c.mat.uniforms.uTopBase.value = mob ? 0.26 : 0.217; c.mat.uniforms.uBotBase.value = mob ? 0.6 : 0.659; c.mat.uniforms.uDistMul.value = mob ? 1.6 : 1;
      }
    };

    // Vertical wheel scrolls the PAGE; only horizontal wheel / shift+wheel moves the carousel.
    const onWheel = (e: WheelEvent) => {
      if (detailOpenRef.current || gridModeRef.current) return;
      const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (!horizontal && !e.shiftKey) return;
      e.preventDefault();
      targetRef.current += (horizontal ? e.deltaX : e.deltaY) * 0.00042 * (W < 760 ? 2 : 1);
    };
    const onDown = (e: PointerEvent) => {
      if (detailOpenRef.current) return;
      dragging = true; dragX = e.clientX; dragY = e.clientY; dragTarget = targetRef.current; dragMoved = 0;
    };
    const onMove = (e: PointerEvent) => {
      if (detailOpenRef.current) { hovered = -1; return; }
      const p = local(e.clientX, e.clientY);
      if (dragging && !gridModeRef.current) {
        dragMoved = Math.max(dragMoved, Math.hypot(e.clientX - dragX, e.clientY - dragY));
        targetRef.current = dragTarget - ((e.clientX - dragX) / W) * 1.1;
      }
      hovered = p.inside || dragging ? pick(p.x, p.y) : -1;
      canvas.style.cursor = hovered !== -1 ? "pointer" : dragging ? "grabbing" : "grab";
    };
    const onUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      if (detailOpenRef.current || dragMoved >= 6) return;
      const p = local(e.clientX, e.clientY);
      const hit = pick(p.x, p.y);
      if (hit !== -1) openDetail(cards[hit].idx);
    };
    const onLeave = () => { dragging = false; hovered = -1; };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && detailOpenRef.current) { closeDetail(); return; }
      if (detailOpenRef.current || gridModeRef.current) return;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); step(1); }
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); step(-1); }
    };
    const onEscape = (e: KeyboardEvent) => { if (e.key === "Escape" && detailOpenRef.current) closeDetail(); };
    const onContextLost = (e: Event) => { e.preventDefault(); setWebglFailed(true); };

    const ro = new ResizeObserver(resize);
    ro.observe(stage);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("keydown", onEscape);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointerleave", onLeave);
    stage.addEventListener("keydown", onKey);
    canvas.addEventListener("webglcontextlost", onContextLost);

    const tick = () => {
      if (!inView) { running = false; return; }
      const now = performance.now(); // same clock as the click-time reveal start
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const elapsed = introStart < 0 ? 0 : (now - introStart) / 1000;

      const ease = reduced ? 1 : 1 - Math.pow(1 - 0.12, dt * 30);
      posRef.current += (targetRef.current - posRef.current) * ease;
      gridProg += ((gridModeRef.current ? 1 : 0) - gridProg) * (reduced ? 1 : 1 - Math.pow(0.88, dt * 60));

      let bestMesh = 0, bestAbs = Infinity;
      for (let i = 0; i < cards.length; i++) {
        const c = cards[i];
        const x = wrapX(i * PITCH - posRef.current, span);
        c.xNorm = x;
        const absX = Math.abs(x);
        if (absX < bestAbs) { bestAbs = absX; bestMesh = i; }

        c.hover += ((hovered === i ? 1 : 0) - c.hover) * Math.min(1, dt * 14);
        c.scale = 1 + 0.015 * c.hover;
        const isWinner = winners[c.idx] === i;
        const targetAlpha = gridModeRef.current ? (isWinner ? 1 : 0) : isWinner ? 1 : 1 - gridProg;
        c.alpha += (targetAlpha - c.alpha) * (reduced ? 1 : Math.min(1, dt * 12));

        const visible = absX < 0.62;
        if (!c.introDone) {
          if (visible) {
            c.rev = Math.max(0, Math.min(1, (elapsed - 0.2 - absX * 0.8) / 0.9));
            if (c.rev >= 1) { c.introDone = true; c.wasVisible = true; }
          } else { c.introDone = true; c.wasVisible = false; c.rev = 0; }
        } else if (reduced) {
          c.rev = 1;
        } else {
          if (visible && !c.wasVisible) { c.wasVisible = true; c.rev = 0; c.revStart = now + Math.random() * 120; c.revActive = true; }
          else if (!visible && c.wasVisible && !gridModeRef.current) { c.wasVisible = false; c.revActive = false; c.rev = 0; }
          if (c.revActive) {
            const p = (now - c.revStart) / 750;
            if (p >= 1) { c.rev = 1; c.revActive = false; } else c.rev = p > 0 ? p : 0;
          }
        }

        const u = c.mat.uniforms;
        u.uX.value = x; u.uS.value = c.scale; u.uGrid.value = gridProg; u.uRev.value = c.rev; u.uHover.value = c.hover; u.uAlpha.value = c.alpha;

        const el = labelRefs.current[i];
        if (el) {
          const tl = cardPt(x, 0, 1, c.scale, gridProg, c.grid, W, H);
          const tr = cardPt(x, 1, 1, c.scale, gridProg, c.grid, W, H);
          if (tr.x > -80 && tl.x < W + 80 && c.alpha > 0.04) {
            const angle = (Math.atan2(tr.y - tl.y, tr.x - tl.x) * 180) / Math.PI;
            el.style.transform = `translate3d(${(tl.x + 2).toFixed(2)}px, ${(tl.y - 0.006 * H).toFixed(2)}px, 0) translateY(-100%) rotate(${angle.toFixed(3)}deg)`;
            el.style.maxWidth = `${Math.max(0, tr.x - tl.x - 4).toFixed(1)}px`;
            el.style.opacity = String(c.alpha);
          } else el.style.opacity = "0";
        }
      }

      const centerIdx = cards[bestMesh].idx;

      const delta = Math.abs(targetRef.current - posRef.current);
      if (titleRef.current) {
        if (delta > 0.004 && !reduced) { if (scramble % 3 === 0) titleRef.current.textContent = randomCode(); scramble++; }
        else { titleRef.current.textContent = list[centerIdx].label; scramble = 0; }
      }

      renderer.clear();
      renderer.render(scene, cam);
      raf = requestAnimationFrame(tick);
    };

    // Only render while on screen (saves GPU); the pixel-reveal intro plays when it first scrolls into view.
    const io = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      if (inView && !running) {
        if (introStart < 0) introStart = performance.now();
        lastTime = performance.now();
        running = true;
        raf = requestAnimationFrame(tick);
      }
    }, { threshold: 0.12 });
    io.observe(stage);

    return () => {
      inView = false;
      cancelAnimationFrame(raf);
      io.disconnect(); ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("keydown", onEscape);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerleave", onLeave);
      stage.removeEventListener("keydown", onKey);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      for (const c of cards) c.mat.dispose();
      for (const t of textures) t?.dispose();
      cardGeo.dispose(); renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  if (webglFailed) return <StaticGallery items={items} />;

  const current = detail !== null ? items[detail] : null;
  return (
    <div className={`gallery${gridMode ? " is-grid" : ""}`}>
      <div className="gallery-bar">
        <div className="gallery-actions">
          <button type="button" className="ui-link" onClick={() => step(-1)} disabled={gridMode} aria-label="Previous">←</button>
          <button type="button" className="ui-link" onClick={() => step(1)} disabled={gridMode} aria-label="Next">→</button>
          <button type="button" className="ui-link" onClick={toggleGrid} aria-pressed={gridMode}>LIST / GRID</button>
        </div>
      </div>

      <div ref={stageRef} className="gallery-stage" tabIndex={0} role="group" aria-roledescription="carousel" aria-label={`${label} gallery. Use the arrow keys to browse, or drag.`}>
        <canvas ref={canvasRef} className="gallery-canvas" aria-hidden="true" />
        <div className="gallery-labels" aria-hidden="true">
          {Array.from({ length: total }, (_, i) => (
            <div key={i} ref={(el) => { labelRefs.current[i] = el; }} className="card-label" style={{ opacity: 0 }}>{items[i % n].label}</div>
          ))}
        </div>
        <div ref={titleRef} className="gallery-title" aria-hidden="true">{items[0].label}</div>

        <div className={`gallery-detail${detailOpen ? " is-open" : ""}`} role="dialog" aria-modal="true" aria-hidden={!detailOpen} aria-label={current?.label ?? "Detail"} onClick={(e) => { if (e.target === e.currentTarget) closeDetail(); }}>
          <button ref={closeRef} type="button" className="ui-link gallery-close" onClick={closeDetail} tabIndex={detailOpen ? 0 : -1}>CLOSE ✕</button>
          <div className="gallery-detail-media">
            {current && !detailImgError && <img src={sizedUrl(current.image, 1100)} alt={current.label} onError={() => setDetailImgError(true)} />}
            {current && detailImgError && <div className="img-fallback">{current.label}</div>}
            <div className="gallery-blocks" aria-hidden="true">{blocksHidden.map((h, i) => <div key={i} style={{ opacity: h ? 0 : 1 }} />)}</div>
          </div>
          {current && detail !== null && (
            <div className="gallery-detail-meta">
              <span className="eyebrow">{current.kicker ?? `${pad(detail + 1)} / ${pad(n)}`}</span>
              <h3>{current.label}</h3>
              {current.description && <p>{current.description}</p>}
              {current.href && <a className="text-link" href={current.href} target="_blank" rel="noopener noreferrer">Follow ↗</a>}
            </div>
          )}
        </div>
      </div>

      <ul className="sr-only">
        {items.map((it) => <li key={it.id}>{it.kicker ? `${it.kicker}: ` : ""}{it.label}. {it.description}</li>)}
      </ul>
    </div>
  );
}
