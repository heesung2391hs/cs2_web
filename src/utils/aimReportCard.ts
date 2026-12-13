export interface ReportDecal {
  x: number;
  y: number;
  type: 'bullet' | 'hit';
  bulletIndex?: number;
}

export interface ReportTarget {
  id?: number;
  x: number;
  y: number;
  radius: number;
  status: 'hit' | 'active';
}

export interface AimReportPayload {
  mode: 'flick' | 'spray';
  mapName: string;
  accentColor: string;
  rankTitle: string;
  rankTier: string;
  rankColor: string;
  canvasWidth: number;
  canvasHeight: number;
  decals: ReportDecal[];
  targets?: ReportTarget[];
  // Flick fields
  durationSec?: number;
  score?: number;
  accuracy?: number;
  shotsHit?: number;
  shotsFired?: number;
  kps?: string;
  avgReaction?: number;
  maxCombo?: number;
  // Spray fields
  sprayMatchScore?: number;
  sprayPixelVariance?: number;
  sprayHitsOnTarget?: number;
  sprayRoundsFired?: number;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function generateAimReportImage(payload: AimReportPayload): string {
  const W = 1200;
  const H = 675;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const isFlick = payload.mode === 'flick';
  const modeAccent = isFlick ? '#F59E0B' : '#38BDF8';

  // 1. Background
  ctx.fillStyle = '#090B10';
  ctx.fillRect(0, 0, W, H);

  // Subtle background grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= W; gx += 40) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, H);
    ctx.stroke();
  }
  for (let gy = 0; gy <= H; gy += 40) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(W, gy);
    ctx.stroke();
  }

  // Outer frame & top highlight bar
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, W - 40, H - 40);

  ctx.fillStyle = modeAccent;
  ctx.fillRect(20, 20, W - 40, 5);

  // 2. Top Header Metadata
  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.fillStyle = modeAccent;
  ctx.textAlign = 'left';
  ctx.fillText('COUNTER-STRIKE 2 · AK-47 AIM REPORT', 56, 68);

  const nowStr = new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());

  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillStyle = '#9CA3AF';
  ctx.textAlign = 'right';
  ctx.fillText(`${payload.mapName.toUpperCase()}  ·  ${nowStr}`, W - 56, 68);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(56, 90);
  ctx.lineTo(W - 56, 90);
  ctx.stroke();

  // 3. Left Section: Mode Subtitle & Rank Hero
  ctx.textAlign = 'left';
  ctx.font = '600 17px "JetBrains Mono", monospace';
  ctx.fillStyle = '#9CA3AF';
  ctx.fillText(
    isFlick
      ? `GRID FLICK (${payload.durationSec ?? 10}s)`
      : `SPRAY TRACER (${payload.sprayRoundsFired ?? 30} ROUNDS)`,
    56,
    134
  );

  ctx.font = '800 44px "Barlow Condensed", "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = payload.rankColor || modeAccent;
  ctx.fillText(payload.rankTitle, 56, 188);

  // Tier tag
  ctx.font = '700 18px "JetBrains Mono", monospace';
  const tierText = `TIER ${payload.rankTier}`;
  drawRoundedRect(ctx, 56, 206, 128, 34, 6);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fill();
  ctx.strokeStyle = payload.rankColor || modeAccent;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.fillText(tierText, 56 + 64, 229);

  if (isFlick && typeof payload.maxCombo === 'number') {
    ctx.textAlign = 'left';
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.fillStyle = '#D1D5DB';
    ctx.fillText(`MAX COMBO ${payload.maxCombo}x  ·  HITS ${payload.shotsHit ?? 0}/${payload.shotsFired ?? 0}`, 202, 229);
  } else if (!isFlick) {
    ctx.textAlign = 'left';
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.fillStyle = '#D1D5DB';
    ctx.fillText('AK-47 600 RPM T-PATTERN CONTROL', 202, 229);
  }

  // 4. 2x2 Stat Grid Cards
  const stats = isFlick
    ? [
        { label: '최종 점수 (SCORE)', value: `${(payload.score ?? 0).toLocaleString()}`, color: '#FFFFFF' },
        { label: '명중률 (ACCURACY)', value: `${payload.accuracy ?? 0}%`, color: '#F59E0B' },
        { label: '초당 타격 (KPS)', value: `${payload.kps ?? '0.00'}/s`, color: '#38BDF8' },
        { label: '평균 반응속도', value: `${payload.avgReaction ?? 0} ms`, color: '#FFFFFF' },
      ]
    : [
        { label: '반동 일치율 (CONTROL)', value: `${payload.sprayMatchScore ?? 0}%`, color: '#38BDF8' },
        { label: '유효 타격 (ON TARGET)', value: `${payload.sprayHitsOnTarget ?? 0} / ${payload.sprayRoundsFired ?? 30}`, color: '#F59E0B' },
        { label: '평균 탄착 오차', value: `±${payload.sprayPixelVariance ?? 0} px`, color: '#FFFFFF' },
        { label: '사격 탄약 (ROUNDS)', value: `${payload.sprayRoundsFired ?? 0} 발`, color: '#D1D5DB' },
      ];

  const cardW = 326;
  const cardH = 142;
  const gapX = 22;
  const gapY = 20;
  const startX = 56;
  const startY = 266;

  stats.forEach((st, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cx = startX + col * (cardW + gapX);
    const cy = startY + row * (cardH + gapY);

    drawRoundedRect(ctx, cx, cy, cardW, cardH, 10);
    ctx.fillStyle = '#10131B';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.font = '600 15px "JetBrains Mono", "Malgun Gothic", sans-serif';
    ctx.fillStyle = '#9CA3AF';
    ctx.fillText(st.label, cx + 24, cy + 42);

    ctx.font = '700 44px "JetBrains Mono", sans-serif';
    ctx.fillStyle = st.color;
    ctx.fillText(st.value, cx + 24, cy + 104);
  });

  // 5. Right Panel: Actual Shot Dispersion / Spray Grouping Replay
  const panelX = 762;
  const panelY = 120;
  const panelW = 382;
  const panelH = 450;

  drawRoundedRect(ctx, panelX, panelY, panelW, panelH, 12);
  ctx.fillStyle = '#0D1018';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = '700 14px "JetBrains Mono", monospace';
  ctx.fillStyle = modeAccent;
  ctx.fillText(isFlick ? 'SHOT DISTRIBUTION' : 'SPRAY GROUPING', panelX + 22, panelY + 34);

  ctx.textAlign = 'right';
  ctx.font = '500 12px "JetBrains Mono", monospace';
  ctx.fillStyle = '#9CA3AF';
  const targetCount = payload.targets?.length ?? 0;
  ctx.fillText(
    isFlick && targetCount > 0
      ? `${targetCount} TARGETS · ${payload.decals.length} SHOTS`
      : `${payload.decals.length} SHOTS`,
    panelX + panelW - 22,
    panelY + 34
  );

  // Inner plot box
  const plotX = panelX + 20;
  const plotY = panelY + 52;
  const plotW = panelW - 40;
  const plotH = panelH - 96;

  drawRoundedRect(ctx, plotX, plotY, plotW, plotH, 8);
  ctx.fillStyle = '#07090D';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.rect(plotX, plotY, plotW, plotH);
  ctx.clip();

  const plotCx = plotX + plotW / 2;
  const plotCy = plotY + plotH / 2;

  if (isFlick) {
    const safeCw = Math.max(1, payload.canvasWidth);
    const safeCh = Math.max(1, payload.canvasHeight);
    const innerW = plotW - 24;
    const innerH = plotH - 24;
    const uniformScale = Math.min(innerW / safeCw, innerH / safeCh);
    const drawW = safeCw * uniformScale;
    const drawH = safeCh * uniformScale;
    const originX = plotX + (plotW - drawW) / 2;
    const originY = plotY + (plotH - drawH) / 2;

    // Arena viewport frame (1:1 aspect ratio with live canvas)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.02)';
    ctx.fillRect(originX, originY, drawW, drawH);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.strokeRect(originX, originY, drawW, drawH);

    // Center crosshair reference
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.beginPath();
    ctx.moveTo(originX + drawW / 2, originY);
    ctx.lineTo(originX + drawW / 2, originY + drawH);
    ctx.moveTo(originX, originY + drawH / 2);
    ctx.lineTo(originX + drawW, originY + drawH / 2);
    ctx.stroke();

    // Arena caption
    ctx.textAlign = 'left';
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#6B7280';
    ctx.fillText(`ARENA ${Math.round(safeCw)}×${Math.round(safeCh)}`, originX + 4, originY - 8);

    // Layer 1: Orange circular targets spawned during the session
    (payload.targets || []).forEach((t) => {
      const tx = originX + t.x * uniformScale;
      const ty = originY + t.y * uniformScale;
      const tr = Math.max(4, t.radius * uniformScale);

      ctx.beginPath();
      ctx.arc(tx, ty, tr, 0, Math.PI * 2);
      ctx.fillStyle =
        t.status === 'active'
          ? 'rgba(255, 153, 0, 0.24)'
          : 'rgba(255, 153, 0, 0.13)';
      ctx.fill();
      ctx.strokeStyle =
        t.status === 'active'
          ? '#FF9900'
          : 'rgba(255, 153, 0, 0.68)';
      ctx.lineWidth = t.status === 'active' ? 1.5 : 1.1;
      ctx.stroke();

      if (t.status === 'active') {
        ctx.beginPath();
        ctx.arc(tx, ty, tr * 0.42, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 153, 0, 0.65)';
        ctx.fill();
      }
    });

    // Layer 2: Shot decals (green HIT / yellow MISS)
    payload.decals.forEach((d) => {
      const px = originX + d.x * uniformScale;
      const py = originY + d.y * uniformScale;
      ctx.beginPath();
      ctx.arc(px, py, d.type === 'hit' ? 3.2 : 2.7, 0, Math.PI * 2);
      ctx.fillStyle = d.type === 'hit' ? '#22C55E' : '#FDE047';
      ctx.fill();
      ctx.strokeStyle = d.type === 'hit' ? '#FFFFFF' : 'rgba(0, 0, 0, 0.7)';
      ctx.lineWidth = 0.85;
      ctx.stroke();
    });
  } else {
    // Draw orange target zone (45px) + mid ring (30px) + red bullseye core (15px)
    const scale = 0.95;
    const rings = [
      { r: 45, fill: 'rgba(255, 153, 0, 0.16)', stroke: '#FF9900', width: 1.5 },
      { r: 30, fill: 'rgba(255, 255, 255, 0.02)', stroke: 'rgba(255, 153, 0, 0.4)', width: 1 },
      { r: 15, fill: 'rgba(239, 68, 68, 0.24)', stroke: '#EF4444', width: 1.5 },
    ];
    rings.forEach((ring) => {
      ctx.beginPath();
      ctx.arc(plotCx, plotCy, ring.r * scale, 0, Math.PI * 2);
      ctx.fillStyle = ring.fill;
      ctx.fill();
      ctx.strokeStyle = ring.stroke;
      ctx.lineWidth = ring.width;
      ctx.stroke();
    });

    const cwCenter = payload.canvasWidth / 2;
    const chCenter = payload.canvasHeight / 2;
    payload.decals.forEach((d) => {
      const px = plotCx + (d.x - cwCenter) * scale;
      const py = plotCy + (d.y - chCenter) * scale;
      ctx.beginPath();
      ctx.arc(px, py, d.type === 'hit' ? 4.2 : 3.4, 0, Math.PI * 2);
      ctx.fillStyle = d.type === 'hit' ? '#22C55E' : '#FDE047';
      ctx.fill();
      ctx.strokeStyle = d.type === 'hit' ? '#FFFFFF' : 'rgba(0, 0, 0, 0.75)';
      ctx.lineWidth = 0.85;
      ctx.stroke();
    });
  }
  ctx.restore();

  // Legend below plot (Target Circle + Hit + Miss)
  const legendY = panelY + panelH - 16;
  ctx.textAlign = 'left';
  ctx.font = '600 12px "JetBrains Mono", sans-serif';

  ctx.beginPath();
  ctx.arc(plotX + 9, legendY - 4, 5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 153, 0, 0.25)';
  ctx.fill();
  ctx.strokeStyle = '#FF9900';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#FF9900';
  ctx.fillText('TARGET', plotX + 20, legendY);

  ctx.beginPath();
  ctx.arc(plotX + 92, legendY - 4, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#22C55E';
  ctx.fill();
  ctx.fillStyle = '#22C55E';
  ctx.fillText('HIT', plotX + 102, legendY);

  ctx.beginPath();
  ctx.arc(plotX + 148, legendY - 4, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#FDE047';
  ctx.fill();
  ctx.fillStyle = '#FDE047';
  ctx.fillText(isFlick ? 'MISS' : 'SPREAD', plotX + 158, legendY);

  // 6. Footer
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.beginPath();
  ctx.moveTo(56, H - 68);
  ctx.lineTo(W - 56, H - 68);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = '500 14px "JetBrains Mono", sans-serif';
  ctx.fillStyle = '#6B7280';
  ctx.fillText('CS2 TACTICAL LAB · 1:1 CANVAS POINTER SYNC', 56, H - 38);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#9CA3AF';
  ctx.fillText('AK-47 AIM TRAINER REPORT', W - 56, H - 38);

  return canvas.toDataURL('image/png');
}
