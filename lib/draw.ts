/**
 * All canvas painting for the lab: the vat, the portal, and the little guys.
 *
 * Nothing in here is authoritative — it renders whatever positions it is
 * handed. Grotesque but cartoon: lumpy, googly, never gory.
 */

export interface Palette {
  hue: number;
}

export function hueForRacer(i: number): number {
  // Spread around the wheel but keep landing near the sickly greens/violets.
  return (i * 47 + 96) % 360;
}

export interface TrackGeometry {
  vatW: number;
  portalW: number;
  startX: number;
  endX: number;
  laneH: number;
  /** top inset, so the first lane's crown and label are never clipped */
  padY: number;
}

export function geometry(width: number, height: number, lanes: number): TrackGeometry {
  const vatW = Math.max(38, Math.min(72, width * 0.15));
  const portalW = Math.max(40, Math.min(78, width * 0.17));
  const padY = 8;
  return {
    vatW,
    portalW,
    startX: vatW * 0.58,
    endX: width - portalW * 0.52,
    laneH: (height - padY * 2) / Math.max(1, lanes),
    padY,
  };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function drawBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#07100c');
  g.addColorStop(0.55, '#0a0b14');
  g.addColorStop(1, '#0d0718');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.86, h * 0.5, 4, w * 0.86, h * 0.5, Math.max(w, h) * 0.62);
  glow.addColorStop(0, 'rgba(176,108,255,0.24)');
  glow.addColorStop(1, 'rgba(176,108,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
}

