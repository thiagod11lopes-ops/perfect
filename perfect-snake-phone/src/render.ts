import type { GameState, ImpactFx } from './game';
import { FOOD_CELLS, IMPACT_LIFE_MS } from './game';
import { clearSnakeTrail, renderSnake } from './snakeRender';
import { drawPlayfieldBg } from './playfieldBg';
import { BORDER_GLOW, PERFECT_ORANGE, PERFECT_ORANGE_HOT } from './theme';

const GRID_LINE = 'rgba(140, 80, 200, 0.12)';
const DUMB_HUE = 48;

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rad: number,
): void {
  const r = Math.min(rad, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawNeonDumbbell(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cellW: number,
  cellH: number,
  timeSec: number,
): void {
  const r = Math.min(cellW, cellH) * 0.36;
  const barW = r * 1.85;
  const barH = Math.max(2, r * 0.22);
  const plateW = r * 0.55;
  const plateH = r * 0.95;
  const pulse = 1 + Math.sin(timeSec * 5) * 0.04;
  const edge = `hsl(${DUMB_HUE}, 100%, 78%)`;
  const core = `hsl(${DUMB_HUE}, 95%, 58%)`;

  ctx.save();
  ctx.shadowColor = `hsla(${DUMB_HUE}, 100%, 62%, 0.55)`;
  ctx.shadowBlur = r * 0.9;

  const drawPlate = (px: number) => {
    const grad = ctx.createLinearGradient(px, cy - plateH / 2, px + plateW, cy + plateH / 2);
    grad.addColorStop(0, edge);
    grad.addColorStop(0.45, core);
    grad.addColorStop(1, `hsl(${DUMB_HUE}, 90%, 38%)`);
    ctx.fillStyle = grad;
    roundRect(ctx, px, cy - (plateH * pulse) / 2, plateW, plateH * pulse, plateW * 0.22);
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.lineWidth = Math.max(1, r * 0.08);
    ctx.stroke();
  };

  const barX = cx - barW / 2;
  ctx.fillStyle = `hsl(${DUMB_HUE}, 80%, 72%)`;
  roundRect(ctx, barX, cy - barH / 2, barW, barH, barH / 2);
  ctx.fill();
  drawPlate(barX - plateW * 0.72);
  drawPlate(barX + barW - plateW * 0.28);
  ctx.shadowBlur = 0;
  ctx.restore();
}

function easeOutCubic(t: number): number {
  const u = 1 - t;
  return 1 - u * u * u;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const u = t - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
}

function drawImpactFx(
  ctx: CanvasRenderingContext2D,
  fx: ImpactFx,
  cellW: number,
  cellH: number,
  nowMs: number,
): boolean {
  if (fx.bornAtMs <= 0) fx.bornAtMs = nowMs;
  const age = Math.max(0, nowMs - fx.bornAtMs);
  if (age >= IMPACT_LIFE_MS) return false;

  // Choque visual concentrado no início; o banner do número dura os 2s
  const punchT = Math.min(1, age / 420);
  const punchFade = 1 - easeOutCubic(punchT);
  const cx = (fx.foodX + FOOD_CELLS / 2) * cellW;
  const cy = (fx.foodY + FOOD_CELLS / 2) * cellH;
  const base = Math.min(cellW, cellH) * FOOD_CELLS;

  // Haltere “explode” no ponto da colisão
  const smash = Math.min(1, age / 160);
  const dumbScale = 1 + easeOutCubic(smash) * 1.35;
  const dumbFade = Math.max(0, 1 - smash);
  if (dumbFade > 0.02) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(smash * 0.55);
    ctx.scale(dumbScale, dumbScale);
    ctx.globalAlpha = dumbFade;
    drawNeonDumbbell(ctx, 0, 0, base, base, age / 1000);
    ctx.restore();
  }

  if (punchFade > 0.02) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const flash = Math.max(0, 1 - age / 220);
    if (flash > 0.02) {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, base * 1.35);
      g.addColorStop(0, `rgba(255, 255, 245, ${flash})`);
      g.addColorStop(0.25, `rgba(255, 210, 120, ${flash * 0.95})`);
      g.addColorStop(0.55, `rgba(255, 120, 20, ${flash * 0.55})`);
      g.addColorStop(1, 'rgba(255, 80, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, base * 1.35, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < 3; i++) {
      const local = Math.min(1, Math.max(0, (punchT - i * 0.08) / 0.7));
      if (local <= 0) continue;
      const radius = base * (0.18 + easeOutCubic(local) * 1.35);
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = `hsla(${28 + i * 10}, 100%, ${78 - i * 6}%, ${punchFade * (1 - local)})`;
      ctx.lineWidth = Math.max(2.5, base * (0.12 - local * 0.07));
      ctx.stroke();
    }

    const star = Math.max(0, 1 - age / 320);
    if (star > 0.02) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(age * 0.01);
      ctx.strokeStyle = `rgba(255, 248, 220, ${star})`;
      ctx.lineWidth = Math.max(3, base * 0.08);
      ctx.lineCap = 'round';
      const arm = base * (0.35 + (1 - star) * 0.55);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * base * 0.08, Math.sin(a) * base * 0.08);
        ctx.lineTo(Math.cos(a) * arm, Math.sin(a) * arm);
        ctx.stroke();
      }
      ctx.restore();
    }

    const rays = 14;
    for (let i = 0; i < rays; i++) {
      const ang = (i / rays) * Math.PI * 2 + fx.number * 0.37;
      const len = base * (0.4 + easeOutCubic(Math.min(1, punchT * 1.6)) * 1.1);
      const alpha = punchFade * (1 - punchT * 0.85);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * base * 0.1, cy + Math.sin(ang) * base * 0.1);
      ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
      ctx.strokeStyle = `hsla(${32 + (i % 4) * 10}, 100%, 72%, ${alpha})`;
      ctx.lineWidth = Math.max(2, base * 0.05);
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2 + fx.number * 0.2;
      const dist = base * (0.12 + easeOutCubic(punchT) * (0.75 + (i % 4) * 0.1));
      const pr = Math.max(2, base * 0.07 * (1 - punchT * 0.85));
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, pr, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${36 + i * 4}, 100%, 75%, ${punchFade})`;
      ctx.fill();
    }

    ctx.restore();
  }

  return true;
}

/**
 * Número do haltere no centro do campo, como fundo da grade (2s).
 * Sem chip / barra — só o dígito grande e bem opaco.
 */
function drawCenterGridNumber(
  ctx: CanvasRenderingContext2D,
  fx: ImpactFx,
  playX: number,
  playY: number,
  playW: number,
  playH: number,
  nowMs: number,
): void {
  if (fx.bornAtMs <= 0) fx.bornAtMs = nowMs;
  const age = Math.max(0, nowMs - fx.bornAtMs);
  if (age >= IMPACT_LIFE_MS) return;

  const t = age / IMPACT_LIFE_MS;
  const enter = easeOutBack(Math.min(1, age / 260));
  const exit = t < 0.82 ? 1 : 1 - easeOutCubic((t - 0.82) / 0.18);
  // Fundo da grade: bem transparente (~28%)
  const alpha = Math.max(0, Math.min(1, 0.28 * enter * exit));
  if (alpha < 0.02) return;

  const cx = playX + playW / 2;
  const cy = playY + playH / 2;
  const fontPx = Math.min(playW, playH) * (0.62 + enter * 0.12);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.scale(0.88 + enter * 0.14, 0.88 + enter * 0.14);
  ctx.font = `900 ${fontPx}px system-ui,sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.lineWidth = Math.max(3, fontPx * 0.045);
  ctx.strokeStyle = 'rgba(20, 8, 0, 0.35)';
  ctx.fillStyle = '#ff8a1a';
  ctx.shadowBlur = 0;
  const label = String(fx.number);
  ctx.strokeText(label, 0, 0);
  ctx.fillText(label, 0, 0);
  ctx.restore();
}

