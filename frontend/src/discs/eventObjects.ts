import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { DisplayObject } from "../types";

/** Small, real meshes sharing the gallery's lights, camera and interaction loop. */
export function addEventObject(spin: THREE.Group, kind: Exclude<DisplayObject, "cd">, artwork: THREE.Material) {
  const dark = new THREE.MeshStandardMaterial({ color: 0x171916, roughness: .28, metalness: .35 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd5be82, roughness: .24, metalness: .85 });
  const satin = new THREE.MeshStandardMaterial({ color: 0x5c5d54, roughness: .32, metalness: .8 });
  const rounded = (w: number, h: number, d: number, r = .025) => new RoundedBoxGeometry(w, h, d, 2, r);
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    spin.add(mesh);
    return mesh;
  };
  if (kind === "vinyl") {
    // A true spindle opening, a raised label lip and fine pressed-vinyl grooves.
    add(new THREE.RingGeometry(.035, 1, 128), dark, 0, 0, .018);
    add(new THREE.RingGeometry(.035, 1, 128), dark, 0, 0, -.018).rotation.y = Math.PI;
    add(new THREE.CylinderGeometry(1, 1, .036, 128, 1, true), dark).rotation.x = Math.PI / 2;
    add(new THREE.RingGeometry(.035, .46, 96), artwork, 0, 0, .022);
    for (let i = 0; i < 32; i++) {
      add(new THREE.TorusGeometry(.49 + i * .015, .0009, 3, 96), satin, 0, 0, .019);
    }
    add(new THREE.TorusGeometry(.465, .004, 6, 96), gold, 0, 0, .023);
    add(new THREE.TorusGeometry(.993, .003, 6, 128), satin, 0, 0, .017);
    add(new THREE.RingGeometry(.04, .15, 48), gold, 0, 0, -.023).rotation.y = Math.PI;
  } else if (kind === "cassette") {
    add(rounded(1.9, 1.22, .15, .045), dark);
    add(rounded(1.86, 1.18, .014, .006), satin, 0, 0, -.002);
    add(rounded(1.74, 1, .018, .008), gold, 0, .03, .075);
    add(new THREE.PlaneGeometry(1.68, .94), artwork, 0, .03, .087);
    add(rounded(1.22, .38, .025, .012), gold, 0, -.07, .1);
    add(rounded(1.16, .32, .025, .012), dark, 0, -.07, .115);
    for (const x of [-.37, .37]) {
      add(new THREE.RingGeometry(.07, .13, 48), gold, x, -.07, .135);
      add(new THREE.TorusGeometry(.135, .008, 6, 48), satin, x, -.07, .135);
      for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3;
        const tooth = add(new THREE.BoxGeometry(.04, .025, .012), gold, x + Math.cos(angle) * .08, -.07 + Math.sin(angle) * .08, .14);
        tooth.rotation.z = angle;
      }
    }
    add(rounded(.85, .12, .03, .014), dark, 0, -.49, .09);
    for (let i = 0; i < 15; i++) add(new THREE.BoxGeometry(.006, .065, .006), satin, -.35 + i * .05, -.49, .108);
    for (const x of [-.87, .87]) for (const y of [-.53, .53]) {
      add(new THREE.CircleGeometry(.022, 12), gold, x, y, .08);
      add(new THREE.PlaneGeometry(.025, .004), dark, x, y, .081);
    }
  } else {
    add(rounded(1.25, 1.85, .045, .018), gold);
    add(rounded(1.21, 1.81, .012, .005), dark, 0, 0, .024);
    add(new THREE.PlaneGeometry(1.18, 1.42), artwork, 0, .17, .032);
    add(new THREE.PlaneGeometry(1.16, .29), gold, 0, -.74, .033);
    // An embossed inset on the reverse keeps the flip view finished too.
    add(rounded(1.16, 1.76, .01, .004), dark, 0, 0, -.026);
    add(new THREE.TorusGeometry(.19, .007, 6, 48), gold, 0, .15, -.034);
    add(new THREE.PlaneGeometry(.28, .009), satin, 0, -.2, -.034).rotation.y = Math.PI;
    for (let i = 0; i < 12; i++) {
      add(new THREE.PlaneGeometry(.045, .008), gold, -.55 + i * .1, -.57, .034);
    }
    // A perforated stub and barcode make the ticket readable as a physical object.
    for (let i = 0; i < 28; i++) {
      add(new THREE.PlaneGeometry(i % 3 === 0 ? .022 : .01, .16), dark, -.48 + i * .035, -.75, .034);
    }
  }
  // Batch decorative details by material: grooves, screws and barcode bars
  // remain only a few draw calls even on phones.
  for (const material of [dark, gold, satin, artwork]) {
    const meshes = spin.children.filter((child): child is THREE.Mesh => child instanceof THREE.Mesh && child.material === material);
    if (meshes.length < 2) continue;
    const pieces = meshes.map((mesh) => {
      mesh.updateMatrix();
      const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      geometry.clearGroups();
      geometry.applyMatrix4(mesh.matrix);
      return geometry;
    });
    const combined = mergeGeometries(pieces);
    pieces.forEach((geometry) => geometry.dispose());
    if (!combined) continue;
    meshes.forEach((mesh) => { spin.remove(mesh); mesh.geometry.dispose(); });
    spin.add(new THREE.Mesh(combined, material));
  }
}
