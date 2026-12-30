// Start animation of the desktop app: a plane climbs in a spiral above a landscape, with its height drawn down to the
// ground, and flies into the logo. The logo flies to its place in the sidebar; from there the plane draws a line across
// the window, which opens along it and uncovers the page. The mascot (introMascot.ts) comes along.
import { drawMascot } from './introMascot.ts';
import { at, clamp, DARK, drawGlow, drawName, drawTile, easeInOut, easeOut, home, inGlyph, INTRO_MS, mix, UNIT, type Intro } from './introPlayer.ts';

type G = CanvasRenderingContext2D;
type Point = [number, number];
interface Seen { x: number; y: number; f: number } // f: how large things look there

const SKY = '90 190 255';
const easeBack = (p: number) => 1 + 2.4 * (p - 1) ** 3 + 1.4 * (p - 1) ** 2; // goes a little too far first

// The shapes of favicon.svg.
const PLANE = new Path2D('M0 -16 C2 -16 3 -13 3 -10 L3 -4 L16 4 L16 8 L3 4 L3 11 L8 15 L8 18 L0 16 L-8 18 L-8 15 L-3 11 L-3 4 L-16 8 L-16 4 L-3 -4 L-3 -10 C-3 -13 -2 -16 0 -16 Z');
const TRACK = new Path2D('M14 86 C 24 70, 34 78, 40 64 S 46 54, 51 51');
const TRACK_GAP = 17.2;
const PLANE_SIZE = 1.3;

// The flight is laid out in units of its own, with the logo's middle at 0, 0: BIG is the logo's size while it is drawn,
// DRAWN when the drawing turns into the icon, ICON with the name below.
const BIG = 560;
const DRAWN = 330;
const ICON = 230;
const U = BIG * UNIT;

function bezier([a, b, c, d]: [Point, Point, Point, Point], k: number): Point {
  const m = 1 - k;
  const along = (i: 0 | 1) => m ** 3 * a[i] + 3 * m * m * k * b[i] + 3 * m * k * k * c[i] + k ** 3 * d[i];
  return [along(0), along(1)];
}

// angle: where the nose points, in radians, 0 to the right; flat: squeezed from top to bottom, as seen from the side
function drawPlane(g: G, x: number, y: number, angle: number, size: number, flat = 1): void {
  g.save();
  g.translate(x, y);
  g.scale(1, flat);
  g.rotate(Math.atan2(Math.sin(angle) / flat, Math.cos(angle)) + Math.PI / 2);
  g.scale(size, size);
  g.fillStyle = '#fff';
  g.fill(PLANE);
  g.restore();
}

function drawLogo(g: G): void {
  g.strokeStyle = '#fff';
  g.lineWidth = 9;
  g.setLineDash([0.1, TRACK_GAP - 0.1]);
  g.stroke(TRACK);
  g.setLineDash([]);
  drawPlane(g, 72, 30, -Math.PI / 4, PLANE_SIZE);
}

// The track of the logo up to the plane, and its dots, by the way flown along it.
const logoTrack = (() => {
  const curves: [Point, Point, Point, Point][] = [
    [[14, 86], [24, 70], [34, 78], [40, 64]],
    [[40, 64], [46, 50], [46, 54], [51, 51]],
    [[51, 51], [56, 46], [66, 36], [72, 30]],
  ];
  const points: { x: number; y: number; s: number }[] = [];
  let length = 0;
  curves.forEach((curve, n) => {
    for (let i = n ? 1 : 0; i <= 120; i++) {
      const [px, py] = bezier(curve, i / 120);
      const p = { x: (px - 50) * U, y: (py - 50) * U };
      const before = points.at(-1);
      if (before) length += Math.hypot(p.x - before.x, p.y - before.y);
      points.push({ ...p, s: length });
    }
  });
  const place = (s: number) => {
    const found = points.findIndex((p) => p.s >= s);
    const n = found < 0 ? points.length - 1 : found;
    const q = points[n]!;
    const p = points[Math.max(0, n - 1)]!;
    const k = clamp((s - p.s) / (q.s - p.s || 1));
    return { x: mix(p.x, q.x, k), y: mix(p.y, q.y, k), s };
  };
  return { length, place, dots: [0, 1, 2, 3].map((i) => place(i * TRACK_GAP * U)) };
})();

