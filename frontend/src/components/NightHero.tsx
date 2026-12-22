import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { animate, domAnimation, LazyMotion, m, MotionConfig, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";

/**
 * NightHero — the home-page opening, in the site's black and gold.
 * A gold line draws across the screen and erases left to right as the letters of JIVE form; the wordmark then
 * flies into the header. The night scene behind the headline sways on its own: a moon whose eyes follow the cursor,
 * a swinging disco ball, twinkling stars, light beams and leaf silhouettes on gold hills.
 * The intro plays once per browser session; reduced motion shows the finished page straight away.
 */

const EASE = [0.22, 1, 0.36, 1] as const;
const T = { line: [0.3, 0.9], erase: [1.2, 1.5], move: [3.2, 1.2], done: 4.6, content: 4.4 } as const;
const LETTER_AT = [0.2, 0.42, 0.64, 0.86];
const SEEN = "jive-intro-seen";

const sway = (amp: number, seed: number) => ({
  animate: { rotate: [-amp, amp, -amp] },
  transition: { duration: 2.4 + (seed % 5) * 0.5, repeat: Infinity, ease: "easeInOut" as const, delay: (seed % 4) * 0.3 },
});
const base = (x: number, y: number): CSSProperties => ({ transformBox: "view-box", transformOrigin: `${x}px ${y}px` });

const STARS = [[120, 90], [260, 60], [430, 130], [610, 70], [760, 150], [900, 60], [1010, 120], [1290, 90], [1370, 200], [60, 220], [540, 210], [1120, 230]];

function Leaf({ x, y, a, len, seed }: { x: number; y: number; a: number; len: number; seed: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${a})`}>
      <m.g {...sway(3, seed)} style={{ transformBox: "fill-box", transformOrigin: "50% 100%" }}>
        <path d={`M0 0 C ${len * 0.22} ${-len * 0.25} ${len * 0.18} ${-len * 0.8} 0 ${-len} C ${-len * 0.18} ${-len * 0.8} ${-len * 0.22} ${-len * 0.25} 0 0 Z`} fill={seed % 2 ? "#17110a" : "#0d0a06"} />
        <path d={`M0 0 L0 ${-len * 0.9}`} stroke="#3a2d14" strokeWidth="1.6" />
      </m.g>
    </g>
  );
}

function Scene({ eyesX, eyesY }: { eyesX: ReturnType<typeof useSpring>; eyesY: ReturnType<typeof useSpring> }) {
  return (
    <svg className="nh-scene" viewBox="0 0 1424 800" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <radialGradient id="nh-moon" cx="38%" cy="32%" r="75%"><stop offset="0" stopColor="#f6e9bf" /><stop offset=".6" stopColor="#d5be82" /><stop offset="1" stopColor="#a8924f" /></radialGradient>
        <linearGradient id="nh-beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#eadcb0" stopOpacity=".28" /><stop offset="1" stopColor="#eadcb0" stopOpacity="0" /></linearGradient>
        <radialGradient id="nh-ball" cx="35%" cy="30%" r="80%"><stop offset="0" stopColor="#fff6d8" /><stop offset=".5" stopColor="#bda56c" /><stop offset="1" stopColor="#4a3d1c" /></radialGradient>
      </defs>

      {STARS.map(([x, y], i) => (
        <m.path key={i} d="M0 -8 L2 -2 L8 0 L2 2 L0 8 L-2 2 L-8 0 L-2 -2 Z" fill="#eadcb0" transform={`translate(${x} ${y})`}
          animate={{ opacity: [0.15, 0.9, 0.15], scale: [0.7, 1.15, 0.7] }} transition={{ duration: 2.2 + (i % 4) * 0.7, repeat: Infinity, delay: (i % 5) * 0.4 }}
          style={{ transformBox: "fill-box", transformOrigin: "center" }} />
      ))}

      {/* disco ball on a string, swinging; hover swings it harder */}
      <m.g animate={{ rotate: [-5, 5, -5] }} transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut" }} whileHover={{ rotate: [-14, 14, -8, 6, 0], transition: { duration: 1.6 } }} style={base(1180, 0)}>
        <line x1="1180" y1="0" x2="1180" y2="236" stroke="#bda56c" strokeWidth="2" />
        <polygon points="1180,300 1010,780 1350,780" fill="url(#nh-beam)" opacity=".55" />
        <circle cx="1180" cy="292" r="58" fill="url(#nh-ball)" />
        <g stroke="#2a2010" strokeWidth="1.4" opacity=".55" fill="none">
          <ellipse cx="1180" cy="292" rx="58" ry="20" /><ellipse cx="1180" cy="292" rx="58" ry="40" /><ellipse cx="1180" cy="292" rx="22" ry="58" /><ellipse cx="1180" cy="292" rx="44" ry="58" /><line x1="1122" y1="292" x2="1238" y2="292" />
        </g>
        <m.circle cx="1160" cy="270" r="4" fill="#fff" animate={{ opacity: [0.2, 1, 0.2] }} transition={{ duration: 1.4, repeat: Infinity }} />
      </m.g>

      {/* moon with eyes that follow the cursor */}
      <m.g whileHover={{ scale: 1.08 }} transition={{ duration: 0.4, ease: EASE }} style={base(236, 310)}>
        <circle cx="236" cy="310" r="104" fill="url(#nh-moon)" />
        <path d="M160 270 C 190 232, 250 222, 292 240 C 240 250, 196 262, 160 270 Z" fill="#fff4d0" opacity=".45" />
        <circle cx="290" cy="360" r="16" fill="#a8924f" opacity=".5" /><circle cx="196" cy="378" r="10" fill="#a8924f" opacity=".5" />
        <m.g fill="#120d05" style={{ x: eyesX, y: eyesY }}>
          <ellipse cx="208" cy="304" rx="8" ry="16" /><ellipse cx="258" cy="304" rx="8" ry="16" />
        </m.g>
      </m.g>

      {/* hills, back to front */}
      <path d="M-100 800 L-100 640 C 120 580 300 600 470 640 C 640 676 800 560 980 560 C 1160 560 1300 620 1520 600 L1520 800 Z" fill="#1c150a" />
      <path d="M-100 800 L-100 700 C 140 660 330 690 520 706 C 720 722 900 650 1100 664 C 1260 676 1380 700 1520 690 L1520 800 Z" fill="#2c2210" />
      <path d="M300 690 C 380 668 470 668 540 690 C 480 704 380 706 300 690 Z M960 676 C 1040 654 1130 656 1200 680 C 1130 694 1030 696 960 676 Z" fill="#bda56c" opacity=".35" />
      <path d="M-100 800 L-100 750 C 160 730 360 760 600 758 C 860 756 1080 730 1520 752 L1520 800 Z" fill="#0b0805" />
      <Leaf x={80} y={790} a={-14} len={170} seed={1} /><Leaf x={130} y={790} a={14} len={130} seed={2} /><Leaf x={40} y={790} a={-36} len={110} seed={3} />
      <Leaf x={1330} y={790} a={16} len={180} seed={4} /><Leaf x={1384} y={790} a={-12} len={140} seed={5} /><Leaf x={1290} y={790} a={40} len={110} seed={6} />
      <Leaf x={700} y={760} a={-8} len={90} seed={7} /><Leaf x={730} y={760} a={12} len={70} seed={8} />
    </svg>
  );
}

export function NightHero() {
  const reduceSystem = useReducedMotion();
  const reduce = !!reduceSystem;
  const [intro, setIntro] = useState(() => typeof window !== "undefined" && !reduceSystem && !sessionStorage.getItem(SEEN));
  const [target, setTarget] = useState<DOMRect | null>(null);
  const rootRef = useRef<HTMLElement>(null);
  const flyRef = useRef<HTMLDivElement>(null);

  // The moon's eyes follow the cursor, normalised across the hero.
  const nx = useMotionValue(0);
  const ny = useMotionValue(0);
  const eyesX = useSpring(useTransform(nx, (v) => v * 8), { stiffness: 170, damping: 26, mass: 0.6 });
  const eyesY = useSpring(useTransform(ny, (v) => v * 5), { stiffness: 170, damping: 26, mass: 0.6 });

  useEffect(() => {
    const root = rootRef.current;
    if (!root || reduce || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const move = (e: PointerEvent) => {
      const r = root.getBoundingClientRect();
      nx.set(Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1)));
      ny.set(Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1)));
    };
    const leave = () => { nx.set(0); ny.set(0); };
    root.addEventListener("pointermove", move);
    root.addEventListener("pointerleave", leave);
    return () => { root.removeEventListener("pointermove", move); root.removeEventListener("pointerleave", leave); };
  }, [reduce, nx, ny]);

  // Measure the header wordmark, then fly the big wordmark from the screen centre into it.
  useLayoutEffect(() => {
    if (!intro) return;
    const slot = document.querySelector<HTMLElement>(".site-header .wordmark > span");
    const wordmark = document.querySelector<HTMLElement>(".site-header .wordmark");
    if (!slot || !wordmark) { setIntro(false); return; }
    wordmark.style.opacity = "0";
    setTarget(slot.getBoundingClientRect());
    const restore = () => { wordmark.style.opacity = ""; };
    const timer = window.setTimeout(() => { restore(); sessionStorage.setItem(SEEN, "1"); setIntro(false); }, T.done * 1000);
    return () => { window.clearTimeout(timer); restore(); };
  }, [intro]);

  useLayoutEffect(() => {
    const el = flyRef.current;
    if (!intro || !el || !target) return;
    const big = window.innerWidth < 768 ? 2.2 : 3.2;
    const cx = target.left + target.width / 2;
    const cy = target.top + target.height / 2;
    const from = `translate(${window.innerWidth / 2 - cx}px, ${window.innerHeight / 2 - cy}px) scale(${big})`;
    el.style.transform = from;
    const move = animate(el, { transform: [from, "translate(0px, 0px) scale(1)"] }, { delay: T.move[0], duration: T.move[1], ease: EASE });
    return () => move.stop();
  }, [intro, target]);

  const delay = intro ? T.content : 0;
  const enter = (extra = 0) => ({ "--nh-delay": `${delay + extra}s` }) as CSSProperties;

  return (
    <MotionConfig reducedMotion={reduce ? "always" : "user"}>
      <LazyMotion features={domAnimation}>
        <style>{CSS}</style>
        <section ref={rootRef} className="nh-hero" aria-labelledby="hero-title">
          <Scene eyesX={eyesX} eyesY={eyesY} />
          <div className="nh-copy">
            <h1 id="hero-title" className="nh-enter nh-head" style={enter()}>JIVE<span className="nh-reg">®</span><br /><span className="nh-sub">Experiences</span></h1>
            <div className="nh-actions nh-enter" style={enter(0.25)}>
              <a href="#events" className="nh-btn">Discover the events <span aria-hidden="true">↓</span></a>
              <a href="#about" className="nh-link">About JIVE</a>
            </div>
          </div>

          {intro && target && (
            <div className="nh-intro" aria-hidden="true">
              <svg className="nh-line" viewBox="0 0 600 137">
                <m.path d="M-14 98 C 20 98, 44 44, 82 42 C 122 40, 136 90, 98 98 C 66 104, 58 66, 112 62 C 190 56, 250 106, 330 92 C 400 80, 430 58, 500 66 C 556 72, 588 96, 616 92" fill="none" stroke="#d5be82" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"
                  initial={{ pathLength: 0, pathOffset: 0, opacity: 0 }}
                  animate={{ pathLength: [0, 1, 1, 0], pathOffset: [0, 0, 0, 1], opacity: [0, 1, 1, 0] }}
                  transition={{ duration: T.erase[0] + T.erase[1] - T.line[0], delay: T.line[0], times: [0, T.line[1] / (T.erase[0] + T.erase[1] - T.line[0]), (T.erase[0] - T.line[0]) / (T.erase[0] + T.erase[1] - T.line[0]), 1], ease: ["easeOut", "linear", "linear"] }} />
              </svg>
              <div ref={flyRef} className="wordmark nh-fly" style={{ left: target.left, top: target.top }}>
                <span>
                  {["J", "I", "V", "E"].map((c, i) => (
                    <m.span key={c} style={{ display: "inline-block" }} initial={{ opacity: 0, y: 4, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ delay: T.erase[0] + LETTER_AT[i] * T.erase[1], duration: 0.5, ease: EASE }}>{c}</m.span>
                  ))}
                  <span className="brand-dot">®</span>
                </span>
              </div>
            </div>
          )}
        </section>
      </LazyMotion>
    </MotionConfig>
  );
}

const CSS = `
.nh-hero { position: relative; isolation: isolate; overflow: hidden; background: radial-gradient(120% 90% at 50% 0%, #15100a 0%, #000 70%); min-height: 560px; height: calc(100svh - 92px); display: flex; align-items: center; justify-content: center; }
.nh-scene { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 0; }
.nh-scene * { pointer-events: visiblePainted; }
.nh-copy { position: relative; z-index: 1; text-align: center; padding: 0 20px 6svh; pointer-events: none; }
.nh-copy a { pointer-events: auto; }
.nh-head { margin: 0; font: 400 clamp(5rem, 17vw, 15rem)/.86 var(--film-display); letter-spacing: -.06em; color: var(--gold-1); text-shadow: 0 6px 40px #000c; }
.nh-reg { font-size: .16em; vertical-align: top; margin-left: .15em; letter-spacing: 0; }
.nh-sub { display: block; margin-top: .12em; font-size: .2em; letter-spacing: .38em; text-transform: uppercase; color: var(--gold-3); text-indent: .38em; }
.nh-actions { display: flex; flex-wrap: wrap; gap: 14px 32px; justify-content: center; align-items: center; margin-top: clamp(24px, 5svh, 48px); }
.nh-btn { display: inline-flex; align-items: center; gap: 12px; padding: 14px 28px; border-radius: 999px; background: var(--gold-2); color: #0b0805; font-size: .82rem; letter-spacing: .08em; text-transform: uppercase; transition: transform .3s cubic-bezier(.22,1,.36,1), box-shadow .3s, background-color .25s; }
.nh-btn:hover, .nh-btn:focus-visible { transform: translateY(-2px); background: var(--gold-1); box-shadow: 0 14px 30px -14px #d5be82aa; }
.nh-link { font-size: .78rem; letter-spacing: .1em; text-transform: uppercase; color: var(--gold-2); border-bottom: 1px solid var(--gold-3); padding-bottom: 4px; }
.nh-enter { animation: nh-in .75s cubic-bezier(.22,1,.36,1) var(--nh-delay, 0s) backwards; }
@keyframes nh-in { from { opacity: 0; translate: 0 18px; } }
.nh-intro { position: fixed; inset: 0; z-index: 60; background: #000; pointer-events: none; animation: nh-fade .6s ease 3.9s forwards; }
@keyframes nh-fade { to { opacity: 0; } }
.nh-line { position: absolute; left: 50%; top: 50%; width: min(78vw, 640px); translate: -50% -50%; overflow: visible; }
.nh-fly { position: fixed; transform-origin: center; will-change: transform; z-index: 61; }
.nh-fly > span { display: block; }
@media (max-width: 600px) { .nh-hero { height: calc(100svh - 80px); } }
@media (prefers-reduced-motion: reduce) { .nh-enter, .nh-intro { animation: none; } }
`;
