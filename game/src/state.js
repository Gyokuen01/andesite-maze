// Run state for one terrace of Andesite: where the surveyor stands,
// what the survey map has filled in, the clock, the counters and the
// wisps on patrol. Rendering and input read this; they never own it.

import { TERRACES, SEALS_PER_TERRACE, HINT_PENALTY_SECONDS, WISP_PENALTY_SECONDS } from './levels.js';
import { generateMaze, farthestCell, placeSeals, bfsPath, cellKey, openNeighbours } from './maze.js';
import { mulberry32 } from './random.js';

export function createRun(levelIndex, seed) {
  const terrace = TERRACES[levelIndex];
  const maze = generateMaze(terrace.cols, terrace.rows, seed, terrace.braid);
  const start = { x: 0, y: terrace.rows - 1 };
  const exit = farthestCell(maze, start, null).cell;
  const seals = placeSeals(maze, start, exit, SEALS_PER_TERRACE, seed);
  const rng = mulberry32(seed ^ 0x51ab3);
  const wisps = [];
  for (let i = 0; i < terrace.wisps; i += 1) {
    const home = farthestCell(maze, i === 0 ? start : wisps[i - 1], new Set([cellKey(exit.x, exit.y)])).cell;
    wisps.push({
      x: home.x,
      y: home.y,
      px: home.x,
      py: home.y,
      fromX: home.x,
      fromY: home.y,
      moveAt: 0,
      rng: mulberry32(seed + 7919 * (i + 1)),
      phase: rng() * Math.PI * 2,
    });
  }
  const run = {
    levelIndex,
    terrace,
    seed,
    maze,
    start,
    exit,
    seals,
    wisps,
    player: { x: start.x, y: start.y, px: start.x, py: start.y, fromX: start.x, fromY: start.y, moveAt: 0, facing: 1 },
    visited: new Set(),
    trail: [],
    steps: 0,
    hintsUsed: 0,
    wispHits: 0,
    penaltySeconds: 0,
    startedAt: null,
    elapsedMs: 0,
    paused: false,
    finished: false,
    finishMs: 0,
    hintPath: null,
    hintUntil: 0,
    walkQueue: [],
    invulnerableUntil: 0,
    flashUntil: 0,
    message: 'Find the 3 sun-seals to unbar the golden gate, then step through.',
  };
  markVisited(run, start.x, start.y);
  return run;
}

export function markVisited(run, x, y) {
  const key = cellKey(x, y);
  if (!run.visited.has(key)) {
    run.visited.add(key);
    run.trail.push({ x, y });
  }
  // The survey map fills around the surveyor, not only underfoot:
  // neighbouring corridors are charted as they come into lantern light.
  for (const next of openNeighbours(run.maze, x, y)) {
    run.visited.add(cellKey(next.x, next.y));
  }
}

export function exploredPercent(run) {
  return Math.round((run.visited.size / (run.maze.cols * run.maze.rows)) * 100);
}

export function sealsTaken(run) {
  return run.seals.filter((seal) => seal.taken).length;
}

export function gateOpen(run) {
  return sealsTaken(run) >= SEALS_PER_TERRACE;
}

export function clockMs(run, now) {
  const live = run.startedAt && !run.paused && !run.finished ? now - run.startedAt : 0;
  return run.elapsedMs + live + run.penaltySeconds * 1000;
}

export function startClock(run, now) {
  if (!run.startedAt && !run.finished) run.startedAt = now;
}

export function pauseRun(run, now) {
  if (run.paused || run.finished) return;
  if (run.startedAt) run.elapsedMs += now - run.startedAt;
  run.startedAt = null;
  run.paused = true;
}

export function resumeRun(run, now) {
  if (!run.paused) return;
  run.paused = false;
  if (run.steps > 0) run.startedAt = now;
}

