// The three terraces of Andesite. Each one is bigger, has more wisps
// patrolling its corridors and a tighter par for its size, so the climb
// gets harder for a reason the player can feel.

export const TERRACES = [
  {
    name: 'Terrace I · Moss Steps',
    short: 'Moss Steps',
    cols: 21,
    rows: 15,
    wisps: 1,
    parSeconds: 90,
    braid: 0.14,
    palette: {
      floorA: '#274036',
      floorB: '#22382f',
      visited: '#4d7355',
      wallFace: '#4d6b5d',
      wallTop: '#7fa38d',
      wallShadow: 'rgba(4, 12, 9, 0.55)',
      moss: '#7fb069',
      accent: '#f2b33d',
    },
  },
  {
    name: 'Terrace II · Rain Court',
    short: 'Rain Court',
    cols: 25,
    rows: 17,
    wisps: 2,
    parSeconds: 130,
    braid: 0.11,
    palette: {
      floorA: '#22343e',
      floorB: '#1d2e38',
      visited: '#40697a',
      wallFace: '#46626e',
      wallTop: '#7d9aa5',
      wallShadow: 'rgba(3, 10, 14, 0.55)',
      moss: '#5fb4a5',
      accent: '#ffd97a',
    },
  },
  {
    name: 'Terrace III · Sun Crown',
    short: 'Sun Crown',
    cols: 29,
    rows: 19,
    wisps: 3,
    parSeconds: 175,
    braid: 0.09,
    palette: {
      floorA: '#3a2f26',
      floorB: '#332922',
      visited: '#715c3a',
      wallFace: '#6e5a44',
      wallTop: '#a58a63',
      wallShadow: 'rgba(14, 8, 3, 0.55)',
      moss: '#c9a227',
      accent: '#ffb347',
    },
  },
];

export const SEALS_PER_TERRACE = 3;
export const HINT_PENALTY_SECONDS = 3;
export const WISP_PENALTY_SECONDS = 5;
