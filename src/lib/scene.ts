// Hand-drawn style road scene (chase camera) rendered on a 2D canvas with simple perspective.

export type Car = {lane: number; z: number; v: number};
export type SceneState = {
  speed: number; // km/h
  grade: number; // slope in %, positive = uphill
  curve: number; // -1 (left) … 1 (right)
  heading: number; // driving direction in degrees
  travel: number; // distance travelled, drives the lane-dash animation
  elevation: number; // metres
  remainingKm: number;
  cars: Car[];
};

const CAM = 120; // camera constant: a row at distance z sits CAM / z pixels below the horizon
const ROAD = 130; // half road width at scale 1

export const makeTraffic = (): Car[] =>
  Array.from({length: 9}, (_, i) => ({lane: [-1, 0, 1][i % 3], z: 2 + i * 1.4, v: 55 + ((i * 37) % 40)}));

// Background hills: a wavy outline that slides sideways as the car turns.
function ridge(
  ctx: CanvasRenderingContext2D,
  W: number,
  horizon: number,
  heading: number,
  amp: number,
  freq: number,
  color: string,
) {
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  for (let x = 0; x <= W; x += 8)
    ctx.lineTo(x, horizon - amp - amp * 0.6 * Math.sin((x + heading * 6) * freq));
  ctx.lineTo(W, horizon);
  ctx.fillStyle = color;
  ctx.fill();
}

function drawCar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  body: string,
  outline: string,
) {
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + h * 0.5, w * 0.6, h * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = body;
  ctx.strokeStyle = outline;
  ctx.lineWidth = Math.max(1, w / 40);
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h / 2, w, h, w / 7);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath(); // rear window
  ctx.roundRect(x - w * 0.34, y - h * 0.36, w * 0.68, h * 0.3, w / 14);
  ctx.stroke();
  ctx.fillStyle = '#e0605a'; // tail lights
  ctx.fillRect(x - w * 0.43, y + h * 0.08, w * 0.2, h * 0.1);
  ctx.fillRect(x + w * 0.23, y + h * 0.08, w * 0.2, h * 0.1);
}

export function drawScene(ctx: CanvasRenderingContext2D, W: number, H: number, s: SceneState) {
  // Accent colour and fonts follow the design tokens in src/styles/global.css.
  const css = (name: string, fallback: string) =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
  const GOLD = css('--gd', '#CDB27A');
  const MUTED = css('--mu', '#8B8F99');
  const DISPLAY = css('--font-display', 'Georgia, serif');
  const BODY = css('--font-body', 'sans-serif');
  // Uphill pushes the horizon down (camera tilts up); downhill lifts it.
  const horizon = H * 0.34 + s.grade * 7;
  // Sideways shift of the road at distance z, softly limited so far-away bends don't sweep off the screen.
  const centerAt = (z: number) => W / 2 + W * 0.45 * Math.tanh((s.curve * z * z * 1.2) / (W * 0.45));

  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#101014');
  sky.addColorStop(1, '#2a2a33');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, horizon + 2);
  ctx.fillStyle = '#17171c';
  ctx.fillRect(0, horizon, W, H - horizon);
  ridge(ctx, W, horizon, s.heading, 34, 0.012, '#2f2f39');
  ridge(ctx, W, horizon, s.heading, 18, 0.021, '#3b3b47');

  // Road surface and markings, built from points sampled every few pixels so the edges stay smooth.
  const rows = [];
  for (let y = Math.ceil(horizon) + 1; y <= H + 4; y += 4) {
    const k = (y - horizon) / CAM; // scale: grows towards the viewer
    rows.push({y, k, cx: centerAt(1 / k), half: ROAD * k});
  }
  const roadFill = ctx.createLinearGradient(0, horizon, 0, H);
  roadFill.addColorStop(0, '#1d1d23');
  roadFill.addColorStop(1, '#30303a');
  ctx.beginPath();
  rows.forEach((r, i) => (i ? ctx.lineTo(r.cx - r.half, r.y) : ctx.moveTo(r.cx - r.half, r.y)));
  [...rows].reverse().forEach((r) => ctx.lineTo(r.cx + r.half, r.y));
  ctx.closePath();
  ctx.fillStyle = roadFill;
  ctx.fill();

  ctx.strokeStyle = GOLD; // road edges, thicker towards the viewer
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1];
      const b = rows[i];
      ctx.lineWidth = Math.max(1, 4 * b.k);
      ctx.beginPath();
      ctx.moveTo(a.cx + side * a.half, a.y);
      ctx.lineTo(b.cx + side * b.half, b.y);
      ctx.stroke();
    }
  }

  // Dashed lane lines: dashes sit at fixed world positions and slide towards the viewer as we travel.
  ctx.fillStyle = MUTED;
  const phase = s.travel % 0.25;
  for (let m = 0; m < 50; m++) {
    const zNear = Math.max(m * 0.25 - phase, 0.5);
    const zFar = m * 0.25 - phase + 0.12;
    if (zFar <= 0.5) continue;
    for (const side of [-1, 1]) {
      const at = (z: number) => ({x: centerAt(z) + (side * ROAD) / z / 3, y: horizon + CAM / z, w: 1.1 / z});
      const n = at(zNear);
      const f = at(zFar);
      ctx.beginPath();
      ctx.moveTo(n.x - n.w, n.y);
      ctx.lineTo(n.x + n.w, n.y);
      ctx.lineTo(f.x + f.w, f.y);
      ctx.lineTo(f.x - f.w, f.y);
      ctx.fill();
    }
  }

  // Traffic, far to near.
  [...s.cars]
    .sort((a, b) => b.z - a.z)
    .forEach((car) => {
      const k = 1 / car.z;
      const y = horizon + CAM / car.z;
      if (y > H - 20) return;
      drawCar(
        ctx,
        centerAt(car.z) + car.lane * ROAD * k * 0.62,
        y,
        60 * k,
        38 * k,
        'rgba(214,210,200,.78)',
        '#f2eee6',
      );
    });

  drawCar(ctx, W / 2, H - 62, 132, 74, '#1b1b21', GOLD); // our car

  // HUD
  ctx.fillStyle = '#f2eee6';
  ctx.font = `500 44px ${DISPLAY}`;
  ctx.fillText(String(Math.round(s.speed)), 24, 54);
  ctx.font = `12px ${BODY}`;
  ctx.fillStyle = MUTED;
  ctx.fillText('KM/H', 26, 74);
  const slope = s.grade >= 0 ? '▲' : '▼';
  ctx.textAlign = 'right';
  ctx.fillStyle = Math.abs(s.grade) > 6 ? '#E0B65C' : GOLD;
  ctx.font = `500 22px ${BODY}`;
  ctx.fillText(`${slope} ${Math.abs(s.grade).toFixed(1)}%`, W - 24, 44);
  ctx.fillStyle = MUTED;
  ctx.font = `12px ${BODY}`;
  ctx.fillText(`${Math.round(s.elevation)} m · ${s.remainingKm.toFixed(1)} km`, W - 24, 66);
  ctx.textAlign = 'left';
}
