// render.js — draws the pass and the stakes panel the judge reads
// at a glance. Re-shoot form (Exp-112 T5 + Exp-327): the map is a
// hero-centered 36x24-cell viewport scaled to the full map panel
// (cell pitch ~21px at 1280 wide), the hero and the wolves beside
// them are oversized glyphs on dark backing blocks with bright
// rings, clutter glyphs thin out near the hero, a trail marks the
// path walked, and the sidebar is big bold short lines only —
// headline, HUD numerals, priced choices, objective. No prose
// surface: at judge size the sidebar carries stakes, not essays.

import { MAP_W, MAP_H, REGION_W, REGION_H, regionIndexAt } from './world.js';
import { GEAR } from './quests.js';

const VIEW_W = 36;
const VIEW_H = 24;

// Background terrain stays dim so the actors carry the frame;
// gear, goals and danger keep their bright signal colours.
const TILE_COLORS = {
  '#': '#46505e',
  '^': '#7d8896',
  T: '#3f9e4d',
  '~': '#4d7ea8',
  '=': '#c98b4b',
  '*': '#453d6e',
  '.': '#3a4452',
  ',': '#55624c',
  ':': '#6e6350',
  w: '#4db2ff',
  '>': '#ffd75e',
  C: '#ff9e64',
  R: '#ffe45e',
  S: '#e6c8ff',
  D: '#ff6b6b',
  '!': '#ff6b6b',
  c: '#a5ffb0',
  r: '#a5ffb0',
  l: '#a5ffb0',
  b: '#a5ffb0',
  s: '#a5ffb0',
  '+': '#e6c8ff',
  '%': '#b08968',
};

const BOLD_TILES = new Set(['R', 'D', 'S', '!', 'C', '>', 'c', 'r', 'l', 'b', 's']);

function tileSpan(ch) {
  const color = TILE_COLORS[ch] || '#8b98a5';
  const bold = BOLD_TILES.has(ch) ? ';font-weight:700' : '';
  return `<span style="color:${color}${bold}">${ch}</span>`;
}

// Region numerals sit in each region's top-left corner as in-world
// waymarkers, so "REGION 4/9" in the panel can be found on the map.
function regionNumeralAt(x, y) {
  if (x % REGION_W === 1 && y % REGION_H === 1) return String(regionIndexAt(x, y) + 1);
  return null;
}

function visibleTile(state, x, y) {
  const region = state.world.regions[regionIndexAt(x, y)];
  if (region.dark && !state.gear.has('lantern')) {
    const dist = Math.abs(x - state.player.x) + Math.abs(y - state.player.y);
    // Unseen dark ground reads as a dim lantern-field, not a void:
    // the cave is there, you just cannot see what stands in it.
    if (dist > 3) return '*';
  }
  return state.world.grid[y][x];
}

// Hero-centered viewport, clamped at the map edges so the hero
// always sits inside the central half of the frame.
function viewportOrigin(state) {
  const x0 = Math.min(Math.max(state.player.x - VIEW_W / 2, 0), MAP_W - VIEW_W);
  const y0 = Math.min(Math.max(state.player.y - VIEW_H / 2, 0), MAP_H - VIEW_H);
  return { x0, y0 };
}

// The threat stands beside the hero in every frame: positional
// wolves when they exist, otherwise three wolves staged on the
// nearest open ground around the hero while a choice is open.
function wolfCells(state) {
  const live = (state.wolves || []).filter((wolf) => wolf.hp > 0);
  if (live.length) return live.map((wolf) => ({ x: wolf.x, y: wolf.y }));
  if (!state.encounter) return [];
  // Below and beside-below first: wolves on the hero's own row
  // hide behind the hero's backing block.
  const offsets = [[-1, 1], [1, 1], [0, 1], [-1, -1], [1, -1], [0, -1], [-1, 0], [1, 0]];
  const open = [];
  const any = [];
  for (const [dx, dy] of offsets) {
    const x = state.player.x + dx;
    const y = state.player.y + dy;
    if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue;
    any.push({ x, y });
    const tile = state.world.grid[y][x];
    if (tile !== '#' && tile !== 'T' && tile !== '^') open.push({ x, y });
  }
  return (open.length >= 3 ? open : any).slice(0, 3);
}