export function paint(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  time: number,
  alpha: number,
): void {
  const g = state.grid;
  const { cssW, cssH, cols, rows, cellW, cellH } = g;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.fillStyle = '#0f0818';
  ctx.fillRect(0, 0, cssW, cssH);

  // Tremor de câmera no impacto cobra × halter
  if (state.impactFx) {
    if (state.impactFx.bornAtMs <= 0) state.impactFx.bornAtMs = time;
    const age = Math.max(0, time - state.impactFx.bornAtMs);
    if (age < 280) {
      const mag = (1 - age / 280) * Math.min(cellW, cellH) * 0.55;
      ctx.translate(Math.sin(age * 1.35) * mag, Math.cos(age * 1.7) * mag);
    }
  }

  const p = g.play;
  const bx = p.minX * cellW;
  const by = p.minY * cellH;
  const bw = (p.maxX - p.minX + 1) * cellW;
  const bh = (p.maxY - p.minY + 1) * cellH;
  drawPlayfieldBg(ctx, bx, by, bw, bh);

  // Número atrás da grade (fundo do campo), sincronizado com o impacto
  if (state.impactFx) {
    drawCenterGridNumber(ctx, state.impactFx, bx, by, bw, bh, time);
  }

  ctx.strokeStyle = GRID_LINE;
  ctx.lineWidth = 1;
  for (let x = 0; x <= cols; x++) {
    const px = x * cellW;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, cssH);
    ctx.stroke();
  }
  for (let y = 0; y <= rows; y++) {
    const py = y * cellH;
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(cssW, py);
    ctx.stroke();
  }

  ctx.save();
  ctx.strokeStyle = PERFECT_ORANGE_HOT;
  ctx.lineWidth = Math.max(2, Math.min(cellW, cellH) * 0.14);
  ctx.shadowColor = BORDER_GLOW;
  ctx.shadowBlur = 10;
  ctx.strokeRect(bx + ctx.lineWidth / 2, by + ctx.lineWidth / 2, bw - ctx.lineWidth, bh - ctx.lineWidth);
  ctx.shadowBlur = 0;
  ctx.restore();

  const showFood =
    state.alive &&
    !state.paused &&
    state.collected < state.cfg.targetCoins;
  if (showFood) {
    const fx0 = state.food.x * cellW;
    const fy0 = state.food.y * cellH;
    const fW = cellW * FOOD_CELLS;
    const fH = cellH * FOOD_CELLS;
    const bounce = Math.sin(time / 180) * Math.min(cellW, cellH) * 0.04;
    drawNeonDumbbell(
      ctx,
      fx0 + fW / 2,
      fy0 + fH / 2 + bounce,
      fW,
      fH,
      time / 1000,
    );
  }

  renderSnake(ctx, state, alpha, time);

  if (state.impactFx) {
    const alive = drawImpactFx(ctx, state.impactFx, cellW, cellH, time);
    if (!alive) state.impactFx = null;
  }

  // HUD e banner do número ficam estáveis (sem tremor de câmera)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  ctx.font = `bold ${Math.max(12, Math.min(18, cssW / 28))}px system-ui,sans-serif`;
  ctx.fillStyle = PERFECT_ORANGE_HOT;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`HALTERES ${state.collected}/${state.cfg.targetCoins}`, 10, 8);
  ctx.textAlign = 'right';
  const sec = Math.max(0, state.timeLeftMs / 1000);
  ctx.fillStyle = sec < 10 ? '#ff6b8a' : PERFECT_ORANGE;
  ctx.fillText(`${sec.toFixed(0)}s`, cssW - 10, 8);

  if (state.userPaused && state.alive && !state.paused && state.countdownMs <= 0) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${Math.max(16, cssW / 18)}px system-ui,sans-serif`;
    ctx.fillStyle = 'rgba(255, 138, 26, 0.88)';
    ctx.shadowColor = 'rgba(240, 112, 0, 0.45)';
    ctx.shadowBlur = 12;
    ctx.fillText('PAUSADO', cssW / 2, cssH * 0.42);
    ctx.shadowBlur = 0;
  }

  if (state.paused && state.collected >= state.cfg.targetCoins) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${Math.max(20, cssW / 14)}px system-ui,sans-serif`;
    ctx.fillStyle = 'rgba(80, 255, 160, 0.92)';
    ctx.shadowColor = 'rgba(80, 255, 160, 0.5)';
    ctx.shadowBlur = 16;
    ctx.fillText('MISSÃO OK!', cssW / 2, cssH / 2);
    ctx.shadowBlur = 0;
  }
}

export { clearSnakeTrail };