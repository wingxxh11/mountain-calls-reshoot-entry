// encounters.js — ordinary encounters with a real tactical choice.
// Family A (the shipped game): every encounter offers three ways out
// whose costs differ by the gear you carry and the ground you stand
// on, so the same wolves end differently on ice, in pines, or at a
// choke point. Family B (the gated alternative): wolves are glyphs
// on the grid that hunt you turn by turn; position, not a menu,
// decides. Both change how the run ends: hit points, rations, storm
// time and warmth all carry forward.
//
// Candidate AB (Exp-063 merge) deepens the return leg: after the
// quest changes the pass, the sealed corridor and the flooded region
// each force one more three-way decision (avalanche debris,
// meltwater crossing) whose costs are gated by the same gear and
// resources. Each return choice carries a short `record` line so the
// run-end report can list what the way back actually cost.

export function encounterChoices(kind, state) {
  const { gear, onIce, rations, stamina = 10, warmth = 0 } = state;
  if (kind === 'wolves') {
    return [
      {
        key: '1',
        label: 'Throw salted meat',
        detail: rations > 0 ? 'safe pass, -1 ration' : 'no rations left — they will not wait',
        apply(s) {
          if (s.rations <= 0) return 'You reach for meat you do not have. The pack closes in: -4 HP.';
          s.rations -= 1;
          return 'The pack falls on the meat. You walk past, unhurried. -1 ration.';
        },
        hp(s) { return s.rations > 0 ? 0 : -4; },
      },
      {
        key: '2',
        label: 'Fight them off',
        detail: onIce && !gear.has('crampons')
          ? 'on ice without crampons: footing betrays you (-6 HP), but a pelt means warmth'
          : 'hard fight (-3 HP), a pelt means warmth +2',
        apply(s) {
          s.warmth += 2;
          return 'Steel and teeth. You win, bleeding, and take a pelt. Warmth +2.';
        },
        hp() { return onIce && !gear.has('crampons') ? -6 : -3; },
      },
      {
        key: '3',
        label: 'Back into the choke point',
        detail: 'wolves cannot surround you there: safe, but +6 storm turns, -2 stamina',
        apply(s) {
          s.turns += 6;
          s.stamina -= 2;
          return 'You give ground to the narrows. One wolf at a time is no wolf at all. The storm gains on you.';
        },
        hp() { return 0; },
      },
    ];
  }
  if (kind === 'rockfall') {
    return [
      {
        key: '1',
        label: 'Dash through the fall',
        detail: gear.has('rope') ? 'rope-anchored dash: -2 stamina, safe' : 'unanchored dash: -3 stamina, -3 HP if a stone finds you',
        apply(s) {
          s.stamina -= gear.has('rope') ? 2 : 3;
          return gear.has('rope')
            ? 'Anchored to the rope, you run the gauntlet clean.'
            : 'You run it loose and a stone clips your shoulder.';
        },
        hp() { return gear.has('rope') ? 0 : -3; },
      },
      {
        key: '2',
        label: 'Wait it out under the overhang',
        detail: 'safe, but +8 storm turns',
        apply(s) {
          s.turns += 8;
          return 'You watch the slope empty itself. Safe, and the storm is closer.';
        },
        hp() { return 0; },
      },
      {
        key: '3',
        label: 'Climb around the fall',
        detail: gear.has('crampons') || gear.has('rope') ? 'your gear makes the climb honest: -2 stamina' : 'bare-handed climb: -4 HP',
        apply(s) {
          s.stamina -= 2;
          return gear.has('crampons') || gear.has('rope')
            ? 'Crampons and rope turn the detour into a staircase.'
            : 'You climb on fingernails and luck, and pay for both.';
        },
        hp() { return gear.has('crampons') || gear.has('rope') ? 0 : -4; },
      },
    ];
  }
  if (kind === 'wraith') {
    return [
      {
        key: '1',
        label: 'Ring the shrine bell',
        detail: gear.has('bell') ? 'the bell banishes it: blessing, +3 HP' : 'you carry no bell — it laughs in frost',
        apply(s) {
          if (gear.has('bell')) s.hp = Math.min(s.maxHp, s.hp + 3);
          return gear.has('bell')
            ? 'One clear note. The wraith comes apart like breath on glass. +3 HP.'
            : 'No bell. The cold goes through you like a nail.';
        },
        hp() { return gear.has('bell') ? 0 : -5; },
      },
      {
        key: '2',
        label: 'Fight the wraith',
        detail: onIce && !gear.has('crampons') ? 'on ice without crampons: -7 HP' : 'a grim fight: -4 HP, and the ice calms',
        apply() { return 'You shatter its shape against the ice. It will not reform today.'; },
        hp() { return onIce && !gear.has('crampons') ? -7 : -4; },
      },
      {
        key: '3',
        label: 'Flee downhill',
        detail: 'safe, but you drop a ration in the snow',
        apply(s) {
          if (s.rations > 0) s.rations -= 1;
          s.turns += 3;
          return 'You slide away downhill, lighter by one ration.';
        },
        hp() { return 0; },
      },
    ];
  }
  if (kind === 'avalanche') {
    // Return leg, sealed corridor: the avalanche debris sits across
    // the old way down. Climb it (gear-gated), dig through it (storm
    // time), or drop to the meltwater line (warmth). hp() reads the
    // snapshot taken when the encounter opened, so the HP outcome
    // stays consistent even though apply() mutates state first.
    const geared = gear.has('rope') && gear.has('crampons');
    const halfGeared = gear.has('rope') || gear.has('crampons');
    return [
      {
        key: '1',
        label: 'Climb over the debris',
        detail: geared
          ? 'rope anchored, crampons biting: -2 stamina, safe'
          : halfGeared
            ? 'one anchor short of safe: -3 stamina, -2 HP on the shifting snow'
            : 'no rope, no crampons: the debris shifts under bare boots (-5 HP)',
        record: geared
          ? 'Avalanche: climbed the debris on rope and crampons'
          : halfGeared
            ? 'Avalanche: climbed the debris half-anchored, bleeding'
            : 'Avalanche: climbed the debris bare-booted, bleeding',
        apply(s) {
          s.stamina -= geared ? 2 : 3;
          return geared
            ? 'Rope taut, crampons biting, you walk up the avalanche like a staircase.'
            : 'The debris shifts and sighs under you. You top it scraped and shaking.';
        },
        hp() { return geared ? 0 : halfGeared ? -2 : -5; },
      },
      {
        key: '2',
        label: 'Dig through the debris',
        detail: 'safe, but slow work: -2 stamina, +10 storm turns',
        record: 'Avalanche: dug through, giving the storm 10 turns',
        apply(s) {
          s.stamina -= 2;
          s.turns += 10;
          return 'You tunnel through the packed snow with numb hands. Behind you, the storm is closer.';
        },
        hp() { return 0; },
      },
      {
        key: '3',
        label: 'Drop to the meltwater line',
        detail: warmth >= 2
          ? 'the long way down and back up: -2 warmth, +4 storm turns'
          : 'the long way down and back up: -2 warmth, and you are already cold (-2 HP)',
        record: 'Avalanche: dropped to the meltwater line, spending warmth',
        apply(s) {
          s.warmth -= 2;
          s.turns += 4;
          return 'You slide down to the meltwater line and pick along the wet stones, colder with every step.';
        },
        hp() { return warmth >= 2 ? 0 : -2; },
      },
    ];
  }
  if (kind === 'meltwater') {
    // Return leg, flooded region: meltwater covers the low way home.
    // Ford it (crampons gate the HP cost), bridge it (stamina and
    // storm time), or walk the bank (rations).
    const cramponed = gear.has('crampons');
    return [
      {
        key: '1',
        label: 'Ford the meltwater',
        detail: cramponed
          ? 'crampons grip the slick stones: -1 stamina, safe'
          : 'bare boots on slick stone in icy water: -4 HP',
        record: cramponed
          ? 'Meltwater: forded it on crampons'
          : 'Meltwater: forded it bare-booted, half-drowned',
        apply(s) {
          s.stamina -= 1;
          return cramponed
            ? 'Crampons bite through the current. You cross dry above the knees.'
            : 'The current takes your feet twice. You haul out gasping and half-drowned.';
        },
        hp() { return cramponed ? 0 : -4; },
      },
      {
        key: '2',
        label: 'Build a snow bridge',
        detail: 'pack snow and stones across: -3 stamina, +6 storm turns, safe',
        record: 'Meltwater: built a snow bridge, giving the storm 6 turns',
        apply(s) {
          s.stamina -= 3;
          s.turns += 6;
          return 'You pack a bridge of snow and stone and walk over your own work.';
        },
        hp() { return 0; },
      },
      {
        key: '3',
        label: 'Follow the bank to a narrows',
        detail: rations > 0
          ? 'the long bank walk eats a meal: -1 ration, safe'
          : 'no rations left for the long bank walk: you go hungry (-2 HP)',
        record: rations > 0
          ? 'Meltwater: followed the bank, spending a ration'
          : 'Meltwater: followed the bank hungry',
        apply(s) {
          if (s.rations > 0) s.rations -= 1;
          else s.turns += 4;
          return rations > 0
            ? 'You eat as you walk the bank to where the water narrows and step across.'
            : 'Hungry and slow, you walk the bank to the narrows and step across.';
        },
        hp() { return rations > 0 ? 0 : -2; },
      },
    ];
  }
  // bats
  return [
    {
      key: '1',
      label: 'Flare the lantern',
      detail: gear.has('lantern') ? 'light empties the cave roof: safe' : 'no lantern — darkness keeps its teeth',
      apply() {
        return gear.has('lantern')
          ? 'Lantern high, you walk under a storm of wings that will not touch the light.'
          : 'You wave at darkness. The darkness bites back.';
      },
      hp() { return gear.has('lantern') ? 0 : -3; },
    },
    {
      key: '2',
      label: 'Swing through the swarm',
      detail: '-3 HP, but you keep your pace and your rations',
      apply() { return 'You beat a path through wings and noise, scratched but moving.'; },
      hp() { return -3; },
    },
    {
      key: '3',
      label: 'Crawl low and slow',
      detail: 'safe, -2 stamina, +4 storm turns',
      apply(s) {
        s.stamina -= 2;
        s.turns += 4;
        return 'Belly to the cave floor, you crawl under the swarm. Slow, safe, filthy.';
      },
      hp() { return 0; },
    },
  ];
}

