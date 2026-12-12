// Canvas rendering for Andesite: raised stone walls over mossy terraces,
// a surveyor with a lantern, sun-seals, the golden gate, patrolling
// wisps, and the survey map that fills in as corridors are charted.

import { cellKey } from './maze.js';
import { gateOpen } from './state.js';
import { cellNoise } from './random.js';

export function boardGeometry(canvas, maze) {
  const margin = 26;
  const cell = Math.min((canvas.width - margin * 2) / maze.cols, (canvas.height - margin * 2) / maze.rows);
  const width = cell * maze.cols;
  const height = cell * maze.rows;
  return {
    cell,
    originX: (canvas.width - width) / 2,
    originY: (canvas.height - height) / 2,
    width,
    height,
  };
}

export function cellFromPoint(canvas, maze, px, py) {
  const geo = boardGeometry(canvas, maze);
  const x = Math.floor((px - geo.originX) / geo.cell);
  const y = Math.floor((py - geo.originY) / geo.cell);
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
  return { x, y };
}

function centre(geo, x, y) {
  return { cx: geo.originX + (x + 0.5) * geo.cell, cy: geo.originY + (y + 0.5) * geo.cell };
}

function roundedBar(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function drawFloor(ctx, run, geo) {
  const palette = run.terrace.palette;
  for (const cell of run.maze.cells) {
    const x = geo.originX + cell.x * geo.cell;
    const y = geo.originY + cell.y * geo.cell;
    const visited = run.visited.has(cellKey(cell.x, cell.y));
    ctx.fillStyle = visited
      ? palette.visited
      : (cell.x + cell.y) % 2 === 0 ? palette.floorA : palette.floorB;
    ctx.fillRect(x, y, geo.cell + 0.5, geo.cell + 0.5);
    // Deterministic moss speckle and a worn stone seam per tile.
    const n1 = cellNoise(run.seed, cell.x, cell.y, 1);
    const n2 = cellNoise(run.seed, cell.x, cell.y, 2);
    ctx.fillStyle = palette.moss;
    ctx.globalAlpha = visited ? 0.28 : 0.16;
    ctx.beginPath();
    ctx.arc(x + geo.cell * (0.2 + n1 * 0.6), y + geo.cell * (0.2 + n2 * 0.6), geo.cell * 0.07, 0, Math.PI * 2);
    ctx.arc(x + geo.cell * (0.15 + n2 * 0.7), y + geo.cell * (0.75 - n1 * 0.4), geo.cell * 0.045, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, geo.cell - 1, geo.cell - 1);
  }
}

function drawTrail(ctx, run, geo) {
  if (run.trail.length < 2) return;
  ctx.strokeStyle = 'rgba(242, 179, 61, 0.5)';
  ctx.lineWidth = Math.max(2, geo.cell * 0.09);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([1, geo.cell * 0.34]);
  ctx.beginPath();
  run.trail.forEach((point, i) => {
    const { cx, cy } = centre(geo, point.x, point.y);
    if (i === 0) ctx.moveTo(cx, cy);
    else ctx.lineTo(cx, cy);
  });
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawHintThread(ctx, run, geo, now) {
  if (!run.hintPath || now > run.hintUntil) return;
  const fade = Math.min(1, (run.hintUntil - now) / 900);
  ctx.strokeStyle = 'rgba(255, 217, 122,' + (0.95 * fade) + ')';
  ctx.lineWidth = Math.max(3, geo.cell * 0.16);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = '#f2b33d';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  run.hintPath.forEach((point, i) => {
    const { cx, cy } = centre(geo, point.x, point.y);
    if (i === 0) ctx.moveTo(cx, cy);
    else ctx.lineTo(cx, cy);
  });
  ctx.stroke();
  ctx.shadowBlur = 0;
}

function drawWalls(ctx, run, geo) {
  const palette = run.terrace.palette;
  const t = Math.max(5, geo.cell * 0.24);
  const segments = [];
  for (const cell of run.maze.cells) {
    const x = geo.originX + cell.x * geo.cell;
    const y = geo.originY + cell.y * geo.cell;
    if (cell.walls.n) segments.push({ x: x - t / 2, y: y - t / 2, w: geo.cell + t, h: t, horiz: true });
    if (cell.walls.w) segments.push({ x: x - t / 2, y: y - t / 2, w: t, h: geo.cell + t, horiz: false });
    if (cell.x === run.maze.cols - 1 && cell.walls.e) {
      segments.push({ x: x + geo.cell - t / 2, y: y - t / 2, w: t, h: geo.cell + t, horiz: false });
    }
    if (cell.y === run.maze.rows - 1 && cell.walls.s) {
      segments.push({ x: x - t / 2, y: y + geo.cell - t / 2, w: geo.cell + t, h: t, horiz: true });
    }
  }
  // Drop shadows first so the walls read as raised stone.
  ctx.fillStyle = palette.wallShadow;
  for (const seg of segments) roundedBar(ctx, seg.x + 3, seg.y + 5, seg.w, seg.h, t / 2);
  ctx.fillStyle = palette.wallFace;
  for (const seg of segments) roundedBar(ctx, seg.x, seg.y, seg.w, seg.h, t / 2);
  // Sunlit top edge of every wall.
  ctx.fillStyle = palette.wallTop;
  for (const seg of segments) {
    if (seg.horiz) roundedBar(ctx, seg.x + 1, seg.y + 1, seg.w - 2, t * 0.42, t * 0.2);
    else roundedBar(ctx, seg.x + 1, seg.y + 1, t * 0.42, seg.h - 2, t * 0.2);
  }
}

function drawSeal(ctx, geo, seal, now) {
  if (seal.taken) return;
  const { cx, cy } = centre(geo, seal.x, seal.y);
  const r = geo.cell * 0.3;
  const pulse = 1 + Math.sin(now / 280 + seal.x) * 0.08;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.shadowColor = '#f2b33d';
  ctx.shadowBlur = 18;
  ctx.strokeStyle = '#ffd97a';
  ctx.lineWidth = Math.max(2, geo.cell * 0.07);
  ctx.lineCap = 'round';
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2 + now / 2400;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * r * 1.05, Math.sin(angle) * r * 1.05);
    ctx.lineTo(Math.cos(angle) * r * 1.45 * pulse, Math.sin(angle) * r * 1.45 * pulse);
    ctx.stroke();
  }
  const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  grad.addColorStop(0, '#ffe9ad');
  grad.addColorStop(0.65, '#f2b33d');
  grad.addColorStop(1, '#c47b12');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#7a4a08';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGate(ctx, run, geo, now) {
  const { cx, cy } = centre(geo, run.exit.x, run.exit.y);
  const w = geo.cell * 0.92;
  const h = geo.cell * 0.98;
  const open = gateOpen(run);
  ctx.save();
  ctx.translate(cx, cy);
  // Portal glow behind the arch.
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, geo.cell * 1.15);
  glow.addColorStop(0, open ? 'rgba(255, 217, 122, 0.85)' : 'rgba(242, 179, 61, 0.4)');
  glow.addColorStop(1, 'rgba(242, 179, 61, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, geo.cell * 1.15, 0, Math.PI * 2);
  ctx.fill();
  // Doorway.
  ctx.fillStyle = open ? '#ffe9ad' : '#3a2c14';
  ctx.beginPath();
  ctx.moveTo(-w * 0.3, h * 0.48);
  ctx.lineTo(-w * 0.3, -h * 0.12);
  ctx.quadraticCurveTo(0, -h * 0.52, w * 0.3, -h * 0.12);
  ctx.lineTo(w * 0.3, h * 0.48);
  ctx.closePath();
  ctx.fill();
  if (open) {
    ctx.strokeStyle = 'rgba(196, 123, 18, 0.8)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(0, h * 0.05, w * (0.1 + i * 0.07), now / 500 + i, now / 500 + i + 4.2);
      ctx.stroke();
    }
  } else {
    // Iron bars while seals are missing.
    ctx.strokeStyle = '#1c1c22';
    ctx.lineWidth = Math.max(2.5, geo.cell * 0.08);
    for (const bx of [-0.18, 0, 0.18]) {
      ctx.beginPath();
      ctx.moveTo(w * bx, -h * 0.34);
      ctx.lineTo(w * bx, h * 0.48);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-w * 0.3, h * 0.08);
    ctx.lineTo(w * 0.3, h * 0.08);
    ctx.stroke();
  }
  // Pillars and lintel.
  ctx.fillStyle = '#8a6a35';
  ctx.fillRect(-w * 0.5, -h * 0.3, w * 0.2, h * 0.78);
  ctx.fillRect(w * 0.3, -h * 0.3, w * 0.2, h * 0.78);
  ctx.fillStyle = '#c9973f';
  ctx.fillRect(-w * 0.56, -h * 0.48, w * 1.12, h * 0.2);
  ctx.fillStyle = '#ffd97a';
  ctx.fillRect(-w * 0.56, -h * 0.48, w * 1.12, h * 0.07);
  // Seal sockets on the lintel: lit gold once claimed.
  run.seals.forEach((seal, i) => {
    ctx.fillStyle = seal.taken ? '#ffd97a' : '#4a3a1c';
    ctx.shadowColor = seal.taken ? '#f2b33d' : 'transparent';
    ctx.shadowBlur = seal.taken ? 10 : 0;
    ctx.beginPath();
    ctx.arc((i - 1) * w * 0.3, -h * 0.38, geo.cell * 0.075, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.shadowBlur = 0;
  // EXIT marker so the way out reads at a glance, even shrunk.
  ctx.font = 'bold ' + Math.max(10, geo.cell * 0.34) + 'px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9ad';
  ctx.strokeStyle = 'rgba(40, 24, 2, 0.9)';
  ctx.lineWidth = 3;
  const labelY = -h * 0.58;
  ctx.strokeText('EXIT', 0, labelY);
  ctx.fillText('EXIT', 0, labelY);
  ctx.restore();
}

function interpolated(entity, now) {
  const t = Math.min(1, Math.max(0, (now - entity.moveAt) / 130));
  const ease = 1 - Math.pow(1 - t, 2);
  return {
    x: entity.fromX + (entity.x - entity.fromX) * ease,
    y: entity.fromY + (entity.y - entity.fromY) * ease,
    moving: t < 1,
  };
}

function drawWisp(ctx, geo, wisp, now) {
  const pos = interpolated(wisp, now);
  const { cx, cy } = centre(geo, pos.x, pos.y);
  const bob = Math.sin(now / 300 + wisp.phase) * geo.cell * 0.06;
  const r = geo.cell * 0.3;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.shadowColor = '#bfe8ff';
  ctx.shadowBlur = 20;
  const grad = ctx.createRadialGradient(0, -r * 0.3, r * 0.1, 0, 0, r * 1.25);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
  grad.addColorStop(0.55, 'rgba(168, 216, 255, 0.85)');
  grad.addColorStop(1, 'rgba(120, 180, 255, 0.05)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-r, r * 0.55);
  ctx.quadraticCurveTo(-r * 1.05, -r * 0.9, 0, -r * 1.05);
  ctx.quadraticCurveTo(r * 1.05, -r * 0.9, r, r * 0.55);
  ctx.quadraticCurveTo(r * 0.55, r * 0.25, r * 0.3, r * 0.75);
  ctx.quadraticCurveTo(0, r * 0.35, -r * 0.3, r * 0.75);
  ctx.quadraticCurveTo(-r * 0.55, r * 0.25, -r, r * 0.55);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#12314d';
  ctx.beginPath();
  ctx.arc(-r * 0.34, -r * 0.18, r * 0.13, 0, Math.PI * 2);
  ctx.arc(r * 0.34, -r * 0.18, r * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSurveyor(ctx, run, geo, now) {
  const pos = interpolated(run.player, now);
  const { cx, cy } = centre(geo, pos.x, pos.y);
  const r = geo.cell * 0.34;
  const bob = pos.moving ? Math.abs(Math.sin(now / 55)) * geo.cell * 0.05 : Math.sin(now / 420) * geo.cell * 0.02;
  // Lantern light pooling around the surveyor.
  const light = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, geo.cell * 2.1);
  light.addColorStop(0, 'rgba(255, 217, 122, 0.34)');
  light.addColorStop(1, 'rgba(255, 217, 122, 0)');
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(cx, cy, geo.cell * 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(cx, cy - bob);
  if (now < run.invulnerableUntil && Math.floor(now / 130) % 2 === 0) ctx.globalAlpha = 0.45;
  // Shadow, cloak, face, hat.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.beginPath();
  ctx.ellipse(0, r * 1.05 + bob, r * 0.85, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(-r * 0.85, r * 1.0);
  ctx.quadraticCurveTo(-r * 0.95, -r * 0.35, 0, -r * 0.55);
  ctx.quadraticCurveTo(r * 0.95, -r * 0.35, r * 0.85, r * 1.0);
  ctx.quadraticCurveTo(0, r * 1.22, -r * 0.85, r * 1.0);
  ctx.fill();
  ctx.fillStyle = '#c7431f';
  ctx.fillRect(-r * 0.85, r * 0.62, r * 1.7, r * 0.16);
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath();
  ctx.arc(0, -r * 0.52, r * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#20302a';
  ctx.beginPath();
  ctx.arc(run.player.facing * r * 0.18 - r * 0.16, -r * 0.52, r * 0.07, 0, Math.PI * 2);
  ctx.arc(run.player.facing * r * 0.18 + r * 0.16, -r * 0.52, r * 0.07, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8a6a35';
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.86, r * 0.95, r * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#a8823f';
  ctx.beginPath();
  ctx.ellipse(0, -r * 1.02, r * 0.55, r * 0.42, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2b33d';
  ctx.fillRect(-r * 0.55, -r * 0.94, r * 1.1, r * 0.13);
  // Lantern in hand.
  const lx = run.player.facing * r * 1.05;
  const ly = r * 0.35 + Math.sin(now / 260) * r * 0.08;
  ctx.shadowColor = '#ffd97a';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#ffe9ad';
  ctx.beginPath();
  ctx.arc(lx, ly, r * 0.26, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#5c4318';
  ctx.lineWidth = 2;
  ctx.strokeRect(lx - r * 0.26, ly - r * 0.34, r * 0.52, r * 0.68);
  ctx.restore();
}

function drawFireflies(ctx, run, geo, now) {
  ctx.fillStyle = 'rgba(255, 233, 173, 0.75)';
  for (let i = 0; i < 26; i += 1) {
    const fx = geo.originX + cellNoise(run.seed, i, 7, 3) * geo.width + Math.sin(now / 900 + i * 1.7) * 14;
    const fy = geo.originY + cellNoise(run.seed, i, 11, 4) * geo.height + Math.cos(now / 1100 + i * 2.3) * 10;
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(now / 640 + i));
    ctx.globalAlpha = twinkle * 0.7;
    ctx.beginPath();
    ctx.arc(fx, fy, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawBoard(ctx, canvas, run, now) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const backdrop = ctx.createRadialGradient(
    canvas.width / 2, canvas.height / 2, 80,
    canvas.width / 2, canvas.height / 2, canvas.width * 0.72,
  );
  backdrop.addColorStop(0, '#18271f');
  backdrop.addColorStop(1, '#0a120e');
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const geo = boardGeometry(canvas, run.maze);
  // Terrace plinth under the maze.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.roundRect(geo.originX - 14, geo.originY - 10, geo.width + 28, geo.height + 30, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242, 179, 61, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  drawFloor(ctx, run, geo);
  drawTrail(ctx, run, geo);
  drawHintThread(ctx, run, geo, now);
  drawWalls(ctx, run, geo);
  for (const seal of run.seals) drawSeal(ctx, geo, seal, now);
  drawGate(ctx, run, geo, now);
  for (const wisp of run.wisps) drawWisp(ctx, geo, wisp, now);
  drawSurveyor(ctx, run, geo, now);
  drawFireflies(ctx, run, geo, now);
  if (now < run.flashUntil) {
    ctx.fillStyle = 'rgba(168, 216, 255, 0.22)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  if (run.paused) {
    ctx.fillStyle = 'rgba(6, 12, 10, 0.55)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = 'bold 54px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd97a';
    ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2);
    ctx.font = '20px Georgia, serif';
    ctx.fillStyle = '#f3ead8';
    ctx.fillText('Press P to keep surveying', canvas.width / 2, canvas.height / 2 + 38);
  }
}

// The survey map: blank parchment that fills with charted corridors,
// the dotted trail, discovered seals, the gate star and the surveyor.
export function drawMinimap(ctx, canvas, run, now) {
  const palette = run.terrace.palette;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#0a120e';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const pad = 10;
  const cell = Math.min((canvas.width - pad * 2) / run.maze.cols, (canvas.height - pad * 2) / run.maze.rows);
  const ox = (canvas.width - cell * run.maze.cols) / 2;
  const oy = (canvas.height - cell * run.maze.rows) / 2;
  for (const mazeCell of run.maze.cells) {
    if (!run.visited.has(cellKey(mazeCell.x, mazeCell.y))) continue;
    ctx.fillStyle = palette.visited;
    ctx.fillRect(ox + mazeCell.x * cell, oy + mazeCell.y * cell, cell + 0.5, cell + 0.5);
  }
  ctx.strokeStyle = palette.wallTop;
  ctx.lineWidth = Math.max(1.4, cell * 0.22);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const mazeCell of run.maze.cells) {
    if (!run.visited.has(cellKey(mazeCell.x, mazeCell.y))) continue;
    const x = ox + mazeCell.x * cell;
    const y = oy + mazeCell.y * cell;
    if (mazeCell.walls.n) { ctx.moveTo(x, y); ctx.lineTo(x + cell, y); }
    if (mazeCell.walls.w) { ctx.moveTo(x, y); ctx.lineTo(x, y + cell); }
    if (mazeCell.x === run.maze.cols - 1 && mazeCell.walls.e) { ctx.moveTo(x + cell, y); ctx.lineTo(x + cell, y + cell); }
    if (mazeCell.y === run.maze.rows - 1 && mazeCell.walls.s) { ctx.moveTo(x, y + cell); ctx.lineTo(x + cell, y + cell); }
  }
  ctx.stroke();
  // Trail dots.
  ctx.fillStyle = 'rgba(242, 179, 61, 0.85)';
  for (const point of run.trail) {
    ctx.beginPath();
    ctx.arc(ox + (point.x + 0.5) * cell, oy + (point.y + 0.5) * cell, Math.max(1.2, cell * 0.13), 0, Math.PI * 2);
    ctx.fill();
  }
  // Discovered seals.
  for (const seal of run.seals) {
    if (seal.taken || !run.visited.has(cellKey(seal.x, seal.y))) continue;
    ctx.fillStyle = '#ffd97a';
    ctx.beginPath();
    ctx.arc(ox + (seal.x + 0.5) * cell, oy + (seal.y + 0.5) * cell, Math.max(2.4, cell * 0.3), 0, Math.PI * 2);
    ctx.fill();
  }
  // The gate is always marked: the way out is worth finding.
  const gx = ox + (run.exit.x + 0.5) * cell;
  const gy = oy + (run.exit.y + 0.5) * cell;
  ctx.fillStyle = gateOpen(run) ? '#ffe9ad' : '#f2b33d';
  ctx.shadowColor = '#f2b33d';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const angle = -Math.PI / 2 + (i / 10) * Math.PI * 2;
    const radius = i % 2 === 0 ? cell * 0.62 : cell * 0.28;
    const px = gx + Math.cos(angle) * radius;
    const py = gy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  // Wisps show on charted ground.
  ctx.fillStyle = 'rgba(191, 232, 255, 0.95)';
  for (const wisp of run.wisps) {
    if (!run.visited.has(cellKey(wisp.x, wisp.y))) continue;
    ctx.beginPath();
    ctx.arc(ox + (wisp.x + 0.5) * cell, oy + (wisp.y + 0.5) * cell, Math.max(2, cell * 0.24), 0, Math.PI * 2);
    ctx.fill();
  }
  // Surveyor marker with a soft pulse.
  const px = ox + (run.player.x + 0.5) * cell;
  const py = oy + (run.player.y + 0.5) * cell;
  ctx.strokeStyle = 'rgba(228, 87, 46, 0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px, py, cell * (0.55 + Math.sin(now / 320) * 0.1), 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.arc(px, py, Math.max(2.6, cell * 0.34), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(px, py, Math.max(1.2, cell * 0.15), 0, Math.PI * 2);
  ctx.fill();
}
