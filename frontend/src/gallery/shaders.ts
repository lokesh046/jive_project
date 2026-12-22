import { CARD_W_RATIO } from "./layout";

export const CARD_VERTEX = `
  uniform float uX; uniform vec2 uRes; uniform float uS; uniform float uGrid; uniform vec4 uGR;
  uniform float uTopBase; uniform float uBotBase; uniform float uDistMul;
  varying vec2 vUv; varying vec2 vSize;
  void main() {
    float cardW = ${CARD_W_RATIO.toFixed(4)} * uRes.x;
    float cx = (0.5 + uX) * uRes.x;
    float sx = cx + (uv.x - 0.5) * cardW * uS;
    float dxn = (sx - 0.5 * uRes.x) / uRes.x;
    float topY = uRes.y * (uTopBase - 0.03 * smoothstep(0.30, 0.45, abs(dxn) * uDistMul));
    float botY = uRes.y * (uBotBase - 0.135 * smoothstep(0.12, 0.39, abs(uX) * uDistMul));
    float cy = 0.5 * (topY + botY);
    float cardH = (botY - topY) * uS;
    float sy = cy + (0.5 - uv.y) * cardH;
    float gx = uGR.x + (uv.x - 0.5) * uGR.z * uS;
    float gy = uGR.y + (0.5 - uv.y) * uGR.w * uS;
    float px = mix(sx, gx, uGrid);
    float py = mix(sy, gy, uGrid);
    vUv = uv;
    vSize = vec2(mix(cardW, uGR.z, uGrid) * uS, mix(botY - topY, uGR.w, uGrid) * uS);
    gl_Position = vec4((px / uRes.x) * 2.0 - 1.0, 1.0 - (py / uRes.y) * 2.0, 0.0, 1.0);
  }
`;

export const CARD_FRAGMENT = `
  uniform sampler2D uTex; uniform float uLoaded; uniform float uImgAspect; uniform float uRev;
  uniform float uSeed; uniform float uHover; uniform float uAlpha;
  varying vec2 vUv; varying vec2 vSize;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  vec2 coverUv(vec2 uv, float cardAsp, float imgAsp) {
    if (imgAsp <= 0.0) return uv;
    if (cardAsp > imgAsp) { float sc = imgAsp / cardAsp; return vec2(uv.x, (uv.y - 0.5) * sc + 0.5); }
    float sc = cardAsp / imgAsp; return vec2((uv.x - 0.5) * sc + 0.5, uv.y);
  }
  void main() {
    vec2 p = (vUv - 0.5) * vSize;
    vec2 halfSize = 0.5 * vSize;
    float r = 0.048 * vSize.x;
    vec2 q = abs(p) - (halfSize - r);
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
    float alpha = (1.0 - smoothstep(-0.8, 0.8, d)) * uAlpha;
    if (alpha <= 0.001) discard;
    float cardAsp = vSize.x / max(vSize.y, 1.0);
    vec2 sampleUv = coverUv(vUv, cardAsp, uImgAspect);
    vec2 grid = vec2(5.0, 7.0);
    vec2 cell = floor(clamp(vUv, 0.0, 0.999) * grid);
    vec2 cellCenterUv = coverUv((cell + 0.5) / grid, cardAsp, uImgAspect);
    vec3 texCol = uLoaded > 0.5 ? texture2D(uTex, sampleUv).rgb : vec3(0.05);
    vec3 cellCol = uLoaded > 0.5 ? texture2D(uTex, cellCenterUv).rgb : vec3(0.05);
    float thresh = hash(cell + uSeed) * 0.92 + 0.04;
    vec3 col;
    if (thresh > uRev) {
      col = vec3(0.043, 0.04, 0.03);
    } else {
      float distOpen = uRev - thresh;
      float pixMask = step(distOpen, 0.12) * (1.0 - smoothstep(0.88, 1.0, uRev));
      vec3 pixCol = mix(texCol, cellCol * 0.8, 0.85);
      col = mix(texCol, pixCol, pixMask);
    }
    col *= 1.0 + 0.08 * uHover;
    gl_FragColor = vec4(col, alpha);
  }
`;
