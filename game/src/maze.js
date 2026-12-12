// Maze generation and route-finding for Andesite.
// A recursive-backtracker carves a perfect maze, then a braid pass knocks
// through a few extra walls so wrong turns loop back instead of always
// dead-ending. Breadth-first search powers click-to-walk, the hint thread,
// seal placement and par calibration.

import { mulberry32, shuffleInPlace } from './random.js';

export const DIRS = [
  { dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function cellKey(x, y) {
  return x + ',' + y;
}

export function generateMaze(cols, rows, seed, braid) {
  const rng = mulberry32(seed);
  const cells = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, seen: false });
    }
  }
  const at = (x, y) => cells[y * cols + x];
  const stack = [at(0, rows - 1)];
  stack[0].seen = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const nx = current.x + dir.dx;
      const ny = current.y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const next = at(nx, ny);
      if (!next.seen) options.push({ dir, next });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const chosen = options[Math.floor(rng() * options.length)];
    current.walls[chosen.dir.wall] = false;
    chosen.next.walls[chosen.dir.opposite] = false;
    chosen.next.seen = true;
    stack.push(chosen.next);
  }
  // Braid: open extra walls so the terrace has loops worth discovering.
  const braidCount = Math.floor(cols * rows * braid);
  for (let i = 0; i < braidCount; i += 1) {
    const cell = cells[Math.floor(rng() * cells.length)];
    const dir = DIRS[Math.floor(rng() * DIRS.length)];
    const nx = cell.x + dir.dx;
    const ny = cell.y + dir.dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    cell.walls[dir.wall] = false;
    at(nx, ny).walls[dir.opposite] = false;
  }
  return { cols, rows, cells, at };
}

export function openNeighbours(maze, x, y) {
  const cell = maze.at(x, y);
  const result = [];
  for (const dir of DIRS) {
    if (cell.walls[dir.wall]) continue;
    result.push({ x: x + dir.dx, y: y + dir.dy, dir });
  }
  return result;
}

export function bfsDistances(maze, start) {
  const dist = new Map();
  const queue = [start];
  dist.set(cellKey(start.x, start.y), 0);
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    const d = dist.get(cellKey(current.x, current.y));
    for (const next of openNeighbours(maze, current.x, current.y)) {
      const key = cellKey(next.x, next.y);
      if (!dist.has(key)) {
        dist.set(key, d + 1);
        queue.push(next);
      }
    }
  }
  return dist;
}

export function bfsPath(maze, start, goal) {
  if (start.x === goal.x && start.y === goal.y) return [{ x: start.x, y: start.y }];
  const parent = new Map();
  const queue = [start];
  parent.set(cellKey(start.x, start.y), null);
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    for (const next of openNeighbours(maze, current.x, current.y)) {
      const key = cellKey(next.x, next.y);
      if (parent.has(key)) continue;
      parent.set(key, current);
      if (next.x === goal.x && next.y === goal.y) {
        const path = [{ x: next.x, y: next.y }];
        let node = current;
        while (node) {
          path.unshift({ x: node.x, y: node.y });
          node = parent.get(cellKey(node.x, node.y));
        }
        return path;
      }
      queue.push(next);
    }
  }
  return null;
}

export function farthestCell(maze, start, excluded) {
  const dist = bfsDistances(maze, start);
  let best = start;
  let bestDist = -1;
  for (const cell of maze.cells) {
    if (excluded && excluded.has(cellKey(cell.x, cell.y))) continue;
    const d = dist.get(cellKey(cell.x, cell.y)) || 0;
    if (d > bestDist) {
      bestDist = d;
      best = { x: cell.x, y: cell.y };
    }
  }
  return { cell: best, distance: bestDist };
}

// Sun-seals sit far from the start, far from the gate and far from each
// other (greedy max-min over BFS distance), so collecting all three is a
// real survey of the terrace rather than a stroll down one corridor.
export function placeSeals(maze, start, exit, count, seed) {
  const rng = mulberry32(seed ^ 0x9e3779b9);
  const fromStart = bfsDistances(maze, start);
  const anchors = [start, exit];
  const seals = [];
  const candidates = shuffleInPlace(rng, maze.cells.slice());
  while (seals.length < count) {
    let best = null;
    let bestScore = -1;
    for (const cell of candidates) {
      if ((cell.x === start.x && cell.y === start.y) || (cell.x === exit.x && cell.y === exit.y)) continue;
      if (seals.some((s) => s.x === cell.x && s.y === cell.y)) continue;
      let nearest = Infinity;
      for (const anchor of anchors.concat(seals)) {
        const d = bfsDistances(maze, anchor).get(cellKey(cell.x, cell.y)) || 0;
        if (d < nearest) nearest = d;
      }
      const score = nearest + (fromStart.get(cellKey(cell.x, cell.y)) || 0) * 0.35;
      if (score > bestScore) {
        bestScore = score;
        best = cell;
      }
    }
    seals.push({ x: best.x, y: best.y, taken: false });
  }
  return seals;
}

// The shortest route that visits every seal and ends at the gate,
// used to sanity-check par times while designing the terraces.
export function optimalRouteLength(maze, start, seals, exit) {
  const stops = seals.map((s) => ({ x: s.x, y: s.y }));
  let best = Infinity;
  const permute = (list, rest) => {
    if (rest.length === 0) {
      let total = 0;
      let from = start;
      for (const stop of list.concat([exit])) {
        const path = bfsPath(maze, from, stop);
        total += path ? path.length - 1 : Infinity;
        from = stop;
      }
      if (total < best) best = total;
      return;
    }
    for (let i = 0; i < rest.length; i += 1) {
      permute(list.concat([rest[i]]), rest.slice(0, i).concat(rest.slice(i + 1)));
    }
  };
  permute([], stops);
  return best;
}
