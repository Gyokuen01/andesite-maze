// Keyboard and mouse input for Andesite. Held keys keep the surveyor
// walking corridor to corridor; a click anywhere charts a route there
// and walks it, so the game plays fully with either hand.

const KEY_DIRECTIONS = {
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  w: { dx: 0, dy: -1 },
  s: { dx: 0, dy: 1 },
  a: { dx: -1, dy: 0 },
  d: { dx: 1, dy: 0 },
  W: { dx: 0, dy: -1 },
  S: { dx: 0, dy: 1 },
  A: { dx: -1, dy: 0 },
  D: { dx: 1, dy: 0 },
};

export function createInput(handlers) {
  const held = [];
  window.addEventListener('keydown', (event) => {
    const dir = KEY_DIRECTIONS[event.key];
    if (dir) {
      event.preventDefault();
      if (!held.includes(event.key)) held.push(event.key);
      handlers.onDirection(dir);
      return;
    }
    const key = event.key.toLowerCase();
    if (key === 'h') handlers.onHint();
    else if (key === 'p' || event.key === 'Escape') handlers.onPause();
    else if (key === 'r') handlers.onRestart();
    else if (key === 'm') handlers.onSound();
    else if (key === 'n') handlers.onNext();
    else if (key === '1' || key === '2' || key === '3') handlers.onTerrace(Number(key) - 1);
  });
  window.addEventListener('keyup', (event) => {
    const index = held.indexOf(event.key);
    if (index >= 0) held.splice(index, 1);
  });
  window.addEventListener('blur', () => {
    held.length = 0;
  });
  return {
    heldDirection() {
      for (let i = held.length - 1; i >= 0; i -= 1) {
        if (KEY_DIRECTIONS[held[i]]) return KEY_DIRECTIONS[held[i]];
      }
      return null;
    },
  };
}

export function canvasPoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    px: ((event.clientX - rect.left) / rect.width) * canvas.width,
    py: ((event.clientY - rect.top) / rect.height) * canvas.height,
  };
}