// The landscape: hills at x, z with their height and width.
const HILLS = [[-820, 420, 300, 330], [760, 640, 260, 300], [980, -260, 210, 260], [-560, -760, 170, 300], [120, 980, 230, 280]] as const;
const ground = (x: number, z: number) => HILLS.reduce((sum, [a, b, high, wide]) => sum + high * Math.exp(-((x - a) ** 2 + (z - b) ** 2) / (2 * wide * wide)), 0);
const LAND = 1500;
const STEP = 100;
const LEVELS = 40; // lines of about the same strength are drawn in one go

// The view turns slowly around the middle.
function viewAt(t: number): (x: number, y: number, z: number) => Seen {
  const yaw = mix(-0.75, 0.12, easeOut(at(t, 0, 2300))) + 0.05 * at(t, 2300, INTRO_MS);
  const tilt = mix(0.62, 0.42, easeInOut(at(t, 0, 1900)));
  const [cy, sy, ct, st] = [Math.cos(yaw), Math.sin(yaw), Math.cos(tilt), Math.sin(tilt)];
  return (x, y, z) => {
    const deep = x * sy + z * cy;
    const f = 1700 / Math.max(300, 1700 + deep * ct - y * st);
    return { x: (x * cy - z * sy) * f, y: 185 - (y * ct + deep * st) * f, f };
  };
}

function drawLand(g: G, t: number): void {
  const see = viewAt(t);
  const rise = easeOut(at(t, 0, 900));
  const calm = 1 - 0.55 * at(t, 1800, 2500);
  const levels = new Map<number, Path2D>();
  for (const turned of [false, true]) {
    for (let a = -LAND; a <= LAND; a += STEP) {
      let last: Seen | undefined;
      for (let b = -LAND; b <= LAND; b += STEP) {
        const [x, z] = turned ? [b, a] : [a, b];
        const far = Math.hypot(x, z);
        const y = ground(x, z) * rise;
        const p = see(x, y, z);
        const alpha = clamp(1.15 - far / LAND) * at(t, far * 0.35, far * 0.35 + 300) * (0.2 + 0.34 * clamp(y / 260)) * calm;
        const level = Math.round(alpha * LEVELS * 2);
        if (last && level > 0) {
          let path = levels.get(level);
          if (!path) levels.set(level, (path = new Path2D()));
          path.moveTo(last.x, last.y);
          path.lineTo(p.x, p.y);
        }
        last = p;
      }
    }
  }
  g.lineWidth = 1.2;
  for (const [level, path] of levels) {
    g.strokeStyle = `rgb(${SKY} / ${level / LEVELS / 2})`;
    g.stroke(path);
  }
}

// The flight, k from 0 to 1: a spiral above the landscape that goes over into the track of the logo.
const LEAVE = 0.38; // leaves the spiral
const TURN = 0.62; // is farthest to the left, flying down
const TO_LOGO = 0.86; // is on the track
const LEFT: Point = [-300, 30];
function spiral(k: number): [number, number, number] {
  const a = 3.7 + k * 7.4;
  const r = mix(640, 230, k);
  return [Math.cos(a) * r, mix(70, 470, k ** 1.15), Math.sin(a) * r];
}
function flightAt(k: number, see: ReturnType<typeof viewAt>): Seen & { logo: number } {
  const logo = easeInOut(at(k, 0.5, TO_LOGO + 0.04));
  const p = see(...spiral(clamp(Math.min(k, LEAVE))));
  if (k <= LEAVE) return { ...p, logo };
  const f = mix(p.f, 1, logo);
  // straight along the track, which is too wavy to fly
  const from: Point = [-36 * U, 36 * U];
  const way: Point = [58 * U, -56 * U];
  const along = at(k, TO_LOGO, 1);
  if (along > 0) return { x: from[0] + way[0] * along, y: from[1] + way[1] * along, f, logo };
  // a wide turn in between, which goes on at the speed of the spiral
  const before = see(...spiral(LEAVE - 0.001));
  const go = (TURN - LEAVE) / 3 / 0.001;
  const [x, y] =
    k < TURN
      ? bezier([[p.x, p.y], [p.x + (p.x - before.x) * go, p.y + (p.y - before.y) * go], [LEFT[0], LEFT[1] - 140], LEFT], at(k, LEAVE, TURN))
      : bezier([LEFT, [LEFT[0], LEFT[1] + 170], [from[0] - way[0] * 0.55, from[1] - way[1] * 0.55], from], at(k, TURN, TO_LOGO));
  return { x, y, f, logo };
}

