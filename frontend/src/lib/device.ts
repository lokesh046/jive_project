/**
 * True on phones that struggle with heavy animation: touch screens with little memory or few cores
 * (or `?lite=1` in the address, to try it on any device). Used to draw fewer, smaller things.
 */
export const isLowEnd: boolean = (() => {
  if (typeof window === "undefined") return false;
  if (new URLSearchParams(location.search).get("lite") === "1") return true;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const touch = matchMedia("(pointer: coarse)").matches;
  const weak = (nav.deviceMemory !== undefined && nav.deviceMemory <= 4) || (nav.hardwareConcurrency !== undefined && nav.hardwareConcurrency <= 4);
  return touch && weak;
})();

/** Highest pixel ratio worth rendering at: 1 on weak phones, 1.5 on other touch screens, 2 elsewhere. */
export const maxPixelRatio: number = isLowEnd ? 1 : matchMedia("(pointer: coarse)").matches ? 1.5 : 2;