export const ENCOUNTER_TITLES = {
  wolves: 'Wolves on the trail',
  rockfall: 'Rockfall above you',
  wraith: 'The ice wraith',
  bats: 'Bats in the dark',
  avalanche: 'Avalanche debris blocks the way back',
  meltwater: 'Meltwater crossing on the way back',
};

// Family B: positional wolves. Each turn every wolf steps greedily
// toward the adventurer; standing in a one-wide corridor means only
// one wolf can reach you, and bumping a wolf attacks it.
export function stepWolves(wolves, player, walkable) {
  let damage = 0;
  for (const wolf of wolves) {
    if (wolf.hp <= 0) continue;
    const dx = Math.sign(player.x - wolf.x);
    const dy = Math.sign(player.y - wolf.y);
    const tries = Math.abs(player.x - wolf.x) >= Math.abs(player.y - wolf.y)
      ? [[wolf.x + dx, wolf.y], [wolf.x, wolf.y + dy]]
      : [[wolf.x, wolf.y + dy], [wolf.x + dx, wolf.y]];
    for (const [nx, ny] of tries) {
      if (nx === player.x && ny === player.y) {
        damage += 2;
        break;
      }
      if (walkable(nx, ny)) {
        wolf.x = nx;
        wolf.y = ny;
        break;
      }
    }
  }
  return damage;
}
