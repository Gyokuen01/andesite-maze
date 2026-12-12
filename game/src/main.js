// Andesite shell: wires the run state to the canvas, the HUD, the
// buttons and the clock. The game itself lives in state.js, maze.js
// and render.js; this file only conducts.

import { TERRACES, SEALS_PER_TERRACE } from './levels.js';
import { bfsPath } from './maze.js';
import {
  createRun, stepPlayer, queueWalkTo, nextQueuedStep, useHint, tickWisps,
  pauseRun, resumeRun, clockMs, exploredPercent, sealsTaken, gateOpen,
  starRating, formatClock, formatPar,
} from './state.js';
import { drawBoard, drawMinimap, cellFromPoint } from './render.js';
import { createInput, canvasPoint } from './input.js';
import * as audio from './audio.js';

const stage = document.getElementById('stage');
const stageCtx = stage.getContext('2d');
const minimap = document.getElementById('minimap');
const minimapCtx = minimap.getContext('2d');
const el = (id) => document.getElementById(id);
const clockEl = el('clock');
const parEl = el('par');
const bestEl = el('best');
const stepsEl = el('steps');
const sealsEl = el('seals');
const hintsEl = el('hints');
const exploredFill = el('explored-fill');
const exploredPct = el('explored-pct');
const messageEl = el('message');
const toastEl = el('toast');
const terraceNameEl = el('terrace-name');
const seedLabel = el('seed-label');
const overlay = el('overlay');

const params = new URLSearchParams(window.location.search);
let levelIndex = Math.min(2, Math.max(0, Number(params.get('level') || 0) || 0));
let seed = params.has('seed') ? Number(params.get('seed')) >>> 0 : (Date.now() % 900000) + 1000;
let run = createRun(levelIndex, seed);
let lastStepAt = 0;
let toastTimer = 0;

function bestKey(index) {
  return 'andesite-best-' + index;
}

function readBest(index) {
  try {
    const value = window.localStorage.getItem(bestKey(index));
    return value ? Number(value) : null;
  } catch (error) {
    return null;
  }
}

function writeBest(index, ms) {
  try {
    const previous = readBest(index);
    if (!previous || ms < previous) window.localStorage.setItem(bestKey(index), String(Math.round(ms)));
  } catch (error) {
    // Private browsing may refuse storage; the run still counts.
  }
}

function showToast(text) {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2600);
}

function refreshTerraceButtons() {
  document.querySelectorAll('#terraces button').forEach((button) => {
    button.classList.toggle('active', Number(button.dataset.level) === levelIndex);
  });
}

function startTerrace(index, newSeed) {
  levelIndex = index;
  if (newSeed !== undefined) seed = newSeed;
  run = createRun(levelIndex, seed);
  overlay.hidden = true;
  terraceNameEl.textContent = run.terrace.name + ' · ' + run.maze.cols + '×' + run.maze.rows;
  parEl.textContent = formatPar(run.terrace.parSeconds);
  const best = readBest(levelIndex);
  bestEl.textContent = best ? formatClock(best) : '—';
  seedLabel.textContent = '#' + seed;
  messageEl.textContent = run.message;
  refreshTerraceButtons();
}

function handleEvent(event) {
  if (!event) return;
  if (event === 'step') audio.playStep();
  else if (event === 'seal') {
    audio.playSeal(sealsTaken(run));
    showToast('Sun-seal ' + sealsTaken(run) + ' of ' + SEALS_PER_TERRACE);
  } else if (event === 'gate-open') {
    audio.playGateOpen();
    showToast('The golden gate stands open!');
  } else if (event === 'locked') {
    audio.playLocked();
    showToast('Barred — ' + (SEALS_PER_TERRACE - sealsTaken(run)) + ' sun-seal(s) still missing');
  } else if (event === 'wisp') {
    audio.playWisp();
    showToast('Wisp touch +5s');
  } else if (event === 'win') {
    audio.playWin();
    writeBest(levelIndex, run.finishMs);
    showWinOverlay();
  }
  messageEl.textContent = run.message;
}

