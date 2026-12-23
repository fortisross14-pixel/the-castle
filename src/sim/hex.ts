/** Axial hex maths, pointy-top. HEX is centre-to-corner in world units. */
export const HEX = 2;
export const SPACING = HEX * Math.sqrt(3);
export const DIRS: readonly [number, number][] = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
export const key = (q: number, r: number) => (q + 32) * 64 + (r + 32);
export const unkey = (k: number): [number, number] => [Math.floor(k / 64) - 32, (k % 64) - 32];
export const hx = (q: number, r: number) => SPACING * (q + r / 2);
export const hz = (r: number) => HEX * 1.5 * r;
export const dist = (q: number, r: number, a = 0, b = 0) => {
  const dq = q - a, dr = r - b;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
};
export function hexAt(x: number, z: number): [number, number] {
  const r = z / (HEX * 1.5), q = x / SPACING - r / 2, s = -q - r;
  let rq = Math.round(q), rr = Math.round(r);
  const rs = Math.round(s), dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs; else if (dr > ds) rr = -rq - rs;
  return [rq, rr];
}
