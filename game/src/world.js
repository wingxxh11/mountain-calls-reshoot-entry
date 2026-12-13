// world.js — builds the seeded mountain pass: nine connected regions
// in a 3x3 macro grid, corridors carved between region centres so the
// whole pass is walkable, gear placed before the dangers it gates,
// and the return-journey changes (avalanche, meltwater, moved wolves)
// applied once the quest is done.

export const MAP_W = 54;
export const MAP_H = 30;
export const REGION_W = 18;
export const REGION_H = 10;

const REGION_TYPES = [
  { key: 'foothills', name: 'Foothills', floor: '.', scatter: [',', ','], scatterP: 0.12, danger: null },
  { key: 'pinewood', name: 'Pinewood', floor: '.', scatter: ['T', 'T', '^'], scatterP: 0.22, danger: 'wolves' },
  { key: 'scree', name: 'Scree Slope', floor: '.', scatter: [':', '^'], scatterP: 0.2, danger: 'rockfall' },
  { key: 'icefall', name: 'Icefall', floor: '~', scatter: ['~', '^'], scatterP: 0.16, danger: 'wraith' },
  { key: 'chasm', name: 'The Chasm', floor: '.', scatter: ['^'], scatterP: 0.1, danger: 'rockfall', chasm: true },
  { key: 'cave', name: 'Dark Cave', floor: '*', scatter: ['#'], scatterP: 0.14, danger: 'bats', dark: true },
  { key: 'shrine', name: 'Shrine Steps', floor: '.', scatter: ['+', '^'], scatterP: 0.12, danger: 'wolves' },
  { key: 'den', name: 'Beast Hollow', floor: '.', scatter: ['T', '%'], scatterP: 0.16, danger: 'wolves' },
  { key: 'summit', name: 'Summit Shoulder', floor: '.', scatter: ['^', '^'], scatterP: 0.24, danger: 'rockfall' },
];

export function regionIndexAt(x, y) {
  const rx = Math.min(2, Math.floor(x / REGION_W));
  const ry = Math.min(2, Math.floor(y / REGION_H));
  return ry * 3 + rx;
}

function carveCorridor(grid, x0, y0, x1, y1, rng) {
  let x = x0;
  let y = y0;
  const pathTiles = [{ x, y }];
  const horizontalFirst = rng.chance(0.5);
  const stepX = () => { x += Math.sign(x1 - x); grid[y][x] = '.'; pathTiles.push({ x, y }); };
  const stepY = () => { y += Math.sign(y1 - y); grid[y][x] = '.'; pathTiles.push({ x, y }); };
  if (horizontalFirst) {
    while (x !== x1) stepX();
    while (y !== y1) stepY();
  } else {
    while (y !== y1) stepY();
    while (x !== x1) stepX();
  }
  grid[y][x] = '.';
  return pathTiles;
}

// Plain reachability check used by changePass: can the climber
// still walk from the goal back to the trailhead treating rock,
// pines, debris and (without rope) chasms as blocked?
function routeHomeExists(grid, from, to) {
  return shortestRouteHome(grid, from, to) !== null;
}

