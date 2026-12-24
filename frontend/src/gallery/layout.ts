export const CARD_W_RATIO = 0.174;
export const GAP_RATIO = 0.0046;
export const PITCH = CARD_W_RATIO + GAP_RATIO;
export const SCRAMBLE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

export interface GridRect { x: number; y: number; w: number; h: number }

/** How many times the item list is repeated around the ring so it always looks full. */
export const copiesFor = (n: number) => Math.max(2, Math.ceil(10 / Math.max(1, n)));

/** Resize Cloudinary uploads for textures; other URLs (and URLs that already carry a transformation) pass through. */
export function sizedUrl(url: string, w: number, quality = "q_auto"): string {
  const m = url.match(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/);
  if (!m || /^[a-z]{1,3}_[^/]+\//.test(m[2])) return url;
  return `${m[1]}w_${w},c_limit,f_auto,${quality}/${m[2]}`;
}

export function randomCode(): string {
  const pick = () => SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
  const a = 2 + Math.floor(Math.random() * 2);
  const b = 3 + Math.floor(Math.random() * 2);
  return Array.from({ length: a }, pick).join("") + " " + Array.from({ length: b }, pick).join("");
}

export function wrapX(val: number, span: number): number {
  let r = ((val % span) + span) % span;
  if (r > span * 0.5) r -= span;
  return r;
}

export function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Grid-mode cell for item i of n; adapts to any item count and fits inside the stage. */
export function getGridRect(i: number, n: number, W: number, H: number): GridRect {
  const cols = W < 760 ? Math.min(3, n) : Math.min(5, n);
  const rows = Math.ceil(n / cols);
  const gap = 0.02 * W;
  const maxW = (0.86 * W - (cols - 1) * gap) / cols;
  const maxByH = (((0.74 * H - (rows - 1) * gap) / rows) * 0.68);
  const w = Math.max(24, Math.min(maxW, maxByH, 0.16 * W));
  const h = w / 0.68;
  const col = i % cols;
  const row = Math.floor(i / cols);
  return { x: 0.5 * W + (col - (cols - 1) / 2) * (w + gap), y: 0.46 * H + (row - (rows - 1) / 2) * (h + gap), w, h };
}

/** CPU twin of the vertex shader: where a point (u,v) of a card lands on screen (for hit-testing and labels). */
export function cardPt(xNorm: number, u: number, v: number, scale: number, gridProg: number, gr: GridRect, W: number, H: number) {
  const mobile = W < 760;
  const topBase = mobile ? 0.26 : 0.217;
  const botBase = mobile ? 0.6 : 0.659;
  const distMul = mobile ? 1.6 : 1.0;
  const cardW = CARD_W_RATIO * W;
  const cx = (0.5 + xNorm) * W;
  const sx = cx + (u - 0.5) * cardW * scale;
  const dxn = (sx - 0.5 * W) / W;
  const topY = H * (topBase - 0.03 * smoothstep(0.3, 0.45, Math.abs(dxn) * distMul));
  const botY = H * (botBase - 0.135 * smoothstep(0.12, 0.39, Math.abs(xNorm) * distMul));
  const cy = 0.5 * (topY + botY);
  const sy = cy + (0.5 - v) * (botY - topY) * scale;
  const gx = gr.x + (u - 0.5) * gr.w * scale;
  const gy = gr.y + (0.5 - v) * gr.h * scale;
  return { x: sx + (gx - sx) * gridProg, y: sy + (gy - sy) * gridProg };
}