// how much of the flight is done
function flownAt(t: number): number {
  const p = at(t, 120, 1900);
  return mix(p, 1 - (1 - p) ** 2, 0.7);
}

function drawFlight(g: G, t: number): void {
  const see = viewAt(t);
  const k = flownAt(t);
  const alpha = g.globalAlpha;
  const fade = alpha * (1 - at(t, 1450, 1900));

  if (fade > 0) {
    const track: { top: ReturnType<typeof flightAt>; foot: Seen }[] = [];
    for (let i = 0; i * 0.0125 <= Math.min(k, TO_LOGO); i++) {
      const [x, , z] = spiral(i * 0.0125);
      track.push({ top: flightAt(i * 0.0125, see), foot: see(x, ground(x, z), z) });
    }
    // the height, down to the ground
    track.forEach((b, i) => {
      const a = track[i - 1];
      if (!a) return;
      g.globalAlpha = fade * clamp(1 - b.top.logo * 2.2) * clamp((track.length - i) / 6);
      g.fillStyle = `rgb(${SKY} / 0.1)`;
      g.beginPath();
      g.moveTo(a.top.x, a.top.y);
      g.lineTo(b.top.x, b.top.y);
      g.lineTo(b.foot.x, b.foot.y);
      g.lineTo(a.foot.x, a.foot.y);
      g.fill();
      g.strokeStyle = `rgb(${SKY} / 0.22)`;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(b.top.x, b.top.y);
      g.lineTo(b.foot.x, b.foot.y);
      g.stroke();
    });
    g.globalAlpha = fade * 0.9;
    g.fillStyle = `rgb(${SKY})`;
    for (const { top } of track.slice(0, -1)) {
      g.beginPath();
      g.arc(top.x, top.y, 6.5 * top.f, 0, 7);
      g.fill();
    }
    g.globalAlpha = alpha;
  }

  const shrink = mix(1, DRAWN / BIG, easeInOut(at(t, 1900, 2090)));
  g.scale(shrink, shrink);
  const flown = logoTrack.length * at(k, TO_LOGO, 1);
  g.fillStyle = '#fff';
  for (const d of logoTrack.dots) {
    if (d.s >= flown - 20) continue;
    g.beginPath();
    g.arc(d.x, d.y, 4.5 * U * easeBack(clamp((flown - 20 - d.s) / 90)), 0, 7);
    g.fill();
  }
  const now = flightAt(k, see);
  const before = flightAt(k - 0.004, see);
  const next = flightAt(Math.min(1, k + 0.004), see);
  const angle = k > 0.995 ? -Math.PI / 4 : Math.atan2(next.y - before.y, next.x - before.x);
  drawGlow(g, now.x, now.y, 130, SKY, 0.45 * (1 - at(t, 1800, 2000)));
  drawPlane(g, now.x, now.y, angle, PLANE_SIZE * U * mix(0.62 * now.f, 1, now.logo), mix(0.62, 1, now.logo));
}

// The line across the window, from the logo in the sidebar to beyond the right edge.
function planLine(w: number, h: number, from: { x: number; y: number }): Point[] {
  const p = (x: number, y: number): Point => [x * w, y * h];
  // one calm bow
  const curve: [Point, Point, Point, Point] = [[from.x, from.y], p(0.3, 0.04), p(0.56, 0.66), p(1.06, 0.62)];
  return Array.from({ length: 121 }, (_, i) => bezier(curve, i / 120));
}