// One corridor step. Returns an event name the shell turns into sound,
// toast and particles: 'seal', 'gate-open', 'locked', 'win', 'step', null.
export function stepPlayer(run, dx, dy, now) {
  if (run.paused || run.finished) return null;
  const cell = run.maze.at(run.player.x, run.player.y);
  const wall = dy === -1 ? 'n' : dy === 1 ? 's' : dx === 1 ? 'e' : 'w';
  if (cell.walls[wall]) return null;
  startClock(run, now);
  run.player.fromX = run.player.x;
  run.player.fromY = run.player.y;
  run.player.x += dx;
  run.player.y += dy;
  run.player.moveAt = now;
  if (dx !== 0) run.player.facing = dx;
  run.steps += 1;
  markVisited(run, run.player.x, run.player.y);
  const seal = run.seals.find((s) => !s.taken && s.x === run.player.x && s.y === run.player.y);
  if (seal) {
    seal.taken = true;
    if (gateOpen(run)) {
      run.message = 'The third sun-seal clicks home. The golden gate stands open — go!';
      return 'gate-open';
    }
    run.message = 'Sun-seal ' + sealsTaken(run) + ' of ' + SEALS_PER_TERRACE + ' set into the surveyor\u2019s ring.';
    return 'seal';
  }
  if (run.player.x === run.exit.x && run.player.y === run.exit.y) {
    if (gateOpen(run)) {
      run.finishMs = clockMs(run, now);
      run.finished = true;
      run.elapsedMs = run.finishMs - run.penaltySeconds * 1000;
      run.startedAt = null;
      return 'win';
    }
    run.message = 'The gate is barred. It wants ' + (SEALS_PER_TERRACE - sealsTaken(run)) + ' more sun-seal(s).';
    return 'locked';
  }
  return 'step';
}

export function queueWalkTo(run, goal) {
  const path = bfsPath(run.maze, run.player, goal);
  if (!path || path.length < 2) return false;
  run.walkQueue = path.slice(1);
  return true;
}

export function nextQueuedStep(run, now) {
  if (run.walkQueue.length === 0) return null;
  const next = run.walkQueue.shift();
  return stepPlayer(run, next.x - run.player.x, next.y - run.player.y, now);
}

// The hint thread: a golden line to the nearest unclaimed seal (or the
// gate once it is open), sold for three seconds of clock.
export function useHint(run, now) {
  if (run.paused || run.finished) return null;
  const targets = gateOpen(run)
    ? [run.exit]
    : run.seals.filter((seal) => !seal.taken);
  let best = null;
  for (const target of targets) {
    const path = bfsPath(run.maze, run.player, target);
    if (path && (!best || path.length < best.length)) best = path;
  }
  if (!best) return null;
  startClock(run, now);
  run.hintsUsed += 1;
  run.penaltySeconds += HINT_PENALTY_SECONDS;
  run.hintPath = best;
  run.hintUntil = now + 4500;
  run.message = 'The hint thread glows (+' + HINT_PENALTY_SECONDS + 's). Follow it before it fades.';
  return best;
}

export function tickWisps(run, now) {
  if (run.paused || run.finished || !run.startedAt) return null;
  let event = null;
  for (const wisp of run.wisps) {
    if (now - wisp.moveAt < 520) continue;
    wisp.moveAt = now;
    const options = openNeighbours(run.maze, wisp.x, wisp.y);
    if (options.length === 0) continue;
    // Wisps drift toward the surveyor when close, wander when far:
    // a wrong turn near one should cost something.
    const near = Math.abs(wisp.x - run.player.x) + Math.abs(wisp.y - run.player.y) <= 5;
    let chosen;
    if (near && wisp.rng() < 0.62) {
      chosen = options.slice().sort((a, b) =>
        (Math.abs(a.x - run.player.x) + Math.abs(a.y - run.player.y)) -
        (Math.abs(b.x - run.player.x) + Math.abs(b.y - run.player.y)))[0];
    } else {
      chosen = options[Math.floor(wisp.rng() * options.length)];
    }
    wisp.fromX = wisp.x;
    wisp.fromY = wisp.y;
    wisp.x = chosen.x;
    wisp.y = chosen.y;
    if (wisp.x === run.player.x && wisp.y === run.player.y && now > run.invulnerableUntil) {
      run.wispHits += 1;
      run.penaltySeconds += WISP_PENALTY_SECONDS;
      run.invulnerableUntil = now + 2500;
      run.flashUntil = now + 420;
      run.message = 'A wisp brushes past — the lantern gutters (+' + WISP_PENALTY_SECONDS + 's).';
      event = 'wisp';
    }
  }
  return event;
}

export function starRating(run) {
  const seconds = run.finishMs / 1000;
  if (seconds <= run.terrace.parSeconds) return 3;
  if (seconds <= run.terrace.parSeconds * 1.6) return 2;
  return 1;
}

export function formatClock(ms) {
  const totalTenths = Math.max(0, Math.floor(ms / 100));
  const minutes = Math.floor(totalTenths / 600);
  const seconds = Math.floor((totalTenths % 600) / 10);
  const tenths = totalTenths % 10;
  return String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0') + '.' + tenths;
}

export function formatPar(seconds) {
  return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
}