export function drawLanes(ctx: CanvasRenderingContext2D, w: number, h: number, lanes: number, geo: TrackGeometry) {
  ctx.save();
  ctx.strokeStyle = 'rgba(124,255,155,0.10)';
  ctx.lineWidth = 1;
  ctx.setLineDash([5, 7]);
  for (let i = 1; i < lanes; i++) {
    const y = Math.round(geo.padY + i * geo.laneH) + 0.5;
    ctx.beginPath();
    ctx.moveTo(geo.vatW, y);
    ctx.lineTo(w - geo.portalW * 0.4, y);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawVat(ctx: CanvasRenderingContext2D, h: number, geo: TrackGeometry, t: number, animate: boolean) {
  const w = geo.vatW;
  ctx.save();

  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, 'rgba(18,58,36,0.95)');
  g.addColorStop(0.7, 'rgba(38,120,64,0.75)');
  g.addColorStop(1, 'rgba(124,255,155,0.10)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Bubbles. Decorative only, so a shared clock is not required.
  ctx.fillStyle = 'rgba(190,255,205,0.35)';
  const count = Math.max(8, Math.floor(h / 26));
  for (let i = 0; i < count; i++) {
    const seed = i * 0.618;
    const speed = 0.018 + (seed % 0.4) * 0.05;
    const phase = animate ? (t * speed + i * 130) % (h + 60) : (i * 97) % h;
    const y = h - phase;
    const x = 6 + ((i * 37) % Math.max(1, w - 14));
    const r = 1.4 + ((i * 13) % 5) * 0.6;
    ctx.globalAlpha = 0.15 + 0.35 * (1 - phase / (h + 60));
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.strokeStyle = 'rgba(124,255,155,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w - 1, 0);
  ctx.lineTo(w - 1, h);
  ctx.stroke();
  ctx.restore();
}

export function drawPortal(ctx: CanvasRenderingContext2D, w: number, h: number, geo: TrackGeometry, t: number, animate: boolean) {
  const x = w - geo.portalW;
  const cx = x + geo.portalW * 0.55;
  const pulse = animate ? 0.5 + 0.5 * Math.sin(t * 0.004) : 0.6;

  ctx.save();
  const g = ctx.createLinearGradient(x, 0, w, 0);
  g.addColorStop(0, 'rgba(176,108,255,0.05)');
  g.addColorStop(0.6, `rgba(176,108,255,${0.28 + pulse * 0.18})`);
  g.addColorStop(1, `rgba(233,196,255,${0.5 + pulse * 0.25})`);
  ctx.fillStyle = g;
  ctx.fillRect(x, 0, geo.portalW, h);

  ctx.strokeStyle = `rgba(233,196,255,${0.35 + pulse * 0.4})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const rx = geo.portalW * (0.16 + i * 0.12) * (1 + pulse * 0.08);
    ctx.beginPath();
    ctx.ellipse(cx, h / 2, rx, h * (0.3 + i * 0.1), 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.translate(cx, h / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = `rgba(245,225,255,${0.7 + pulse * 0.3})`;
  const fs = Math.max(9, Math.min(15, geo.portalW * 0.24));
  ctx.font = `700 ${fs}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const spaced = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ('letterSpacing' in spaced) spaced.letterSpacing = '2px';
  ctx.fillText('DRAFT PORTAL', 0, 0);
  ctx.restore();
}

export interface GremlinOptions {
  x: number;
  y: number;
  /** body radius in px */
  size: number;
  hue: number;
  /** ms, drives the wobble */
  t: number;
  /** 0..1 how hard it is scrambling */
  effort: number;
  isLeader: boolean;
  finished: boolean;
  animate: boolean;
  label: string;
  /** right edge the label must stay inside */
  maxX: number;
  /** rank badge shown once finished */
  place?: number;
}

export function drawGremlin(ctx: CanvasRenderingContext2D, o: GremlinOptions) {
  const { x, y, size: s, hue } = o;
  const wob = o.animate ? Math.sin(o.t * 0.012 + hue) : 0;
  const squash = 1 + wob * 0.11 * (0.4 + o.effort);
  const rx = s * squash;
  const ry = s / squash;
  const bob = o.animate ? Math.sin(o.t * 0.014 + hue * 0.7) * s * 0.12 * (0.3 + o.effort) : 0;
  const cy = y + bob;

  ctx.save();

  // slime trail — sells the scramble without costing a frame
  if (o.animate && o.effort > 0.5 && !o.finished) {
    for (let k = 1; k <= 3; k++) {
      ctx.fillStyle = `hsla(${hue} 60% 62% / ${0.16 / k})`;
      ctx.beginPath();
      ctx.ellipse(x - s * (0.85 + k * 0.75), cy + s * 0.1, s * (0.7 - k * 0.13), s * (0.45 - k * 0.08), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + s * 1.05, s * 0.85, s * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();

  const skin = `hsl(${hue} 42% 78%)`;
  const shade = `hsl(${hue} 48% 58%)`;

  // limbs first so they sit behind the body
  ctx.strokeStyle = shade;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.6, s * 0.17);
  const flail = o.animate ? Math.sin(o.t * 0.03 + hue) : 0.3;
  const flail2 = o.animate ? Math.sin(o.t * 0.03 + hue + 2.1) : -0.3;
  // arms
  ctx.beginPath();
  ctx.moveTo(x - rx * 0.5, cy);
  ctx.lineTo(x - rx * 1.15, cy - s * 0.55 * flail);
  ctx.moveTo(x + rx * 0.5, cy);
  ctx.lineTo(x + rx * 1.15, cy - s * 0.55 * flail2);
  ctx.stroke();
  // legs
  ctx.lineWidth = Math.max(1.8, s * 0.2);
  ctx.beginPath();
  ctx.moveTo(x - rx * 0.32, cy + ry * 0.6);
  ctx.lineTo(x - rx * 0.5, cy + ry * 1.15 + s * 0.2 * flail2);
  ctx.moveTo(x + rx * 0.32, cy + ry * 0.6);
  ctx.lineTo(x + rx * 0.5, cy + ry * 1.15 + s * 0.2 * flail);
  ctx.stroke();

  // lumpy body
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(x, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - rx * 0.62, cy - ry * 0.35, s * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + rx * 0.55, cy + ry * 0.42, s * 0.26, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = `hsl(${hue} 40% 40%)`;
  ctx.lineWidth = Math.max(1, s * 0.09);
  ctx.beginPath();
  ctx.ellipse(x, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();

  // googly eyes — pupils lag behind the body, which is the whole joke
  const eyeR = s * 0.34;
  const eyeY = cy - ry * 0.22;
  const lag = o.animate ? Math.sin(o.t * 0.012 + hue) * eyeR * 0.3 : 0;
  for (const dx of [-rx * 0.36, rx * 0.4]) {
    ctx.fillStyle = '#f6fff2';
    ctx.beginPath();
    ctx.arc(x + dx, eyeY, eyeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#10130f';
    ctx.beginPath();
    ctx.arc(x + dx + eyeR * 0.35 + lag, eyeY + lag * 0.4, eyeR * 0.46, 0, Math.PI * 2);
    ctx.fill();
  }

  // mouth + the one snaggle tooth
  const mouthY = cy + ry * 0.42;
  ctx.strokeStyle = '#2a1d24';
  ctx.lineWidth = Math.max(1, s * 0.1);
  ctx.beginPath();
  ctx.arc(x + rx * 0.05, mouthY, s * 0.3, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.fillStyle = '#fdfff6';
  ctx.beginPath();
  ctx.moveTo(x + rx * 0.12, mouthY + s * 0.02);
  ctx.lineTo(x + rx * 0.3, mouthY + s * 0.04);
  ctx.lineTo(x + rx * 0.2, mouthY + s * 0.36);
  ctx.closePath();
  ctx.fill();

  // crown
  if (o.isLeader) {
    const flicker = o.animate ? 0.55 + 0.45 * Math.abs(Math.sin(o.t * 0.02)) : 1;
    ctx.fillStyle = `rgba(255,214,92,${flicker})`;
    const cw = s * 0.9;
    const ch = s * 0.44;
    const top = cy - ry - ch * 0.95;
    ctx.beginPath();
    ctx.moveTo(x - cw / 2, top + ch);
    ctx.lineTo(x - cw / 2, top);
    ctx.lineTo(x - cw / 4, top + ch * 0.5);
    ctx.lineTo(x, top);
    ctx.lineTo(x + cw / 4, top + ch * 0.5);
    ctx.lineTo(x + cw / 2, top);
    ctx.lineTo(x + cw / 2, top + ch);
    ctx.closePath();
    ctx.fill();
  }

  // Name sits beside the body, not above it: at 16 lanes there is no vertical
  // room, and this also keeps it clear of the crown.
  const fs = Math.max(9, Math.min(13, s * 0.72));
  ctx.font = `700 ${fs}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(4,8,6,0.9)';
  if (o.label) {
    const gap = s * 0.55 + 4;
    const width = ctx.measureText(o.label).width;
    const fitsRight = x + gap + width < o.maxX - 2;
    ctx.textAlign = fitsRight ? 'left' : 'right';
    const lx = fitsRight ? x + gap : x - gap;
    ctx.strokeText(o.label, lx, cy);
    ctx.fillStyle = o.finished ? '#ffd65c' : '#e9ffe9';
    ctx.fillText(o.label, lx, cy);
  }

  if (o.finished && o.place) {
    ctx.font = `900 ${fs}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd65c';
    ctx.strokeText(`#${o.place}`, x - s * 0.55 - 4, cy);
    ctx.fillText(`#${o.place}`, x - s * 0.55 - 4, cy);
  }

  ctx.restore();
}

export function drawCountdown(ctx: CanvasRenderingContext2D, w: number, h: number, text: string, pulse: number) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,8,6,0.55)';
  ctx.fillRect(0, 0, w, h);
  const size = Math.min(w * 0.34, h * 0.55, 190);
  ctx.font = `900 ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(124,255,155,0.9)';
  ctx.shadowBlur = 34;
  ctx.fillStyle = `rgba(214,255,224,${0.65 + pulse * 0.35})`;
  ctx.fillText(text, w / 2, h / 2);
  ctx.restore();
}

export { roundRect };
