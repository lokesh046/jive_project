import { isLowEnd, maxPixelRatio } from "../lib/device";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { EventItem } from "../types";
import { clampIndex, discPose, ease, releaseIndex, springStep } from "./motion";
import { discSurfaces, discLabel } from "./surfaces";
import { sizedUrl } from "../gallery/layout";
import { addEventObject } from "./eventObjects";

const mobileRendering = maxPixelRatio < 2;
// Preserve artwork detail independently of the cheaper mobile lighting model.
const labelSize = isLowEnd ? 1024 : 2048;

export interface DiscControls { select: (index: number) => void; scrub: (position: number) => void; flip: () => void; open: () => void; destroy: () => void }
interface Options { events: EventItem[]; initial: number; onSelect: (index: number) => void; onOpen: (index: number) => void; onFailure: () => void }

/** Ask Cloudinary for a large, high-quality rendition so the label stays sharp on big discs. */
function artworkUrl(url: string) {
  if (mobileRendering) return sizedUrl(url, labelSize, "q_auto:best");
  return url.includes("res.cloudinary.com") && url.includes("/image/upload/") && !url.includes("w_2048")
    ? url.replace("/image/upload/", "/image/upload/c_limit,w_2560,q_auto:best,e_sharpen:40/")
    : url;
}

