/**
 * Deterministic landscape shapes shared by the on-page course art and the
 * generated share images, so a course looks the same in both places.
 */

/** Small deterministic PRNG so each course gets its own, stable landscape. */
export function seeded(slug: string) {
  let h = 2166136261;
  for (let i = 0; i < slug.length; i += 1) h = Math.imul(h ^ slug.charCodeAt(i), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A soft rolling ridge across a 400x500 canvas. */
export function hill(rand: () => number, baseY: number, amp: number) {
  const a = baseY - amp * (0.4 + rand() * 0.6);
  const b = baseY - amp * (0.2 + rand() * 0.8);
  const c = baseY - amp * (0.3 + rand() * 0.7);
  const x1 = 90 + rand() * 60;
  const x2 = 250 + rand() * 60;
  return `M0 ${a} C ${x1 * 0.6} ${a - amp * 0.4}, ${x1} ${b + amp * 0.3}, ${x1 + 40} ${b} S ${x2 - 30} ${c - amp * 0.5}, ${x2 + 20} ${c} S 380 ${a + amp * 0.2}, 400 ${b - amp * 0.2} L400 500 L0 500 Z`;
}

/** Sun position, then the three ridges, in the order CourseArt draws them. */
export function landscape(slug: string) {
  const rand = seeded(slug);
  const sunX = 120 + rand() * 180;
  const sunY = 150 + rand() * 80;
  return { sunX, sunY, ridges: [hill(rand, 330, 90), hill(rand, 395, 80), hill(rand, 455, 60)] as const };
}
