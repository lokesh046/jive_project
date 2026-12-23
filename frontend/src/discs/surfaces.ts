import * as THREE from "three";
import type { DisplayObject } from "../types";

/** Tangential reflection and fine concentric grooves on the reflective CD surface. */
export function discSurfaces(size = 512) {
  const tangents = new Uint8Array(size * size * 4);
  const grooves = new Uint8Array(size * size * 4);
  const film = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x + .5) / size * 2 - 1, dy = (y + .5) / size * 2 - 1;
    const radius = Math.max(.001, Math.hypot(dx, dy));
    const angle = Math.atan2(dy, dx);
    const i = (y * size + x) * 4;
    tangents[i] = Math.round((-.5 * dy / radius + .5) * 255);
    tangents[i + 1] = Math.round((.5 * dx / radius + .5) * 255);
    tangents[i + 2] = 230; tangents[i + 3] = 255;
    const detail = Math.round(165 + Math.sin(radius * 1800) * 18 + Math.sin(radius * 730) * 8);
    grooves[i] = grooves[i + 1] = grooves[i + 2] = detail; grooves[i + 3] = 255;
    const thickness = Math.round(120 + 90 * Math.sin(angle * 2 + radius * 3));
    film[i] = film[i + 1] = film[i + 2] = thickness; film[i + 3] = 255;
  }
  const make = (data: Uint8Array) => {
    const texture = new THREE.DataTexture(data, size, size);
    texture.needsUpdate = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
    return texture;
  };
  return { tangents: make(tangents), grooves: make(grooves), film: make(film) };
}

/** Print the uploaded artwork and restrained catalogue lettering onto a high-resolution disc label. */
export function discLabel(image: HTMLImageElement, index: number, size = 2048, kind: DisplayObject = "cd") {
  const canvas = document.createElement("canvas");
  const aspect = kind === "cassette" ? 1.68 / .94 : kind === "ticket" ? 1.18 / 1.42 : 1;
  canvas.width = Math.round(size * Math.min(1, aspect));
  canvas.height = Math.round(size / Math.max(1, aspect));
  const ctx = canvas.getContext("2d")!;
  if (kind === "cassette" || kind === "ticket") {
    const scale = Math.max(canvas.width / image.width, canvas.height / image.height);
    const w = image.width * scale, h = image.height * scale;
    ctx.drawImage(image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }
  ctx.scale(size / 2048, size / 2048);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  const ratio = Math.max(2048 / image.width, 2048 / image.height);
  const w = image.width * ratio, h = image.height * ratio;
  ctx.drawImage(image, (2048 - w) / 2, (2048 - h) / 2, w, h);
  const shade = ctx.createRadialGradient(1024, 1024, 760, 1024, 1024, 1024);
  shade.addColorStop(0, "transparent"); shade.addColorStop(1, "rgba(0,0,0,.3)");
  ctx.fillStyle = shade; ctx.fillRect(0, 0, 2048, 2048);
  ctx.fillStyle = "#f8edce"; ctx.font = "28px sans-serif"; ctx.textAlign = "center";
  const text = `JIVE EXPERIENCES  •  SELECTED NIGHTS  •  ${String(index + 1).padStart(2, "0")}  •  `;
  const arc = Math.PI * 1.3;
  [...text].forEach((letter, i) => {
    const angle = -arc / 2 + (i / text.length) * arc;
    ctx.save(); ctx.translate(1024, 1024); ctx.rotate(angle);
    ctx.fillText(letter, 0, -936); ctx.restore();
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true; texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter;
  return texture;
}
