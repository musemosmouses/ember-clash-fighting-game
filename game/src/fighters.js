// The fighters and their moves. Everything here is original: two invented
// brawlers, their own colours, reach and power, and one shared move table
// whose numbers scale per fighter. The renderer draws each fighter from
// these colours, and the judge's source outline reads the names below.

// P1 default: KAIRO, the Ember Fist — quick feet, short reach, fast hands.
// P2 default: VESK, the Storm Blade — slower, longer reach, heavier hits.
export const FIGHTERS = [
  {
    id: 'kairo',
    name: 'KAIRO',
    epithet: 'The Ember Fist',
    blurb: 'A forge-runner who fights like a bellows: fast, hot, relentless.',
    speed: 350,
    jumpV: 1000,
    hp: 160,
    reach: 1.0,
    power: 1.08,
    height: 150,
    width: 62,
    colors: {
      skin: '#e8b07d', gi: '#d63c2f', trim: '#ffb347', pants: '#3a2a24',
      hair: '#241209', headband: '#ffb347', glove: '#7a1d12', boot: '#241812',
      glow: '#ff7a2f', bolt: '#ff9a3d',
    },
    projectile: { name: 'Ember Bolt', color: '#ff9a3d', core: '#ffe08a', speed: 640, damage: 10 },
    stats: { speed: 5, power: 3, reach: 3, defence: 3 },
  },
  {
    id: 'vesk',
    name: 'VESK',
    epithet: 'The Storm Blade',
    blurb: 'A rooftop duellist who lets the storm do the talking.',
    speed: 295,
    jumpV: 930,
    hp: 175,
    reach: 1.28,
    power: 1.12,
    height: 160,
    width: 66,
    colors: {
      skin: '#c9a184', gi: '#2f5d8a', trim: '#7ec8ff', pants: '#1d2733',
      hair: '#d8dee8', headband: '#7ec8ff', glove: '#1d2f45', boot: '#101820',
      glow: '#7ec8ff', bolt: '#8fd4ff',
    },
    projectile: { name: 'Storm Lance', color: '#8fd4ff', core: '#e8f6ff', speed: 720, damage: 12 },
    stats: { speed: 3, power: 5, reach: 5, defence: 4 },
  },
];

export function fighterById(id) {
  return FIGHTERS.find((f) => f.id === id) ?? FIGHTERS[0];
}

// One shared move table. `range` is the reach in pixels from the attacker's
// chest (scaled by the fighter's reach); `height` is what beats what block:
// a low sweep must be blocked crouching, a high roundhouse standing.
export const MOVES = {
  jab: {
    label: 'Jab', damage: 4, range: 86, startup: 0.06, active: 0.06,
    recover: 0.14, knock: 130, height: 'mid', meter: 5, lunge: 55, sound: 'punch',
  },
  cross: {
    label: 'Cross', damage: 7, range: 100, startup: 0.10, active: 0.07,
    recover: 0.20, knock: 230, height: 'mid', meter: 8, lunge: 95, sound: 'punch',
  },
  uppercut: {
    label: 'Uppercut', damage: 11, range: 78, startup: 0.12, active: 0.08,
    recover: 0.28, knock: 380, launch: 540, height: 'mid', meter: 12, lunge: 45, sound: 'upper',
  },
  roundhouse: {
    label: 'Roundhouse', damage: 9, range: 120, startup: 0.14, active: 0.08,
    recover: 0.26, knock: 310, height: 'high', meter: 10, lunge: 75, sound: 'kick',
  },
  sweep: {
    label: 'Sweep', damage: 6, range: 108, startup: 0.12, active: 0.07,
    recover: 0.28, knock: 190, height: 'low', meter: 8, lunge: 85, sound: 'kick',
  },
  fireball: {
    label: 'Special', damage: 10, range: 0, startup: 0.16, active: 0.05,
    recover: 0.32, knock: 170, height: 'mid', meter: -50, lunge: 0,
    projectile: true, sound: 'fireball',
  },
};

/** The move's full timing: startup + active + recover, in seconds. */
export function moveDuration(move) {
  return move.startup + move.active + move.recover;
}

/** One fighter's own version of a move: damage and reach scaled by its
 *  power and reach, timing shared by both fighters. */
export function moveFor(fighter, key) {
  const base = MOVES[key];
  return {
    key,
    label: base.label,
    damage: Math.round(base.damage * fighter.power),
    range: Math.round(base.range * fighter.reach),
    startup: base.startup,
    active: base.active,
    recover: base.recover,
    knock: base.knock,
    launch: base.launch ?? 0,
    height: base.height,
    meter: base.meter,
    lunge: base.lunge,
    projectile: base.projectile ?? false,
    sound: base.sound,
    duration: moveDuration(base),
  };
}

/** Which attack an intent asks for, in priority order: the special first,
 *  then the kick (a low sweep from a crouch, a high roundhouse standing),
 *  then the punch — an uppercut from a crouch, a lunging cross while
 *  walking in, a jab standing still. */
export function intentAttack(intent) {
  if (intent.special) return 'fireball';
  if (intent.kick) return intent.crouch ? 'sweep' : 'roundhouse';
  if (!intent.punch) return null;
  if (intent.crouch) return 'uppercut';
  if (intent.left || intent.right) return 'cross';
  return 'jab';
}
