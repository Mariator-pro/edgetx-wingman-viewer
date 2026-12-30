// The mascot of the flights page (components/Mascot.tsx, same shapes) in the start animation: it comes in a calm bow
// above the plane, hovers next to the logo and flies to where the page's own mascot is, which takes over from there.
import { at, clamp, drawGlow, mix } from './introPlayer.ts';

type G = CanvasRenderingContext2D;
interface Point { x: number; y: number }
interface Pose extends Point { size: number; lean: number } // size: pixels per unit of the shapes; lean in radians

const ACCENT = '#7cd230';
const FRAME = '#686c71';
const VIEW = 132; // width of the svg's view box
const MIDDLE = -6; // its middle from top to bottom
const calm = (p: number) => (1 - Math.cos(Math.PI * p)) / 2;

// Where the page's mascot is now; it is hidden while the animation plays (index.css). Without one, or without room for
// it, the way leads out of the window.
function target(w: number, scale: number): Pose & { frame: string } {
  const svg = document.querySelector<SVGSVGElement>('.mascot');
  const r = svg?.getBoundingClientRect();
  if (!svg || !r?.width) return { x: w * 0.46, y: -90 * scale, size: 0.7 * scale, lean: 0, frame: FRAME };
  const m = new DOMMatrix(getComputedStyle(svg).transform);
  const size = svg.clientWidth / VIEW;
  const lean = Math.atan2(m.b, m.a);
  const frame = getComputedStyle(svg.querySelector('g')!).stroke;
  // the svg turns around its middle, the shapes around 0, 0
  return { x: r.left + r.width / 2 + Math.sin(lean) * MIDDLE * size, y: r.top + r.height / 2 - Math.cos(lean) * MIDDLE * size, size, lean, frame };
}

// look: how far the pupils are from the middle of the eyes; eye: 1 open
function drawShapes(g: G, t: number, frame: string, look: Point, eye: number): void {
  const alpha = g.globalAlpha;
  const lines = (colour: string, width: number, ...ends: [number, number, number, number][]) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.beginPath();
    for (const [x1, y1, x2, y2] of ends) {
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
    }
    g.stroke();
  };
  const box = (colour: string, x: number, y: number, w: number, h: number, r: number) => {
    g.fillStyle = colour;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  };
  const dot = (colour: string, x: number, y: number, r: number) => {
    g.fillStyle = colour;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  };
  const motor = (x: number, y: number, r: number, i: number) => {
    box('#9a9a9a', x - 4, y - 1, 8, 6, 1);
    box('#5aa020', x - 4.5, y - 3.5, 9, 3, 1);
    g.globalAlpha = alpha * 0.22;
    g.fillStyle = ACCENT;
    g.beginPath();
    g.ellipse(x, y - 6, r, r * 0.2, 0, 0, 7);
    g.fill();
    g.globalAlpha = alpha;
    const blade = (r - 1) * Math.abs(Math.cos(t * 0.045 + i * 0.8));
    box(ACCENT, x - blade, y - 7, 2 * blade, 2, Math.min(1, blade));
  };

  g.lineCap = 'round';
  lines(frame, 4, [-10, -8, -36, -14], [10, -8, 36, -14]);
  motor(-36, -14, 16, 0);
  motor(36, -14, 16, 1);
  lines('#3a3a3a', 2.4, [-6, -24, -16, -38]);
  [6, 9.5, 13].forEach((r, i) => {
    const p = (((t - i * 300) % 1800) + 1800) % 1800 / 1800;
    if (p <= 0.1 || p >= 0.65) return;
    g.globalAlpha = alpha * (1 - clamp((p - 0.45) / 0.2));
    g.strokeStyle = ACCENT;
    g.lineWidth = 1.8;
    g.beginPath();
    g.arc(-16, -40, r, -Math.PI * 0.75, -Math.PI * 0.25);
    g.stroke();
    g.globalAlpha = alpha;
  });
  dot('#7a1616', -16, -40, 3.8);
  g.globalAlpha = alpha * (0.25 + 0.75 * Math.exp(-(((t % 1000) / 1000 - 0.15) ** 2) / 0.01));
  dot('#ff3b3b', -16, -40, 3.8);
  g.globalAlpha = alpha;
  box('#f0c020', -15, -27, 30, 15, 3);
  box('#2a2a2a', -15, -27, 30, 3.5, 1.5);
  box(ACCENT, -3.5, -27, 7, 15, 0);
  box('#232323', -17, -13, 34, 3.5, 1.5);
  lines(frame, 4.5, [-12, 4, -46, 8], [12, 4, 46, 8]);
  motor(-46, 8, 19, 2);
  motor(46, 8, 19, 3);
  box(ACCENT, -17, -11, 34, 27, 6);
  box('#1b1e1b', -14.5, -8.5, 29, 22, 4.5);
  dot('#2f5a8a', 0, -5, 1.3);
  for (const x of [-6.5, 6.5]) {
    g.save();
    g.translate(x, 1.5);
    g.scale(1, eye);
    dot('#fff', 0, 0, 5.5);
    dot('#101010', look.x, look.y, 2.7);
    g.restore();
  }
  g.strokeStyle = ACCENT;
  g.lineWidth = 1.2;
  g.beginPath();
  g.arc(0, 10, 1.7, 0, 7);
  g.stroke();
}

// cx, cy: the middle of the logo; watch: what the mascot looks at
export function drawMascot(g: G, t: number, w: number, cx: number, cy: number, scale: number, watch: Point): void {
  const to = target(w, scale);
  const placeAt = (ms: number) => {
    const p = calm(at(ms, 0, 2000));
    const m = 1 - p;
    const way = (a: number, b: number, c: number, d: number) => m ** 3 * a + 3 * m * m * p * b + 3 * m * p * p * c + p ** 3 * d;
    const x = way(-130 * scale, cx - 470 * scale, cx + 280 * scale, cx + 300 * scale);
    const y = way(cy - 70 * scale, cy - 370 * scale, cy - 440 * scale, cy - 20 * scale) + 6 * scale * Math.sin(ms / 360);
    const h = calm(at(ms, 3080, 3980));
    const n = 1 - h;
    const bow = (from: number, over: number, end: number) => n * n * from + 2 * n * h * over + h * h * end;
    return { x: bow(x, to.x, to.x), y: bow(y, cy - 290 * scale, to.y), size: mix(mix(1.05, 1.5, p) * scale, to.size, h), h };
  };
  const now = placeAt(t);
  const speed = (placeAt(t + 60).x - placeAt(t - 60).x) / 120 / scale;
  const lean = mix((Math.max(-9, Math.min(9, speed * 9)) * Math.PI) / 180, to.lean, calm(at(now.h, 0.45, 1)));
  const [dx, dy] = [(watch.x - now.x) / scale, (watch.y - now.y) / scale];
  const far = Math.max(420, Math.hypot(dx, dy));
  const own = calm(at(t, 3250, 3700));
  const look = { x: mix((2.2 * dx) / far, 1.8, own), y: mix((2 * dy) / far, 0.3, own) };

  drawGlow(g, now.x, now.y, 120 * now.size, '124 210 48', 0.22 * (1 - now.h));
  g.save();
  g.translate(now.x, now.y);
  g.rotate(lean);
  g.scale(now.size, now.size);
  drawShapes(g, t, `color-mix(in srgb, ${to.frame} ${100 * at(now.h, 0.6, 1)}%, ${FRAME})`, look, t > 2650 && t < 2800 ? 0.15 : 1);
  g.restore();
}
