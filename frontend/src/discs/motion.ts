export const clampIndex = (value: number, count: number) => Math.max(0, Math.min(count - 1, value));

/** Frame-rate independent easing and inertial drag release. */
export function ease(current: number, target: number, seconds: number, speed = 10) {
  const value = current + (target - current) * (1 - Math.exp(-speed * seconds));
  return Math.abs(value - target) < .0001 ? target : value;
}

export function releaseIndex(position: number, velocity: number, count: number) {
  return clampIndex(Math.round(position + Math.max(-1.25, Math.min(1.25, velocity * .16))), count);
}

export function discPose(offset: number, compact: boolean) {
  // Later events sit on the right and travel to the left as you browse forward;
  // the row climbs diagonally to the right like a tilted ribbon of discs.
  const travel = offset;
  const distance = Math.abs(offset);
  const angle = Math.max(-1.35, Math.min(1.35, travel * .36));
  return {
    x: compact ? travel * 1.9 : Math.sin(angle) * 6.4, // discs sit side by side with a modest gap: neighbouring discs sit side by side, edges may crop
    y: compact ? Math.max(-2, Math.min(2, travel)) * .45 : Math.max(-3, Math.min(3, travel)) * .3,
    z: -Math.min(distance, 4) * .45,
    turn: -angle * .9,
    scale: Math.max(.66, 1 - distance * .12),
    visible: distance < 3.6,
  };
}

/** Analytic critically damped spring: preserves speed when the browse target changes. */
export function springStep(position: number, velocity: number, target: number, seconds: number, frequency = 9) {
  const offset = position - target;
  const coefficient = velocity + frequency * offset;
  const decay = Math.exp(-frequency * seconds);
  const nextPosition = target + (offset + coefficient * seconds) * decay;
  const nextVelocity = (velocity - frequency * coefficient * seconds) * decay;
  if (Math.abs(nextPosition - target) < .0001 && Math.abs(nextVelocity) < .0001) return { position: target, velocity: 0 };
  return { position: nextPosition, velocity: nextVelocity };
}