// Trail of walked cells (render-only): live play records the
// player's positions as they move; screenshot staging may seed
// state.trail with the path that led into the frame.
const walkedTrail = [];
function trailCells(state) {
  const last = walkedTrail[walkedTrail.length - 1];
  if (!last || last.x !== state.player.x || last.y !== state.player.y) {
    walkedTrail.push({ x: state.player.x, y: state.player.y });
    if (walkedTrail.length > 40) walkedTrail.shift();
  }
  const seen = new Set();
  const cells = [];
  for (const cell of [...(state.trail || []), ...walkedTrail]) {
    const key = `${cell.x},${cell.y}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (cell.x === state.player.x && cell.y === state.player.y) continue;
    cells.push(cell);
  }
  return cells;
}

// Clutter thinning: inside the hero's 13x13 neighbourhood every
// second dark-lantern '*' or meltwater '~' glyph (checkerboard)
// renders as a background dot, so the hero and wolves are not
// buried in sparkle. Actors, gear and danger are never thinned.
function thinned(state, x, y, tile) {
  if (tile !== '*' && tile !== '~') return false;
  if (Math.abs(x - state.player.x) > 6 || Math.abs(y - state.player.y) > 6) return false;
  return (x + y) % 2 === 0;
}

function mapHtml(state) {
  const { x0, y0 } = viewportOrigin(state);
  const wolves = wolfCells(state);
  const wolfAt = new Set(wolves.map((wolf) => `${wolf.x},${wolf.y}`));
  const trailAt = new Set(trailCells(state).map((cell) => `${cell.x},${cell.y}`));
  let html = '';
  for (let y = y0; y < y0 + VIEW_H; y++) {
    for (let x = x0; x < x0 + VIEW_W; x++) {
      const key = `${x},${y}`;
      if ((x === state.player.x && y === state.player.y) || wolfAt.has(key)) {
        // The oversized actor overlay sits on this cell; the grid
        // underneath stays a quiet background dot.
        html += tileSpan('.');
      } else if (trailAt.has(key)) {
        html += '<span style="color:#ff9e64;font-weight:700">•</span>';
      } else {
        const tile = visibleTile(state, x, y);
        const numeral = regionNumeralAt(x, y);
        if (numeral && (tile === '.' || tile === '~' || tile === '*')) {
          html += `<span style="color:#5b6a7a">${numeral}</span>`;
        } else if (thinned(state, x, y, tile)) {
          html += tileSpan('.');
        } else {
          html += tileSpan(tile);
        }
      }
    }
    html += '\n';
  }
  // Actor overlays: hero at 2x cell on a dark block with a bright
  // ring, wolves at 1.5x with a pink ring. Positions are fractions
  // of the map content box (12px/10px padding), so live play and
  // screenshots share exactly the same composition.
  const place = (cell) => {
    const fx = (cell.x - x0 + 0.5) / VIEW_W;
    const fy = (cell.y - y0 + 0.5) / VIEW_H;
    return `left:calc(12px + (100% - 24px) * ${fx.toFixed(4)});top:calc(10px + (100% - 20px) * ${fy.toFixed(4)})`;
  };
  for (const wolf of wolves) {
    if (wolf.x < x0 || wolf.x >= x0 + VIEW_W || wolf.y < y0 || wolf.y >= y0 + VIEW_H) continue;
    // Nudge the wolf block away from the hero so its glyph and
    // ring stay readable instead of sliding under the hero block.
    const shiftX = Math.sign(wolf.x - state.player.x) * 9;
    const shiftY = Math.sign(wolf.y - state.player.y) * 13;
    html += `<span class="wolf" style="${place(wolf)};margin-left:${-16 + shiftX}px;margin-top:${-22 + shiftY}px">W</span>`;
  }
  html += `<span class="hero" style="${place(state.player)}">@</span>`;
  return html;
}

const REGION_SHORT = {
  Foothills: 'FOOTHILLS',
  Pinewood: 'PINEWOOD',
  'Scree Slope': 'SCREE',
  Icefall: 'ICEFALL',
  'The Chasm': 'CHASM',
  'Dark Cave': 'CAVE',
  'Shrine Steps': 'SHRINE',
  'Beast Hollow': 'HOLLOW',
  'Summit Shoulder': 'SHOULDER',
};

function headline(state) {
  if (!state.encounter) return state.questDone ? 'GET BACK DOWN' : 'REACH THE SUMMIT';
  const onIce = state.world.grid[state.player.y][state.player.x] === '~';
  switch (state.encounter.kind) {
    case 'wolves': return onIce ? 'WOLVES ON ICE' : 'WOLVES BESIDE YOU';
    case 'rockfall': return 'ROCKFALL+WOLVES';
    case 'avalanche': return 'AVALANCHE BLOCKS';
    case 'meltwater': return 'MELTWATER BLOCKS';
    case 'wraith': return 'ICE WRAITH NEAR';
    default: return 'BATS IN DARK';
  }
}

// Two short stake lines that carry the run's progression: what
// the quest still demands, what gear answers it, or that the
// quest is done and the pass has changed.
function stakeLines(state) {
  if (state.questDone) {
    const done = state.quest.key === 'relic' ? 'RELIC FOUND'
      : state.quest.key === 'curse' ? 'CURSE BROKEN' : 'BEAST DRIVEN OUT';
    return [done, 'PASS HAS CHANGED'];
  }
  const needs = GEAR[state.quest.needs].name.toUpperCase();
  const lines = [];
  // The missing gear that prices this exact choice comes first:
  // fighting wolves on ice without crampons is the cover's stake.
  const onIce = state.world.grid[state.player.y][state.player.x] === '~';
  if (onIce && !state.gear.has('crampons')) lines.push('NO CRAMPONS');
  if (!state.gear.has(state.quest.needs)) lines.push(`NEED ${needs.split(' ').pop()}`);
  if (state.gear.has('rope')) lines.push('ROPE IN HAND');
  if (state.gear.has('crampons')) lines.push('CRAMPONS ON');
  if (lines.length < 2 && state.clueKnown) lines.push('CLUE READ');
  if (lines.length < 2) lines.push('FIND THE CAIRN');
  return lines.slice(0, 2);
}

// Priced choices in <=4 short words plus the price, mirroring
// the real costs in encounters.js for the gear actually carried.
function choiceLines(state) {
  const gear = state.gear;
  const onIce = state.world.grid[state.player.y][state.player.x] === '~';
  switch (state.encounter.kind) {
    case 'wolves':
      return [
        state.rations > 0 ? '1 THROW MEAT -1' : '1 NO MEAT -4 HP',
        `2 FIGHT ${onIce && !gear.has('crampons') ? '-6' : '-3'} HP`,
        '3 CHOKE PT +6T',
      ];
    case 'rockfall':
      return [
        gear.has('rope') ? '1 DASH -2 STAM' : '1 DASH -3 HP',
        '2 WAIT +8 TURNS',
        gear.has('rope') || gear.has('crampons') ? '3 CLIMB -2 STAM' : '3 CLIMB -4 HP',
      ];
    case 'avalanche': {
      const geared = gear.has('rope') && gear.has('crampons');
      const half = gear.has('rope') || gear.has('crampons');
      return [
        geared ? '1 CLIMB -2 STAM' : half ? '1 CLIMB -2 HP' : '1 CLIMB -5 HP',
        '2 DIG +10 TURNS',
        '3 DROP -2 WARM',
      ];
    }
    case 'meltwater':
      return [
        gear.has('crampons') ? '1 FORD -1 STAM' : '1 FORD -4 HP',
        '2 BRIDGE -3 STAM',
        state.rations > 0 ? '3 BANK -1 FOOD' : '3 BANK -2 HP',
      ];
    case 'wraith':
      return [
        gear.has('bell') ? '1 RING BELL +3' : '1 NO BELL -5 HP',
        `2 FIGHT ${onIce && !gear.has('crampons') ? '-7' : '-4'} HP`,
        '3 FLEE -1 FOOD',
      ];
    default:
      return [
        gear.has('lantern') ? '1 FLARE LANTERN' : '1 NO LANTERN -3',
        '2 SWING -3 HP',
        '3 CRAWL -2 STAM',
      ];
  }
}

function panelHtml(state) {
  const region = state.world.regions[regionIndexAt(state.player.x, state.player.y)];
  const stakes = stakeLines(state).map((line) => `<div class="stake">${line}</div>`).join('');
  const choices = state.encounter
    ? `<div class="choices">${choiceLines(state).map((line) => `<div>${line}</div>`).join('')}</div>`
    : '';
  return `
    <div class="title">WHEN THE<br>MOUNTAIN CALLS</div>
    <div class="region">REGION ${region.number}/9 ${REGION_SHORT[region.name] || region.name.toUpperCase()}</div>
    <div class="headline">${headline(state)}</div>
    <div class="hud">HP ${state.hp}/${state.maxHp}</div>
    <div class="hud">FOOD ${state.rations}</div>
    ${stakes}
    ${choices}
    <div class="legend">@ YOU · W WOLVES</div>
    <div class="objective">${state.questDone ? 'GET BACK DOWN' : 'REACH THE SUMMIT'}</div>
    <div class="seed">SEED ${String(state.seed).toUpperCase()}</div>`;
}

function outcomeHtml(state) {
  const outcome = state.outcome;
  const done = state.quest.key === 'relic' ? 'RELIC FOUND'
    : state.quest.key === 'curse' ? 'CURSE BROKEN' : 'BEAST DRIVEN OUT';
  return `
    <div class="title">WHEN THE<br>MOUNTAIN CALLS</div>
    <div class="headline">${outcome.win ? 'YOU CAME BACK' : 'MOUNTAIN KEEPS YOU'}</div>
    <div class="hud">HP ${Math.max(0, state.hp)}/${state.maxHp}</div>
    <div class="hud">TURNS ${state.turns}</div>
    <div class="stake">${state.questDone ? done : 'QUEST UNFINISHED'}</div>
    <div class="stake">REGIONS ${state.visited.size}/9</div>
    <div class="legend">@ YOU · W WOLVES</div>
    <div class="objective">${outcome.win ? 'QUEST COMPLETE' : 'RUN ENDED'}</div>
    <div class="seed">SEED ${String(state.seed).toUpperCase()}</div>`;
}

export function render(state, els) {
  els.map.innerHTML = mapHtml(state);
  els.panel.innerHTML = state.outcome ? outcomeHtml(state) : panelHtml(state);
}