function showWinOverlay() {
  const stars = starRating(run);
  el('overlay-kicker').textContent = run.terrace.name.toUpperCase() + ' CLEARED';
  el('overlay-title').textContent = levelIndex === TERRACES.length - 1
    ? 'The Sun Crown is yours'
    : 'The gate stands open';
  el('overlay-stars').innerHTML =
    '★'.repeat(stars) + '<span class="dim">' + '★'.repeat(3 - stars) + '</span>';
  const rows = [
    ['Time', formatClock(run.finishMs)],
    ['Par', formatPar(run.terrace.parSeconds)],
    ['Steps', String(run.steps)],
    ['Surveyed', exploredPercent(run) + '%'],
    ['Hints', String(run.hintsUsed)],
    ['Wisp touches', String(run.wispHits)],
  ];
  el('overlay-stats').innerHTML = rows
    .map((row) => '<dt>' + row[0] + '</dt><dd>' + row[1] + '</dd>')
    .join('');
  el('overlay-next').textContent = levelIndex === TERRACES.length - 1
    ? 'Survey the Sun Crown again, new seed'
    : 'Climb to ' + TERRACES[levelIndex + 1].name;
  overlay.hidden = false;
  const best = readBest(levelIndex);
  bestEl.textContent = best ? formatClock(best) : '—';
}

function tryStep(dx, dy) {
  const now = performance.now();
  if (now - lastStepAt < 118) return;
  const before = { x: run.player.x, y: run.player.y };
  const event = stepPlayer(run, dx, dy, now);
  if (run.player.x === before.x && run.player.y === before.y) {
    if (!run.paused && !run.finished) audio.playBump();
    return;
  }
  lastStepAt = now;
  handleEvent(event);
}

const input = createInput({
  onDirection(dir) {
    run.walkQueue = [];
    tryStep(dir.dx, dir.dy);
  },
  onHint() {
    if (useHint(run, performance.now())) {
      audio.playHint();
      messageEl.textContent = run.message;
    }
  },
  onPause() {
    togglePause();
  },
  onRestart() {
    startTerrace(levelIndex);
    showToast('Terrace reset — same seed, fresh clock');
  },
  onSound() {
    toggleSound();
  },
  onNext() {
    if (run.finished) climbNext();
  },
  onTerrace(index) {
    startTerrace(index, seed + index * 101);
  },
});

function togglePause() {
  const now = performance.now();
  if (run.paused) {
    resumeRun(run, now);
    el('btn-pause').textContent = 'Pause';
  } else {
    pauseRun(run, now);
    el('btn-pause').textContent = 'Resume';
  }
}

function toggleSound() {
  const muted = audio.setMuted(!audio.isMuted());
  el('btn-sound').textContent = muted ? 'Sound off' : 'Sound on';
}

function climbNext() {
  if (levelIndex >= TERRACES.length - 1) {
    startTerrace(levelIndex, (Date.now() % 900000) + 1000);
  } else {
    startTerrace(levelIndex + 1, seed + 101);
  }
  showToast(run.terrace.name);
}

stage.addEventListener('click', (event) => {
  if (run.paused || run.finished) return;
  const point = canvasPoint(stage, event);
  const cell = cellFromPoint(stage, run.maze, point.px, point.py);
  if (cell && queueWalkTo(run, cell)) {
    run.message = 'Charting a route… click again to change course, or take the keys.';
    messageEl.textContent = run.message;
  }
});

el('btn-hint').addEventListener('click', () => {
  if (useHint(run, performance.now())) {
    audio.playHint();
    messageEl.textContent = run.message;
  }
});
el('btn-pause').addEventListener('click', togglePause);
el('btn-restart').addEventListener('click', () => {
  startTerrace(levelIndex);
  showToast('Terrace reset — same seed, fresh clock');
});
el('btn-new').addEventListener('click', () => {
  startTerrace(levelIndex, (Date.now() % 900000) + 1000);
  showToast('A new terrace rises from seed #' + seed);
});
el('btn-sound').addEventListener('click', toggleSound);
el('overlay-next').addEventListener('click', climbNext);
el('overlay-again').addEventListener('click', () => startTerrace(levelIndex));
document.querySelectorAll('#terraces button').forEach((button) => {
  button.addEventListener('click', () => startTerrace(Number(button.dataset.level), seed + Number(button.dataset.level) * 101));
});