// The shortest walk home over currently walkable ground. With
// allowChasm=false chasms count as blocked (the guaranteed route
// must not need rope); with allowChasm=true the walk may cross
// chasms, as a rope-carrying climber's route home would. Regions
// in avoidRegions count as blocked, which lets changePass find
// the alternate chain home. changePass places the return changes
// on these walks — the routes a climber actually takes — not
// merely on a carved line.
function shortestRouteHome(grid, from, to, allowChasm = false, avoidRegions = null) {
  const prev = new Map([[`${from.x},${from.y}`, null]]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift();
    if (cur.x === to.x && cur.y === to.y) {
      const out = [];
      let key = `${cur.x},${cur.y}`;
      while (key) {
        const [x, y] = key.split(',').map(Number);
        out.push({ x, y });
        key = prev.get(key);
      }
      return out.reverse();
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      const key = `${nx},${ny}`;
      if (prev.has(key)) continue;
      const tile = grid[ny][nx];
      if (tile === '#' || tile === 'T' || tile === '^') continue;
      if (tile === '=' && !allowChasm) continue;
      if (avoidRegions && avoidRegions.has(regionIndexAt(nx, ny))) continue;
      prev.set(key, `${cur.x},${cur.y}`);
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

export function buildWorld(rng, quest) {
  // Region 6 (bottom-left, index 6) is always the Trailhead start.
  const types = rng.shuffle(REGION_TYPES.slice());
  const startType = types.findIndex((t) => t.key === 'foothills');
  [types[6], types[startType]] = [types[startType], types[6]];
  const regions = types.map((t, i) => ({
    index: i,
    number: i + 1,
    ...t,
    cx: (i % 3) * REGION_W + Math.floor(REGION_W / 2),
    cy: Math.floor(i / 3) * REGION_H + Math.floor(REGION_H / 2),
  }));

  const grid = [];
  for (let y = 0; y < MAP_H; y++) {
    const row = [];
    for (let x = 0; x < MAP_W; x++) {
      const region = regions[regionIndexAt(x, y)];
      let tile = region.floor;
      if (rng.chance(region.scatterP)) tile = rng.pick(region.scatter);
      row.push(tile);
    }
    grid.push(row);
  }
  // Rock borders between regions, opened by the corridors below.
  for (let x = REGION_W - 1; x < MAP_W; x += REGION_W) {
    for (let y = 0; y < MAP_H; y++) grid[y][x] = '#';
  }
  for (let y = REGION_H - 1; y < MAP_H; y += REGION_H) {
    for (let x = 0; x < MAP_W; x++) grid[y][x] = '#';
  }
  // Connect every region centre to its right and lower neighbour.
  for (const r of regions) {
    const rx = r.index % 3;
    const ry = Math.floor(r.index / 3);
    if (rx < 2) carveCorridor(grid, r.cx, r.cy, regions[r.index + 1].cx, regions[r.index + 1].cy, rng);
    if (ry < 2) carveCorridor(grid, r.cx, r.cy, regions[r.index + 3].cx, regions[r.index + 3].cy, rng);
  }

  const start = { x: regions[6].cx, y: regions[6].cy };
  grid[start.y][start.x] = '>';

  // The quest goal sits in a far region (top row or far right).
  const farRegions = regions.filter((r) => [0, 1, 2, 5].includes(r.index));
  const goalRegion = rng.pick(farRegions);
  const goal = { x: goalRegion.cx + rng.int(-3, 3), y: goalRegion.cy + rng.int(-2, 2) };
  grid[goal.y][goal.x] = quest.goalGlyph;
  if (quest.key === 'relic') {
    // The relic sleeps on ice: paint its neighbourhood as icefall floor.
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const gx = goal.x + dx;
        const gy = goal.y + dy;
        if (grid[gy] && grid[gy][gx] === '.') grid[gy][gx] = '~';
      }
    }
    grid[goal.y][goal.x] = quest.goalGlyph;
  }

  // The chasm cuts its region in two: '=' tiles need the rope.
  const chasmRegion = regions.find((r) => r.chasm);
  if (chasmRegion) {
    const cy = chasmRegion.cy;
    const x0 = (chasmRegion.index % 3) * REGION_W + 1;
    for (let x = x0; x < x0 + REGION_W - 2; x++) {
      if (grid[cy][x] === '.') grid[cy][x] = '=';
    }
  }

  // Gear: the quest's needed gear waits in a near region (1-5 steps
  // from the trailhead side); the rest scatter through middle regions.
  const nearRegions = regions.filter((r) => [3, 4, 6, 7].includes(r.index));
  const midRegions = regions.filter((r) => [1, 3, 4, 5, 7].includes(r.index));
  const gearSpots = {};
  const place = (region, glyph) => {
    for (let tries = 0; tries < 40; tries++) {
      const x = (region.index % 3) * REGION_W + rng.int(1, REGION_W - 2);
      const y = Math.floor(region.index / 3) * REGION_H + rng.int(1, REGION_H - 2);
      if (grid[y][x] === '.' || grid[y][x] === '*') {
        grid[y][x] = glyph;
        return { x, y };
      }
    }
    grid[region.cy][region.cx] = glyph;
    return { x: region.cx, y: region.cy };
  };
  gearSpots[quest.needs] = place(rng.pick(nearRegions), { crampons: 'c', rope: 'r', lantern: 'l', bell: 'b', salt: 's' }[quest.needs]);
  for (const [gearKey, glyph] of [['crampons', 'c'], ['rope', 'r'], ['lantern', 'l'], ['bell', 'b'], ['salt', 's']]) {
    if (!gearSpots[gearKey]) gearSpots[gearKey] = place(rng.pick(midRegions), glyph);
  }

  // The true clue: a cairn in a near region, on the way up.
  const cairn = place(rng.pick(nearRegions), 'C');

  // Encounter triggers: one danger tile per dangerous region.
  const encounters = [];
  for (const r of regions) {
    if (!r.danger) continue;
    const spot = place(r, '!');
    encounters.push({ ...spot, kind: r.danger, region: r.index, spent: false });
  }

  return { grid, regions, start, goal, goalRegion, gearSpots, cairn, encounters, changed: false };
}

// The way back is not the way up: an avalanche seals the corridor
// home and meltwater floods the low crossing. Candidate AB places
// both changes on the shortest walks home — with and without the
// rope's chasm crossings, since the two walks can take different
// region chains. The sealed regions are the first region each
// walk crosses below the goal; the flooded regions are the last
// region each walk crosses above the trailhead. Debris blocks
// the old corridor tiles themselves, so the return leg really is
// changed where the climber must walk, whichever chain they take.
// A reachability check keeps the return hard, not impossible: if
// the debris would cut the only way home, the corridor is
// re-carved clean.
export function changePass(world, rng) {
  const { grid, regions } = world;
  // Carve the guaranteed route home first, then read both
  // shortest walks home over the resulting ground.
  carveCorridor(grid, world.goal.x, world.goal.y, world.start.x, world.start.y, rng);
  grid[world.start.y][world.start.x] = '>';
  const crossedOf = (route) => {
    const crossed = [];
    for (const tile of route || []) {
      const ri = regionIndexAt(tile.x, tile.y);
      if (ri !== world.goalRegion.index && ri !== 6 && !crossed.includes(ri)) crossed.push(ri);
    }
    return crossed;
  };
  const ropeRoute = shortestRouteHome(grid, world.goal, world.start, true) || [];
  const bareRoute = shortestRouteHome(grid, world.goal, world.start, false) || [];
  const ropeCrossed = crossedOf(ropeRoute);
  const bareCrossed = crossedOf(bareRoute);
  // The alternate chain: the shortest walk home that avoids the
  // first sealed region. Sealing both chains' first regions means
  // whichever way down the climber takes, the debris corners them.
  const altRoute = ropeCrossed.length
    ? shortestRouteHome(grid, world.goal, world.start, true, new Set([ropeCrossed[0]])) || []
    : [];
  const altCrossed = crossedOf(altRoute);
  // The other trailhead approach: the shortest walk home avoiding
  // the first walk's last region. Flooding both approaches (the
  // two regions beside the trailhead) means the meltwater corners
  // the climber whichever low ground they come down through.
  const dryRoute = ropeCrossed.length
    ? shortestRouteHome(grid, world.goal, world.start, true, new Set([ropeCrossed[ropeCrossed.length - 1]])) || []
    : [];
  const dryCrossed = crossedOf(dryRoute);
  const unique = (xs) => [...new Set(xs)];
  const sealedRegions = unique([
    ...(ropeCrossed.length ? [ropeCrossed[0]] : []),
    ...(altCrossed.length ? [altCrossed[0]] : []),
    ...(bareCrossed.length ? [bareCrossed[0]] : []),
  ]);
  const floodedRegions = unique([
    ...(ropeCrossed.length ? [ropeCrossed[ropeCrossed.length - 1]] : []),
    ...(altCrossed.length ? [altCrossed[altCrossed.length - 1]] : []),
    ...(dryCrossed.length ? [dryCrossed[dryCrossed.length - 1]] : []),
    ...(bareCrossed.length ? [bareCrossed[bareCrossed.length - 1]] : []),
  ]);
  if (!sealedRegions.length) sealedRegions.push(rng.pick(regions.filter((r) => r.index !== 6)).index);
  if (!floodedRegions.length) floodedRegions.push(7);
  const sealed = regions[sealedRegions[0]];
  const flooded = regions[floodedRegions[0]];

  // Avalanche: in each sealed region, debris blocks a stretch of
  // the walk that crosses it, plus scattered debris around it.
  // Scatter avoids corridor openings (tiles beside border rock),
  // so the debris reads as a blocked corridor, not a walled region.
  const blockedTiles = [];
  const routeForSealed = (sealedIndex) => {
    if (ropeCrossed[0] === sealedIndex) return ropeRoute;
    if (altCrossed[0] === sealedIndex) return altRoute;
    return bareRoute;
  };
  for (const sealedIndex of sealedRegions) {
    const route = routeForSealed(sealedIndex);
    const routeInSealed = route.filter((t) => regionIndexAt(t.x, t.y) === sealedIndex);
    if (routeInSealed.length > 4) {
      const mid = Math.floor(routeInSealed.length / 2);
      for (const t of routeInSealed.slice(mid - 2, mid + 3)) {
        if (grid[t.y][t.x] === '.') {
          grid[t.y][t.x] = '^';
          blockedTiles.push(t);
        }
      }
    }
    const x0 = (sealedIndex % 3) * REGION_W;
    const y0 = Math.floor(sealedIndex / 3) * REGION_H;
    let sealedCount = 0;
    for (let y = y0; y < y0 + REGION_H; y++) {
      for (let x = x0; x < x0 + REGION_W; x++) {
        if (grid[y][x] !== '.' || sealedCount >= 8 || !rng.chance(0.5)) continue;
        const besideRock = [[1, 0], [-1, 0], [0, 1], [0, -1]]
          .some(([dx, dy]) => grid[y + dy] && grid[y + dy][x + dx] === '#');
        if (besideRock) continue;
        grid[y][x] = '^';
        sealedCount++;
      }
    }
  }

  // Meltwater: flood the walk tiles and low ground in each
  // flooded region. Water stays walkable; it costs stamina and
  // forces the crossing decision on entry.
  for (const floodedIndex of floodedRegions) {
    for (const route of [ropeRoute, altRoute, dryRoute, bareRoute]) {
      for (const t of route) {
        if (regionIndexAt(t.x, t.y) === floodedIndex && grid[t.y][t.x] === '.') {
          grid[t.y][t.x] = 'w';
        }
      }
    }
    const fx = (floodedIndex % 3) * REGION_W;
    const fy = Math.floor(floodedIndex / 3) * REGION_H;
    for (let y = fy; y < fy + REGION_H; y++) {
      for (let x = fx; x < fx + REGION_W; x++) {
        if (grid[y][x] === '.' && rng.chance(0.3)) grid[y][x] = 'w';
      }
    }
  }

  // Keep one guaranteed route home: if the debris cut the only
  // way back, clear the blocked stretches again.
  if (!routeHomeExists(grid, world.goal, world.start)) {
    for (const t of blockedTiles) grid[t.y][t.x] = '.';
    carveCorridor(grid, world.goal.x, world.goal.y, world.start.x, world.start.y, rng);
    grid[world.start.y][world.start.x] = '>';
  }
  world.changed = true;
  return { sealedRegion: sealed, floodedRegion: flooded, sealedRegions, floodedRegions };
}

export function isWalkable(tile, gear) {
  if (tile === '#' || tile === 'T' || tile === '^') return false;
  if (tile === '=') return gear.has('rope');
  return true;
}