export const intro: Intro = (g, w, h) => {
  const cx = w / 2;
  const cy = h * 0.455;
  const scale = Math.min(w / 1600, h / 1100);

  const inUnits = (draw: () => void) => {
    g.save();
    g.translate(cx, cy);
    g.scale(scale, scale);
    draw();
    g.restore();
  };
  const drawGround = (t: number) => {
    g.fillStyle = DARK;
    g.fillRect(-10, -10, w + 20, h + 20);
    inUnits(() => drawLand(g, t));
  };
  const strokeLine = (path: Path2D) => {
    g.lineJoin = g.lineCap = 'round';
    for (const [width, alpha] of [[40, 0.12], [16, 0.25], [4, 0.95]] as const) {
      g.strokeStyle = `rgb(${SKY} / ${alpha})`;
      g.lineWidth = width * scale;
      g.stroke(path);
    }
  };

  // cut in two along the line: the upper part leaves upwards, the lower one downwards
  const drawHalves = (t: number, open: number, line: Point[]) => {
    const gone = open ** 2 * (3 - 2 * open);
    const start = line[0]!;
    for (const side of [-1, 1] as const) {
      g.save();
      g.translate(0, side * h * (side < 0 ? 0.88 : 1.04) * gone);
      const edge = side < 0 ? -10 : h + 10;
      const part = new Path2D();
      const cut = new Path2D();
      part.moveTo(-10, edge);
      part.lineTo(-10, start[1]);
      cut.moveTo(-10, start[1]);
      for (const p of line) {
        part.lineTo(...p);
        cut.lineTo(...p);
      }
      part.lineTo(line.at(-1)![0], edge);
      part.closePath();
      g.save();
      g.clip(part);
      drawGround(t);
      g.restore();
      strokeLine(cut);
      g.restore();
    }
  };

  // the plane on the line; until the window opens the line is only as long as the plane has come
  const drawTakeOff = (go: number, line: Point[], withLine: boolean) => {
    const n = mix(go, easeInOut(go), 0.35) * (line.length - 1);
    const i = Math.min(line.length - 2, Math.floor(n));
    const a = line[i]!;
    const b = line[i + 1]!;
    const x = mix(a[0], b[0], n - i);
    const y = mix(a[1], b[1], n - i);
    if (withLine) {
      const path = new Path2D();
      for (const p of line.slice(0, i + 1)) path.lineTo(...p);
      path.lineTo(x, y);
      strokeLine(path);
    }
    drawGlow(g, x, y, 120 * scale, SKY, 0.5);
    drawPlane(g, x, y, Math.atan2(b[1] - a[1], b[0] - a[0]), mix(0.9, 3.6, easeOut(go)) * scale);
  };

  return (t) => {
    const to = home();
    const fly = easeInOut(at(t, 2820, 3270));
    const x = mix(cx, to.x, fly);
    const y = mix(cy, to.y, fly);
    const solid = at(t, 2080, 2240);
    const go = at(t, 3200, 3620);
    const open = at(t, 3500, 3970);
    const line = go > 0 ? planLine(w, h, to) : [];

    if (open === 0) drawGround(t);
    else drawHalves(t, open, line);
    drawGlow(g, x, y, mix(520 * scale, 60, fly), SKY, 0.28 * at(t, 1500, 2100) * (1 - fly));
    if (solid < 1) {
      g.globalAlpha = 1 - solid;
      inUnits(() => drawFlight(g, t));
      g.globalAlpha = 1;
    }
    if (go > 0 && go < 1) drawTakeOff(go, line, open === 0);
    if (solid > 0) {
      const send = 1 + 0.25 * Math.sin(Math.PI * at(t, 3200, 3400));
      const size = mix(mix(DRAWN, ICON, easeInOut(at(t, 2240, 2520))) * scale, to.size, fly) * send;
      g.globalAlpha = solid * (1 - at(t, INTRO_MS - 100, INTRO_MS));
      drawTile(g, x, y, size, '#5AD0FF', '#1F6FE0');
      inGlyph(g, x, y, size, () => drawLogo(g));
      g.globalAlpha = 1;
    }
    drawName(g, 'Wingman Viewer', cx, cy, scale, easeOut(at(t, 2180, 2440)), at(t, 2800, 2940));
    // it looks at the plane, then at the logo
    const plane = t < 2080 ? flightAt(flownAt(t), viewAt(t)) : undefined;
    drawMascot(g, t, w, cx, cy, scale, plane ? { x: cx + plane.x * scale, y: cy + plane.y * scale } : { x, y });
  };
};