function updateHud(now) {
  clockEl.textContent = formatClock(clockMs(run, now));
  stepsEl.textContent = String(run.steps);
  sealsEl.textContent = run.seals.map((seal) => (seal.taken ? '●' : '○')).join(' ');
  hintsEl.textContent = String(run.hintsUsed);
  const pct = exploredPercent(run);
  exploredFill.style.width = pct + '%';
  exploredPct.textContent = pct + '%';
}

function frame() {
  const now = performance.now();
  if (!run.paused && !run.finished && now - lastStepAt >= 118) {
    if (run.walkQueue.length > 0) {
      const event = nextQueuedStep(run, now);
      lastStepAt = now;
      handleEvent(event);
    } else {
      const held = input.heldDirection();
      if (held) tryStep(held.dx, held.dy);
    }
  }
  const wispEvent = tickWisps(run, now);
  if (wispEvent) handleEvent(wispEvent);
  drawBoard(stageCtx, stage, run, now);
  drawMinimap(minimapCtx, minimap, run, now);
  updateHud(now);
  window.requestAnimationFrame(frame);
}

// Deterministic staging for screenshots: the surveyor really walks the
// corridors (visited cells, steps and seals all come from stepPlayer),
// so a staged frame is the game's own state, never a mock-up.
function walkAlong(target, fraction) {
  const path = bfsPath(run.maze, run.player, target);
  if (!path) return;
  const stop = Math.max(1, Math.floor((path.length - 1) * (fraction === undefined ? 1 : fraction)));
  let syntheticNow = performance.now() - 100000;
  for (let i = 1; i <= stop; i += 1) {
    syntheticNow += 130;
    stepPlayer(run, path[i].x - run.player.x, path[i].y - run.player.y, syntheticNow);
  }
}

function nearestSeal() {
  let best = null;
  let bestLength = Infinity;
  for (const seal of run.seals) {
    if (seal.taken) continue;
    const path = bfsPath(run.maze, run.player, seal);
    if (path && path.length < bestLength) {
      best = seal;
      bestLength = path.length;
    }
  }
  return best;
}

function settleStagedClock(elapsedSeconds) {
  const now = performance.now();
  run.elapsedMs = elapsedSeconds * 1000;
  run.startedAt = run.finished ? null : now;
  run.player.moveAt = now - 400;
  for (const wisp of run.wisps) wisp.moveAt = now;
  messageEl.textContent = run.message;
}

function stageShot(name) {
  if (name === 'cover') {
    walkAlong(nearestSeal());
    walkAlong(nearestSeal());
    walkAlong(nearestSeal(), 0.45);
    run.message = 'Two sun-seals set. One more unbars the golden gate — the survey map is filling in.';
    settleStagedClock(74.6);
    showToast('Sun-seal 2 of 3');
  } else if (name === 'deep') {
    walkAlong(nearestSeal());
    walkAlong(nearestSeal(), 0.55);
    useHint(run, performance.now());
    run.message = 'Sun Crown wisps hunt the charted corridors. The hint thread costs +3s.';
    settleStagedClock(96.2);
  } else if (name === 'gate') {
    walkAlong(nearestSeal());
    walkAlong(nearestSeal());
    walkAlong(nearestSeal());
    walkAlong(run.exit, 0.62);
    run.message = 'All three sun-seals set — the golden gate stands open. Run for the EXIT!';
    settleStagedClock(121.8);
    showToast('The golden gate stands open!');
  } else if (name === 'win') {
    walkAlong(nearestSeal());
    walkAlong(nearestSeal());
    walkAlong(nearestSeal());
    const path = bfsPath(run.maze, run.player, run.exit);
    let syntheticNow = performance.now() - 100000;
    for (let i = 1; i < path.length - 1; i += 1) {
      syntheticNow += 130;
      stepPlayer(run, path[i].x - run.player.x, path[i].y - run.player.y, syntheticNow);
    }
    run.elapsedMs = 118400;
    run.startedAt = null;
    const last = path[path.length - 1];
    stepPlayer(run, last.x - run.player.x, last.y - run.player.y, performance.now());
    run.player.moveAt = performance.now() - 400;
    showWinOverlay();
    messageEl.textContent = 'Terrace cleared. The survey map remembers every corridor you charted.';
  }
}

startTerrace(levelIndex, seed);
const shot = params.get('shot');
if (shot) stageShot(shot);
else showToast('Find the 3 sun-seals — WASD or click to walk');
window.requestAnimationFrame(frame);