export function createDiscScene(host: HTMLElement, options: Options): DiscControls {
  const { events, initial, onSelect, onOpen, onFailure } = options;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, isLowEnd ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; // keeps artwork colours true instead of washing them out
  renderer.toneMappingExposure = 1;
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, .1, 40);
  camera.position.set(0, 0, 7.2);
  const environment = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const reflection = pmrem.fromScene(environment, .04);
  scene.environment = reflection.texture;
  environment.dispose();
  pmrem.dispose();
  scene.add(new THREE.HemisphereLight(0xfff6dd, 0x272732, .8));
  const light = new THREE.DirectionalLight(0xffffff, 1.8);
  light.position.set(3, 5, 6); scene.add(light);
  const rimLight = new THREE.DirectionalLight(0xcbdcff, 1.2);
  rimLight.position.set(-4, 1, -2); scene.add(rimLight);
  const row = new THREE.Group();
  scene.add(row);
  const segments = mobileRendering ? 128 : 256;
  const faceGeometry = new THREE.RingGeometry(.23, 1, segments);
  const hubGeometry = new THREE.RingGeometry(.125, .23, 128);
  const edgeGeometry = new THREE.CylinderGeometry(1, 1, .016, segments, 1, true);
  const holeGeometry = new THREE.CylinderGeometry(.125, .125, .016, 96, 1, true);
  const outerRimGeometry = new THREE.TorusGeometry(.998, .003, 8, segments);
  const hubRimGeometry = new THREE.TorusGeometry(.23, .002, 8, 128);
  const holeRimGeometry = new THREE.TorusGeometry(.129, .003, 8, 96);
  const surfaces = discSurfaces(mobileRendering ? 128 : 512);
  const edge = new THREE.MeshStandardMaterial({ color: 0xd6d2c3, metalness: .95, roughness: .16, side: THREE.DoubleSide });
  const hub = new THREE.MeshPhysicalMaterial({ color: 0xe6e0d4, metalness: .12, roughness: .12, transmission: maxPixelRatio < 2 ? 0 : .8, thickness: .025, ior: 1.48, side: THREE.DoubleSide });
  const back = mobileRendering
    ? new THREE.MeshStandardMaterial({ color: 0xe3e4ea, metalness: .85, roughness: .28, roughnessMap: surfaces.grooves })
    : new THREE.MeshPhysicalMaterial({ color: 0xe3e4ea, metalness: 1, roughness: .28, roughnessMap: surfaces.grooves, bumpMap: surfaces.grooves, bumpScale: .0008, anisotropy: .85, anisotropyMap: surfaces.tangents, clearcoat: .65, iridescence: 1, iridescenceIOR: 1.65, iridescenceThicknessRange: [140, 600], iridescenceThicknessMap: surfaces.film });
  const fallbackCanvas = document.createElement("canvas");
  fallbackCanvas.width = fallbackCanvas.height = 512;
  const ctx = fallbackCanvas.getContext("2d")!;
  ctx.fillStyle = "#202019"; ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = "#d5be82"; ctx.font = "bold 72px Georgia"; ctx.textAlign = "center"; ctx.fillText("JIVE", 256, 155);
  ctx.font = "16px sans-serif"; ctx.fillText("E X P E R I E N C E S", 256, 370);
  const fallback = new THREE.CanvasTexture(fallbackCanvas);
  fallback.colorSpace = THREE.SRGBColorSpace;
  const textures = new Set<THREE.Texture>([fallback, surfaces.tangents, surfaces.grooves, surfaces.film]);
  const loader = new THREE.TextureLoader();
  let disposed = false;
  const discs = events.map((_event, index) => {
    const group = new THREE.Group();
    const spin = new THREE.Group();
    group.add(spin); row.add(group);
    const material = mobileRendering
      ? new THREE.MeshStandardMaterial({ map: fallback, roughness: .62, metalness: .03, envMapIntensity: .16 })
      : new THREE.MeshPhysicalMaterial({ map: fallback, roughness: .62, metalness: .03, clearcoat: .16, clearcoatRoughness: .2, envMapIntensity: .16 });
    if (_event.display_object && _event.display_object !== "cd") {
      addEventObject(spin, _event.display_object, material);
      spin.traverse((object) => { object.userData.index = index; });
      return { group, spin, material, loaded: false, rotation: 0, flip: 0 };
    }
    const front = new THREE.Mesh(faceGeometry, material);
    front.position.z = .009;
    const reverse = new THREE.Mesh(faceGeometry, back);
    reverse.rotation.y = Math.PI; reverse.position.z = -.009;
    const hubMesh = new THREE.Mesh(hubGeometry, hub);
    const edgeMesh = new THREE.Mesh(edgeGeometry, edge); edgeMesh.rotation.x = Math.PI / 2;
    const holeMesh = new THREE.Mesh(holeGeometry, edge); holeMesh.rotation.x = Math.PI / 2;
    const outerRim = new THREE.Mesh(outerRimGeometry, edge);
    const hubRim = new THREE.Mesh(hubRimGeometry, edge);
    const holeRim = new THREE.Mesh(holeRimGeometry, edge);
    outerRim.position.z = hubRim.position.z = holeRim.position.z = .01;
    spin.add(front, reverse, hubMesh, edgeMesh, holeMesh, outerRim, hubRim, holeRim);
    for (const mesh of [front, reverse, hubMesh, edgeMesh, holeMesh, outerRim, hubRim, holeRim]) mesh.userData.index = index;
    return { group, spin, material, loaded: false, rotation: 0, flip: 0 };
  });

  function loadNearby() {
    discs.forEach((disc, index) => {
      if (Math.abs(index - selected) > 5 && disc.material.map !== fallback) {
        const old = disc.material.map;
        if (old) { old.dispose(); textures.delete(old); }
        disc.material.map = fallback; disc.material.needsUpdate = true; disc.loaded = false;
      }
      if (disc.loaded || Math.abs(index - selected) > 3) return;
      disc.loaded = true;
      if (!events[index].image_url) return;
      loader.load(artworkUrl(events[index].image_url), (texture) => {
        if (disposed || Math.abs(index - selected) > 5) { texture.dispose(); disc.loaded = false; return; }
        let artwork: THREE.Texture = texture;
        try {
          artwork = discLabel(texture.image as HTMLImageElement, index, labelSize, events[index].display_object ?? "cd");
          texture.dispose();
        }
        catch {
          texture.colorSpace = THREE.SRGBColorSpace;
          const image = texture.image as HTMLImageElement;
          const ratio = image.width / image.height;
          if (ratio > 1) { texture.repeat.x = 1 / ratio; texture.offset.x = (1 - texture.repeat.x) / 2; }
          else { texture.repeat.y = ratio; texture.offset.y = (1 - ratio) / 2; }
        }
        artwork.anisotropy = Math.min(mobileRendering ? 4 : 16, renderer.capabilities.getMaxAnisotropy());
        textures.add(artwork); disc.material.map = artwork; disc.material.needsUpdate = true; wake();
      }, undefined, () => { /* Keep the JIVE label if remote artwork cannot be loaded. */ });
    });
  }

  let width = 1, height = 1, compact = false;
  let position = initial, target = initial, selected = initial, travelVelocity = 0, gliding = false;
  let frame = 0, lastTime = 0, inView = true;
  let entered = reduced.matches ? 1 : 0;
  let opening = -1, openingStarted = 0, navigationSent = false;
  let hovered = -1, aimX = 0, aimY = 0, leanX = 0, leanY = 0;
  let dragging = false, didDrag = false, pointerId = -1, dragDisc = -1;
  let startX = 0, startY = 0, lastX = 0, lastY = 0, lastPointerTime = 0, velocity = 0;
  let dragTurnX = 0, dragTurnY = 0;
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  function resize() {
    const rect = host.getBoundingClientRect();
    const nextWidth = Math.max(1, Math.round(rect.width));
    const nextHeight = Math.max(1, Math.round(rect.height));
    if (width === nextWidth && height === nextHeight) return;
    width = nextWidth; height = nextHeight;
    compact = width < 580;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    // Fit a prominent disc to both canvas dimensions rather than using a fixed distant camera.
    const fraction = compact ? .72 : .78; // keeps the whole ribbon inside the stage so no disc is cropped at the top
    const visibleHeight = Math.max(2 / fraction, 2 / (camera.aspect * .78));
    camera.position.z = visibleHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    camera.updateProjectionMatrix(); wake();
  }
  function wake() { if (!disposed && inView && !frame) frame = requestAnimationFrame(render); }
  function render(time: number) {
    frame = 0;
    if (disposed) return;
    const dt = Math.min(.05, lastTime ? (time - lastTime) / 1000 : 1 / 60);
    lastTime = time;
    const before = position;
    if (!dragging) {
      if (reduced.matches) { position = target; travelVelocity = 0; }
      else { const step = springStep(position, travelVelocity, target, dt, gliding ? 4.5 : 9); position = clampIndex(step.position, events.length); travelVelocity = position === step.position ? step.velocity : 0; }
    }
    entered = reduced.matches ? 1 : ease(entered, 1, dt, 5);
    leanX = reduced.matches ? 0 : ease(leanX, aimX, dt, 7);
    leanY = reduced.matches ? 0 : ease(leanY, aimY, dt, 7);
    if (!dragging || dragDisc < 0) {
      dragTurnX = ease(dragTurnX, 0, dt, 7);
      dragTurnY = ease(dragTurnY, 0, dt, 7);
    }
    // A small deadband avoids alternating labels at the midpoint of two discs.
    const next = Math.abs(position - selected) > .56 ? clampIndex(Math.round(position), events.length) : selected;
    if (next !== selected) { selected = next; onSelect(next); loadNearby(); }
    if (hovered >= 0 && !dragging && Math.abs(position - before) > .0004) hovered = -1; // discs are moving: no hover ring
    row.position.y = compact ? 0 : .08; // lift the ribbon so the info bar stays clear
    row.rotation.set(compact ? -.18 : -.32, compact ? -.12 : -.32, -.035);
    const flight = opening < 0 ? 0 : reduced.matches ? 1 : Math.min(1, (time - openingStarted) / 720);
    const openEase = flight * flight * flight * (flight * (flight * 6 - 15) + 10);
    if (opening >= 0) { row.rotation.x *= 1 - openEase; row.rotation.y *= 1 - openEase; row.rotation.z *= 1 - openEase; }
    let moving = (Math.abs(target - position) > .0001 || Math.abs(travelVelocity) > .0001) || entered < 1 || opening >= 0;
    discs.forEach((disc, index) => {
      const offset = index - position;
      const pose = discPose(offset, compact);
      disc.group.visible = pose.visible;
      if (!pose.visible) return;
      const active = index === selected;
      const focus = Math.exp(-offset * offset * 3);
      const intro = 1 - entered;
      disc.group.position.set(pose.x + intro * (6.5 + Math.max(0, 3 + offset) * .5), pose.y, pose.z - intro * .8); // sweep in from the right edge
      const flow = Math.max(-.16, Math.min(.16, (position - before) / Math.max(dt, .001) * .025));
      disc.group.rotation.set(leanY * .1 * focus, pose.turn + leanX * .14 * focus - flow, -flow * .3);
      disc.group.scale.setScalar(pose.scale * (.8 + entered * .2));
      disc.rotation = reduced.matches ? disc.flip : ease(disc.rotation, disc.flip, dt, 9);
      disc.spin.rotation.set(active ? dragTurnX : 0, disc.rotation + (active ? dragTurnY : 0), 0);
      moving ||= Math.abs(disc.rotation - disc.flip) > .0001;
      if (opening >= 0) {
        if (index === opening) {
          disc.group.position.z += openEase * .6;
          disc.group.rotation.y *= 1 - openEase;
          disc.group.scale.multiplyScalar(1 + openEase * .08);
        } else {
          disc.group.scale.multiplyScalar(1 - openEase);
          disc.group.position.z -= openEase * 3;
        }
      }
    });
    renderer.render(scene, camera);
    if (flight >= 1 && !navigationSent) {
      navigationSent = true;
      // Capture the final disc frame for the shared-element transition to the detail page.
      const selectedDisc = discs[opening].group;
      selectedDisc.updateWorldMatrix(true, false);
      const center = selectedDisc.getWorldPosition(new THREE.Vector3());
      const scale = selectedDisc.getWorldScale(new THREE.Vector3()).x;
      const edgePoint = center.clone().add(new THREE.Vector3(scale, 0, 0)).project(camera);
      center.project(camera);
      const radius = Math.abs(edgePoint.x - center.x) * width / 2;
      const left = (center.x + 1) * width / 2 - radius;
      const top = (1 - center.y) * height / 2 - radius;
      try {
        const crop = document.createElement("canvas");
        crop.width = crop.height = Math.ceil(radius * 2 * renderer.getPixelRatio());
        const context = crop.getContext("2d")!;
        const ratio = renderer.getPixelRatio();
        context.drawImage(renderer.domElement, left * ratio, top * ratio, radius * 2 * ratio, radius * 2 * ratio, 0, 0, crop.width, crop.height);
        const snapshot = document.createElement("img");
        snapshot.src = crop.toDataURL(); snapshot.alt = "";
        snapshot.dataset.discFlightImage = "true";
        Object.assign(snapshot.style, { position: "absolute", left: `${left}px`, top: `${top}px`, width: `${radius * 2}px`, height: `${radius * 2}px`, pointerEvents: "none" });
        host.appendChild(snapshot);
        void snapshot.decode().catch(() => {}).then(() => {
          if (disposed) return;
          renderer.domElement.style.visibility = "hidden";
          onOpen(opening);
        });
        return;
      } catch { /* Navigation still works if a browser disallows a canvas snapshot. */ }
      onOpen(opening);
    }
    moving ||= !reduced.matches && (Math.abs(aimX - leanX) > .001 || Math.abs(aimY - leanY) > .001 || Math.abs(dragTurnX) + Math.abs(dragTurnY) > .001);
    if (moving && !navigationSent) wake(); else lastTime = 0;
  }
  function pickAt(clientX: number, clientY: number) {
    const rect = host.getBoundingClientRect();
    pointer.set(((clientX - rect.left) / width) * 2 - 1, -((clientY - rect.top) / height) * 2 + 1);
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObjects(row.children, true).find((item) => item.object.parent?.parent?.visible);
    return hit ? Number(hit.object.userData.index) : -1;
  }
  function select(value: number) {
    if (opening >= 0) return;
    target = clampIndex(value, events.length); gliding = false;
    discs.forEach((disc) => { disc.flip = 0; });
    velocity = 0; wake();
  }
  /** Follow a fractional position (page scroll) continuously, without waiting for a whole step. */
  function scrub(value: number) {
    if (opening >= 0 || dragging) return;
    target = clampIndex(value, events.length); gliding = true;
    velocity = 0; wake();
  }
  function flip() {
    if (opening >= 0) return;
    discs[selected].flip = discs[selected].flip === 0 ? Math.PI : 0;
    wake();
  }
  function open() {
    if (opening >= 0) return;
    target = selected; opening = selected; openingStarted = performance.now();
    host.dataset.opening = "true"; wake();
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || !e.isPrimary || opening >= 0) return;
    host.focus({ preventScroll: true });
    pointerId = e.pointerId; dragging = true; didDrag = false; gliding = false;
    startX = lastX = e.clientX; startY = lastY = e.clientY;
    lastPointerTime = performance.now(); velocity = 0; travelVelocity = 0;
    const hit = pickAt(e.clientX, e.clientY);
    dragDisc = hit === selected && e.pointerType === "mouse" ? hit : -1;
    hovered = hit; // touching a disc lights its ring too
    wake();
    host.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    const rect = host.getBoundingClientRect();
    aimX = ((e.clientX - rect.left) / width - .5) * 2;
    aimY = ((e.clientY - rect.top) / height - .5) * 2;
    if (!dragging) {
      hovered = pickAt(e.clientX, e.clientY); host.style.cursor = hovered >= 0 ? "pointer" : "grab"; wake(); return;
    }
    if (e.pointerId !== pointerId) return;
    if (!didDrag && Math.hypot(e.clientX - startX, e.clientY - startY) < 5) return;
    didDrag = true; host.style.cursor = "grabbing";
    const now = performance.now();
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    if (dragDisc >= 0 && !reduced.matches) {
      dragTurnY = Math.max(-Math.PI, Math.min(Math.PI, dragTurnY + dx * .008));
      dragTurnX = Math.max(-1.3, Math.min(1.3, dragTurnX + dy * .008));
    } else {
      const change = -dx / width * (compact ? 2.5 : 5); // dragging left pulls the next event in from the right
      position = clampIndex(position + change, events.length); target = position;
      velocity = velocity * .65 + (change / Math.max(.008, (now - lastPointerTime) / 1000)) * .35;
    }
    lastX = e.clientX; lastY = e.clientY; lastPointerTime = now; wake();
  }
  function up(e: PointerEvent) {
    if (!dragging || e.pointerId !== pointerId) return;
    dragging = false;
    if (e.pointerType !== "mouse") { hovered = -1; wake(); } // touch: ring fades on release
    if (host.hasPointerCapture(e.pointerId)) host.releasePointerCapture(e.pointerId);
    if (didDrag) {
      if (dragDisc < 0) {
        target = releaseIndex(position, reduced.matches ? 0 : velocity, events.length);
        travelVelocity = reduced.matches ? 0 : Math.max(-5, Math.min(5, velocity));
      }
    } else if (e.type !== "pointercancel") {
      const hit = pickAt(e.clientX, e.clientY);
      if (hit === selected) open(); else if (hit >= 0) select(hit);
    }
    dragDisc = -1; host.style.cursor = "grab"; wake();
  }
  function key(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const actions: Record<string, () => void> = { ArrowLeft: () => select(Math.round(target) - 1), ArrowRight: () => select(Math.round(target) + 1), Home: () => select(0), End: () => select(events.length - 1), " ": flip, Enter: open };
    if (actions[e.key]) { e.preventDefault(); actions[e.key](); }
  }
  function leave() { aimX = aimY = 0; hovered = -1; wake(); }
  /** The page or the discs moved under a resting pointer: drop the hover. It only returns when the mouse moves again. */
  function onPageScroll() { if (hovered >= 0) { hovered = -1; wake(); } }
  function lost(e: Event) { e.preventDefault(); onFailure(); }
  host.addEventListener("pointerdown", down); host.addEventListener("pointermove", move);
  host.addEventListener("pointerup", up); host.addEventListener("pointercancel", up);
  host.addEventListener("pointerleave", leave);
  window.addEventListener("scroll", onPageScroll, { passive: true });
  host.addEventListener("keydown", key); renderer.domElement.addEventListener("webglcontextlost", lost);
  reduced.addEventListener("change", wake);
  const resizeObserver = new ResizeObserver(resize); resizeObserver.observe(host);
  const visibility = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (inView) wake(); else { cancelAnimationFrame(frame); frame = 0; lastTime = 0; }
  }); visibility.observe(host);
  loadNearby(); resize();
  return { select, scrub, flip, open, destroy() {
    if (disposed) return;
    disposed = true; cancelAnimationFrame(frame); resizeObserver.disconnect(); visibility.disconnect();
    host.removeEventListener("pointerdown", down); host.removeEventListener("pointermove", move);
    host.removeEventListener("pointerup", up); host.removeEventListener("pointercancel", up);
    host.removeEventListener("pointerleave", leave);
    window.removeEventListener("scroll", onPageScroll);
    host.removeEventListener("keydown", key); renderer.domElement.removeEventListener("webglcontextlost", lost);
    reduced.removeEventListener("change", wake);
    for (const geometry of [faceGeometry, hubGeometry, edgeGeometry, holeGeometry, outerRimGeometry, hubRimGeometry, holeRimGeometry]) geometry.dispose();
    const objectGeometries = new Set<THREE.BufferGeometry>();
    const objectMaterials = new Set<THREE.Material>();
    discs.forEach((disc, index) => {
      if (!events[index].display_object || events[index].display_object === "cd") return;
      disc.spin.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          objectGeometries.add(object.geometry);
          for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
            if (material !== disc.material) objectMaterials.add(material);
          }
        }
      });
    });
    objectGeometries.forEach((geometry) => geometry.dispose());
    objectMaterials.forEach((material) => material.dispose());
    for (const disc of discs) disc.material.dispose();
    for (const material of [edge, hub, back]) material.dispose();
    for (const texture of textures) texture.dispose();
    reflection.dispose(); scene.clear(); renderer.dispose(); renderer.domElement.remove(); host.querySelector("[data-disc-flight-image]")?.remove();
    host.style.cursor = ""; delete host.dataset.opening;
  } };
}
