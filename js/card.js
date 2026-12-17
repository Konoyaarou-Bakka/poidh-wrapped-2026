/**
 * Client-side HTML5 Canvas PNG Share Card generator for poidh Wrapped 2026.
 * Renders crisp 1200x675 (X / 16:9) and 1200x900 (Farcaster / 4:3) cards.
 */

import { CHAIN_META, formatWeiToEth, shortenAddress } from './wrapped.js';

function roundRect(ctx, x, y, w, h, r) {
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

function drawPill(ctx, x, y, text, fill, stroke, textColor) {
  ctx.font = '600 20px system-ui, -apple-system, sans-serif';
  const padX = 16;
  const w = ctx.measureText(text).width + padX * 2;
  const h = 38;
  roundRect(ctx, x, y, w, h, 19);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.fillStyle = textColor;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + padX, y + h / 2 + 1);
  return w;
}

function truncateText(ctx, text, maxW) {
  const s = String(text || '');
  if (ctx.measureText(s).width <= maxW) return s;
  let out = s;
  while (out.length > 3 && ctx.measureText(`${out}…`).width > maxW) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

export function renderShareCard(canvas, wrapped, format = 'x') {
  const width = 1200;
  const height = format === 'farcaster' ? 900 : 675;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const isTall = format === 'farcaster';

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#070912');
  bg.addColorStop(0.55, '#0e1326');
  bg.addColorStop(1, '#120d1f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Ambient glows
  const glow1 = ctx.createRadialGradient(180, 120, 10, 180, 120, 420);
  glow1.addColorStop(0, 'rgba(255, 90, 95, 0.24)');
  glow1.addColorStop(1, 'rgba(255, 90, 95, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, width, height);

  const glow2 = ctx.createRadialGradient(width - 140, height - 120, 10, width - 140, height - 120, 460);
  glow2.addColorStop(0, 'rgba(59, 130, 246, 0.25)');
  glow2.addColorStop(1, 'rgba(59, 130, 246, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, width, height);

  // Subtle dot grid
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let gx = 40; gx < width; gx += 36) {
    for (let gy = 40; gy < height; gy += 36) {
      ctx.fillRect(gx, gy, 2, 2);
    }
  }

  // Outer frame
  roundRect(ctx, 28, 28, width - 56, height - 56, 26);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Header row
  const pad = 64;
  ctx.textBaseline = 'alphabetic';
  const pw = drawPill(ctx, pad, 58, 'poidh WRAPPED 2026', 'rgba(255, 90, 95, 0.16)', 'rgba(255, 90, 95, 0.55)', '#ff8b8f');
  drawPill(ctx, pad + pw + 14, 58, wrapped.archetype.title, 'rgba(45, 224, 165, 0.14)', 'rgba(45, 224, 165, 0.45)', '#6ef3c4');

  // Chain tags right
  ctx.font = '600 18px ui-monospace, SFMono-Regular, monospace';
  ctx.fillStyle = '#94a3b8';
  const chainText = 'Base · Arbitrum · Ethereum';
  const cw = ctx.measureText(chainText).width;
  ctx.fillText(chainText, width - pad - cw, 84);

  // Identity block
  ctx.font = '800 46px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#f8fafc';
  const titleStr = truncateText(ctx, wrapped.displayName, width - pad * 2 - 40);
  ctx.fillText(titleStr, pad, 160);

  ctx.font = '500 20px ui-monospace, SFMono-Regular, monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(`${wrapped.address}  (${shortenAddress(wrapped.address)})`, pad, 194);

  const s = wrapped.stats;

  if (s.isEmpty2026) {
    // Graceful Day-Zero card
    roundRect(ctx, pad, 232, width - pad * 2, isTall ? 420 : 270, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = '700 34px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText('2026: A Blank Canvas on poidh', pad + 36, 305);

    ctx.font = '400 23px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('No bounties, claims, or comments recorded in UTC 2026 yet.', pad + 36, 355);
    ctx.fillText('Every open bounty across Base, Arbitrum & Mainnet awaits your first proof.', pad + 36, 392);
  } else {
    // 6-card KPI grid
    const metrics = [
      { label: 'BOUNTIES CREATED', val: String(s.bountiesCreated), accent: '#ff7b7f' },
      { label: 'BOUNTIES FUNDED', val: String(s.bountiesFunded), accent: '#60a5fa' },
      { label: 'CLAIMS SUBMITTED', val: String(s.claimsSubmitted), accent: '#38bdf8' },
      { label: 'CLAIMS WON', val: `${s.claimsWon} (${s.winRatePct}%)`, accent: '#34d399' },
      { label: 'ETH CONTRIBUTED', val: `${s.ethContributedFormatted} ETH`, accent: '#a78bfa' },
      { label: 'ETH EARNED (GROSS)', val: `${s.ethEarnedFormatted} ETH`, accent: '#fbbf24' },
    ];

    const gridTop = 228;
    const cols = 3;
    const gap = 20;
    const boxW = (width - pad * 2 - gap * (cols - 1)) / cols;
    const boxH = isTall ? 156 : 132;

    metrics.forEach((m, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const bx = pad + col * (boxW + gap);
      const by = gridTop + row * (boxH + gap);

      roundRect(ctx, bx, by, boxW, boxH, 18);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Top accent strip
      roundRect(ctx, bx + 18, by + 16, 44, 5, 3);
      ctx.fillStyle = m.accent;
      ctx.fill();

      ctx.font = '700 15px ui-monospace, SFMono-Regular, monospace';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(m.label, bx + 18, by + 48);

      ctx.font = `800 ${isTall ? 40 : 34}px system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(truncateText(ctx, m.val, boxW - 36), bx + 18, by + (isTall ? 112 : 100));
    });

    if (isTall) {
      // Extra monthly pulse & chain breakdown panel for Farcaster 4:3 card
      const panelY = 582;
      const panelW = width - pad * 2;
      roundRect(ctx, pad, panelY, panelW, 198, 20);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.stroke();

      ctx.font = '700 16px ui-monospace, SFMono-Regular, monospace';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('2026 MONTHLY CADENCE & CHAIN FOOTPRINT', pad + 26, panelY + 34);

      const maxM = Math.max(1, ...wrapped.monthly.map((m) => m.total));
      const barBaseY = panelY + 146;
      const barMaxH = 82;
      const chartW = 540;
      const barW = 28;
      const barStep = chartW / 12;

      wrapped.monthly.forEach((m, idx) => {
        const bx = pad + 26 + idx * barStep;
        const bh = Math.max(6, Math.round((m.total / maxM) * barMaxH));
        roundRect(ctx, bx, barBaseY - bh, barW, bh, 6);
        ctx.fillStyle = m.total > 0 ? '#ff5a5f' : 'rgba(255,255,255,0.1)';
        ctx.fill();
        ctx.font = '600 13px ui-monospace, monospace';
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(m.label[0], bx + 9, barBaseY + 20);
      });

      // Chain breakdown on right half
      const rx = pad + 610;
      ['base', 'arbitrum', 'mainnet'].forEach((ch, idx) => {
        const cy = panelY + 68 + idx * 42;
        const k = wrapped.chains[ch];
        ctx.fillStyle = CHAIN_META[ch].color;
        ctx.beginPath();
        ctx.arc(rx + 8, cy - 6, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '700 18px system-ui, sans-serif';
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(CHAIN_META[ch].label, rx + 26, cy);
        ctx.font = '500 16px ui-monospace, monospace';
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(
          `${k.bountiesFunded} funded · ${k.claimsWon}/${k.claimsSubmitted} won · ${formatWeiToEth(k.ethEarnedWei, 4)}Ξ`,
          rx + 128,
          cy,
        );
      });
    }
  }

  // Footer
  const footerY = height - 54;
  ctx.font = '600 18px ui-monospace, SFMono-Regular, monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('poidh.xyz/base/bounty/1592  ·  Mainnet + Arbitrum + Base (v2 & v3, 2026 UTC)', pad, footerY);

  const badgeRight = s.hasV2ActivityIn2026 ? 'Includes 2026 v2 & v3' : 'Read-Only Verified';
  const brw = ctx.measureText(badgeRight).width;
  ctx.fillStyle = '#34d399';
  ctx.fillText(badgeRight, width - pad - brw, footerY);
}
