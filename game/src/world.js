// The fight itself: fixed-step physics, the move state machine, blocking
// and chip damage, projectiles, the super meter, best-of-3 rounds, the
// 60-second clock, and the CPU opponent. Nothing here reads the clock or
// Math.random — everything random comes from the world's seeded generator,
// so a seeded run replays exactly.
import {
  FIELD, STEP, ROUND_TIME, ROUNDS_TO_WIN, GRAVITY, SPAWN_GAP,
  METER_MAX, METER_SPECIAL_COST, CHIP_SHARE, HIT_STOP, KO_SLOWMO,
  INTRO_SECONDS, ROUND_END_SECONDS, MATCH_END_SECONDS, STAGES,
} from './config.js';
import { fighterById, moveFor, intentAttack } from './fighters.js';

export const EVENT_HIT = 1;
export const EVENT_BLOCK = 2;
export const EVENT_KO = 4;
export const EVENT_ROUND = 8;
export const EVENT_MATCH = 16;
export const EVENT_FIREBALL = 32;
export const EVENT_RAGE = 64;

const WALL_LEFT = 46;
const WALL_RIGHT = FIELD.width - 46;
const BODY_PUSH = 64;
const DASH_SPEED = 720;
const DASH_TIME = 0.16;
const BLOCK_STUN = 0.22;
const HIT_STUN_BASE = 0.32;
/** Ember Rage (Tekken's Rage, ours): below a quarter of max health a
 *  fighter burns hotter — +10% damage, chip taken cut by 70% — with a red
 *  aura and a glowing health bar, so a lost round can still turn around. */
const RAGE_HP = 0.25;
const RAGE_DAMAGE = 1.1;
const RAGE_CHIP = 0.3;
/** A counter hit (Street Fighter's COUNTER!): catching the foe mid-swing
 *  deals +25% damage and a longer hit-stop, rewarding the read. */
const COUNTER_DAMAGE = 1.25;

/** One fighter at the start of a round: full health, an empty meter, facing
 *  the foe, feet on the ground. */
function spawnFighter(def, x, facing) {
  return {
    def, x, y: FIELD.groundY, vx: 0, vy: 0, facing,
    hp: def.hp, maxHp: def.hp, meter: 0,
    state: 'idle', stateT: 0,
    attack: null, blocking: false, crouching: false, airborne: false,
    roundsWon: 0, combo: 0, comboT: 0, raging: false,
    hitStun: 0, blockStun: 0, dashT: 0, dashDir: 0,
    ai: { nextThink: 0, plan: 'approach', planT: 0, coolUntil: 0 },
  };
}

export function createWorld(rng, opts = {}) {
  const stage = STAGES[opts.stage ?? 0] ?? STAGES[0];
  const world = {
    rng,
    stage,
    mode: opts.mode ?? 'cpu',
    difficulty: opts.difficulty ?? 1,
    fighters: [],
    round: 1,
    phase: 'intro',
    phaseT: 0,
    timer: ROUND_TIME,
    time: 0,
    projectiles: [],
    particles: [],
    floats: [],
    shake: 0,
    hitStop: 0,
    slowmo: 0,
    banner: { text: 'ROUND 1', sub: '', t: INTRO_SECONDS },
    matchWinner: null,
    roundWinner: null,
    firstHitDone: false,
  };

  function placeFighters() {
    const cx = FIELD.width / 2;
    world.fighters = [
      spawnFighter(fighterById(opts.p1 ?? 'kairo'), cx - SPAWN_GAP / 2, 1),
      spawnFighter(fighterById(opts.p2 ?? 'vesk'), cx + SPAWN_GAP / 2, -1),
    ];
  }

  function startRound(keepWins = true) {
    // A new round re-spawns the fighters at full health — but the rounds
    // already won stay won. (Spawning fresh objects used to wipe them, so
    // a match could never end.)
    const wins = keepWins ? world.fighters.map((f) => f.roundsWon) : [0, 0];
    placeFighters();
    world.fighters.forEach((f, i) => { f.roundsWon = wins[i] ?? 0; });
    world.timer = ROUND_TIME;
    world.projectiles = [];
    world.phase = 'intro';
    world.phaseT = 0;
    world.firstHitDone = false;
    world.banner = { text: `ROUND ${world.round}`, sub: 'First to 2 rounds takes the match', t: INTRO_SECONDS };
    world.roundWinner = null;
  }

  /** A burst of sparks from a point, flying out in all directions. */
  function burst(x, y, color, count, speed, life, size, grav) {
    for (let i = 0; i < count; i += 1) {
      const angle = rng.range(0, Math.PI * 2);
      const v = rng.range(speed * 0.3, speed);
      world.particles.push({
        x, y,
        vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - speed * 0.25,
        life: rng.range(life * 0.5, life), maxLife: life,
        size: rng.range(size * 0.6, size * 1.4), color, grav: grav ?? 900,
      });
    }
  }

  /** A floating damage number (or BLOCK) that rises and fades. */
  function floatText(x, y, text, color) {
    world.floats.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
  }

  /** Add to a fighter's super meter, clamped to the bar. */
  function addMeter(fighter, amount) {
    fighter.meter = Math.max(0, Math.min(METER_MAX, fighter.meter + amount));
  }

  /** Light the Ember Rage when a fighter drops under a quarter of max
   *  health: once per round, a red burst, an "EMBER RAGE!" callout, and the
   *  EVENT_RAGE flag so the sound can play. Returns the event flag (0 if
   *  nothing lit). */
  function maybeRage(fighter) {
    if (fighter.raging || fighter.hp <= 0 || fighter.hp > fighter.maxHp * RAGE_HP) return 0;
    fighter.raging = true;
    burst(fighter.x, fighter.y - fighter.def.height * 0.6, '#ff4d5e', 22, 520, 0.6, 6, 800);
    floatText(fighter.x, fighter.y - fighter.def.height - 34, 'EMBER RAGE!', '#ff4d5e');
    return EVENT_RAGE;
  }

  /** Whether a strike is a counter hit: the defender is mid-swing, still in
   *  the startup or active frames of its own attack, and gets caught. */
  function isCounter(defender) {
    const atk = defender.attack;
    return defender.state === 'attack' && atk !== null
      && atk.t < atk.move.startup + atk.move.active;
  }

  /** The damage a strike actually deals: a raging attacker hits 10% harder,
   *  a counter hit 25% harder, both stacking when they meet. */
  function strikeDamage(attacker, move, counter) {
    let damage = move.damage;
    if (attacker.raging) damage = Math.round(damage * RAGE_DAMAGE);
    if (counter) damage = Math.round(damage * COUNTER_DAMAGE);
    return damage;
  }

  /** Close a round: the winner's tally grows, the winner strikes a pose,
   *  and the banner names the round — or the match, when that was the
   *  second round taken. A draw (null) replays the round with no winner. */
  function endRound(winnerIdx) {
    world.roundWinner = winnerIdx;
    world.phase = 'roundEnd';
    world.phaseT = 0;
    if (winnerIdx !== null) {
      const winner = world.fighters[winnerIdx];
      winner.roundsWon += 1;
      winner.state = 'win';
      winner.stateT = 0;
      winner.attack = null;
      if (winner.roundsWon >= ROUNDS_TO_WIN) {
        world.matchWinner = winnerIdx;
        world.banner = { text: 'K.O.!', sub: `${winner.def.name} takes the match`, t: ROUND_END_SECONDS };
      } else {
        world.banner = { text: 'K.O.!', sub: `${winner.def.name} takes round ${world.round}`, t: ROUND_END_SECONDS };
      }
    } else {
      world.banner = { text: 'DRAW', sub: 'Neither fighter falls — round again', t: ROUND_END_SECONDS };
    }
    return EVENT_KO | EVENT_ROUND;
  }

  /** Settle one strike that reached its target: work out whether the guard
   *  held, then apply chip or full damage, stun, knockback, meter, sparks,
   *  hit-stop and shake — and a knockout when the health runs out. */
  function resolveHit(attacker, defender, move, events) {
    const strikeX = attacker.x + attacker.facing * (move.range * 0.55);
    const headY = defender.y - defender.def.height;
    const closeEnough = Math.abs(strikeX - defender.x) < move.range * 0.55 + defender.def.width / 2 + 14;
    const sameHeight = attacker.y > headY - 90 && attacker.y < defender.y + 10;
    if (!closeEnough || !sameHeight) return events;
    // A guard holds only at the right height: crouch against a low sweep,
    // stand against a high roundhouse, either way against a mid strike.
    const guardHeld = defender.state === 'block' && (
      move.height === 'mid'
      || (move.height === 'low' && defender.crouching)
      || (move.height === 'high' && !defender.crouching)
    );
    const hx = defender.x - defender.facing * 10;
    const hy = defender.y - defender.def.height * 0.62;
    // A counter hit only counts on a clean hit, never on a guard.
    const counter = !guardHeld && isCounter(defender);
    const damage = strikeDamage(attacker, move, counter);
    if (guardHeld) {
      let chip = Math.max(1, Math.round(move.damage * CHIP_SHARE));
      // A raging defender shrugs off most chip damage, Tekken-style.
      if (defender.raging) chip = Math.round(chip * RAGE_CHIP);
      defender.hp = Math.max(1, defender.hp - chip);
      defender.blockStun = BLOCK_STUN;
      defender.vx = attacker.facing * 160;
      defender.state = 'block';
      defender.stateT = 0;
      addMeter(defender, 4);
      addMeter(attacker, 3);
      burst(hx, hy, '#7ec8ff', 8, 260, 0.3, 4, 300);
      floatText(hx, hy - 26, 'BLOCK', '#7ec8ff');
      return events | EVENT_BLOCK | maybeRage(defender);
    }
    defender.hp -= damage;
    defender.hitStun = HIT_STUN_BASE + damage * 0.012;
    defender.state = 'hit';
    defender.stateT = 0;
    defender.attack = null;
    defender.vx = attacker.facing * move.knock;
    if (move.launch > 0) {
      defender.vy = -move.launch;
      defender.airborne = true;
      defender.y -= 2;
    }
    // The attacker's combo grows and its window refreshes; the defender's
    // own combo dies with the hit.
    attacker.combo += 1;
    attacker.comboT = 1.5;
    defender.combo = 0;
    defender.comboT = 0;
    addMeter(attacker, move.meter);
    addMeter(defender, 5);
    // A counter hit freezes the action a beat longer, so the read reads.
    world.hitStop = counter ? 0.11 : HIT_STOP;
    world.shake = Math.min(14, 5 + damage);
    burst(hx, hy, attacker.def.colors.glow, 14, 420, 0.45, 5, 900);
    burst(hx, hy, '#ffffff', 5, 300, 0.25, 3, 400);
    floatText(hx, hy - 30, `-${damage}`, '#ffd34d');
    if (counter) {
      floatText(hx, hy - 62, 'COUNTER!', '#ff4d5e');
    }
    if (!world.firstHitDone) {
      world.firstHitDone = true;
      floatText(hx, hy - 92, 'FIRST ATTACK', '#ffffff');
    }
    const rageEvent = maybeRage(defender);
    if (defender.hp <= 0) {
      defender.hp = 0;
      defender.state = 'ko';
      defender.stateT = 0;
      defender.vx = attacker.facing * 420;
      defender.vy = -260;
      defender.airborne = true;
      world.slowmo = KO_SLOWMO;
      world.hitStop = 0.14;
      burst(defender.x, defender.y - 60, '#ff4d5e', 26, 560, 0.7, 6, 1100);
      return events | EVENT_HIT | EVENT_KO | rageEvent;
    }
    return events | EVENT_HIT | rageEvent;
  }

  /** Start a strike: a special needs a half-full meter, which it spends;
   *  every strike lunges the fighter forward a step. */
  function startAttack(fighter, key) {
    const move = moveFor(fighter.def, key);
    if (move.projectile && fighter.meter < METER_SPECIAL_COST) return false;
    if (move.projectile) addMeter(fighter, move.meter);
    fighter.attack = { key, move, t: 0, hitDone: false, spawned: false };
    fighter.state = 'attack';
    fighter.stateT = 0;
    fighter.vx = fighter.facing * move.lunge;
    return true;
  }

  /** One fighter for one fixed step: stuns and attacks run their timers,
   *  a free fighter reads the intent (walk, jump, crouch, dash, strike),
   *  then gravity and the walls apply. */
  function updateFighter(fighter, foe, intent, dt) {
    fighter.stateT += dt;
    if (fighter.comboT > 0) {
      fighter.comboT -= dt;
      if (fighter.comboT <= 0) fighter.combo = 0;
    }
    if (fighter.state === 'ko' || fighter.state === 'win') {
      // Down or celebrating: just slide to a stop.
      fighter.vx *= Math.max(0, 1 - dt * 3);
    } else if (fighter.hitStun > 0) {
      fighter.hitStun -= dt;
      fighter.vx *= Math.max(0, 1 - dt * 4);
    } else if (fighter.blockStun > 0) {
      fighter.blockStun -= dt;
      fighter.vx *= Math.max(0, 1 - dt * 5);
    } else if (fighter.attack) {
      const atk = fighter.attack;
      atk.t += dt;
      // The active window opens: flag it so the hit check below resolves it.
      if (atk.t >= atk.move.startup && atk.t < atk.move.startup + atk.move.active && !atk.hitDone) {
        atk.hitDone = true;
      }
      // A projectile leaves the hands once the startup is done.
      if (atk.move.projectile && atk.t >= atk.move.startup && !atk.spawned) {
        atk.spawned = true;
        world.projectiles.push({
          x: fighter.x + fighter.facing * 60,
          y: fighter.y - fighter.def.height * 0.62,
          vx: fighter.facing * fighter.def.projectile.speed,
          owner: fighter,
          def: fighter.def.projectile,
          damage: Math.round(fighter.def.projectile.damage * fighter.def.power),
          life: 1.6,
        });
      }
      if (atk.t >= atk.move.duration) {
        fighter.attack = null;
        fighter.state = 'idle';
        fighter.stateT = 0;
      }
      fighter.vx *= Math.max(0, 1 - dt * 6);
    } else {
      // Free: face the foe, then walk, jump, crouch, block, dash, or strike.
      fighter.facing = foe.x >= fighter.x ? 1 : -1;
      fighter.crouching = intent.crouch && !fighter.airborne;
      fighter.blocking = intent.crouch && !fighter.airborne;
      fighter.state = fighter.crouching ? 'block' : 'idle';
      if (intent.dash && fighter.dashT <= 0 && !fighter.airborne) {
        fighter.dashT = DASH_TIME;
        fighter.dashDir = intent.left ? -1 : intent.right ? 1 : fighter.facing;
        fighter.state = 'dash';
      }
      if (fighter.dashT > 0) {
        fighter.dashT -= dt;
        fighter.vx = fighter.dashDir * DASH_SPEED;
        fighter.state = 'dash';
      } else if (intent.jump && !fighter.airborne) {
        fighter.vy = -fighter.def.jumpV;
        fighter.airborne = true;
        fighter.state = 'jump';
        fighter.stateT = 0;
      } else if (intent.left || intent.right) {
        const dir = (intent.right ? 1 : 0) - (intent.left ? 1 : 0);
        fighter.vx = dir * fighter.def.speed * (fighter.crouching ? 0 : 1);
        if (!fighter.crouching && !fighter.airborne) fighter.state = 'walk';
      } else {
        fighter.vx = 0;
      }
      const attackKey = intentAttack(intent);
      if (attackKey && !fighter.airborne) {
        startAttack(fighter, attackKey);
      }
    }

    // Gravity pulls jumpers down; the floor catches them.
    if (fighter.airborne || fighter.vy !== 0) {
      fighter.vy += GRAVITY * dt;
      fighter.y += fighter.vy * dt;
      if (fighter.y >= FIELD.groundY) {
        fighter.y = FIELD.groundY;
        fighter.vy = 0;
        fighter.airborne = false;
        if (fighter.state === 'jump') {
          fighter.state = 'idle';
          fighter.stateT = 0;
        }
      }
    }
    fighter.x += fighter.vx * dt;
    if (fighter.x < WALL_LEFT) fighter.x = WALL_LEFT;
    if (fighter.x > WALL_RIGHT) fighter.x = WALL_RIGHT;
  }

  /** Resolve one melee strike whose active window is open and unspent.
   *  `hitDone` is the flag updateFighter raises on entering the window and
   *  this clears on resolving, so a strike lands at most once. */
  function checkAttackHit(attacker, defender) {
    if (!attacker.attack) return 0;
    const atk = attacker.attack;
    if (!atk.hitDone || atk.move.projectile) return 0;
    if (atk.t < atk.move.startup || atk.t >= atk.move.startup + atk.move.active) return 0;
    if (defender.state === 'ko') return 0;
    atk.hitDone = false;
    return resolveHit(attacker, defender, atk.move, 0);
  }

  /** Fly every bolt, trail embers behind it, cancel opposing bolts where
   *  they meet, and settle each bolt that reaches the other fighter. */
  function updateProjectiles(dt) {
    let events = 0;
    for (const p of world.projectiles) {
      p.x += p.vx * dt;
      p.life -= dt;
      if (rng.next() < 0.5) {
        world.particles.push({
          x: p.x - Math.sign(p.vx) * 14, y: p.y + rng.range(-8, 8),
          vx: -p.vx * 0.1, vy: rng.range(-40, 40),
          life: 0.25, maxLife: 0.25, size: 3, color: p.def.color, grav: 0,
        });
      }
    }
    // Opposing bolts cancel each other out in a flash.
    for (let i = 0; i < world.projectiles.length; i += 1) {
      for (let j = i + 1; j < world.projectiles.length; j += 1) {
        const a = world.projectiles[i];
        const b = world.projectiles[j];
        if (a.owner !== b.owner && Math.abs(a.x - b.x) < 26 && Math.abs(a.y - b.y) < 40) {
          burst((a.x + b.x) / 2, (a.y + b.y) / 2, '#ffffff', 12, 380, 0.4, 4, 600);
          a.life = 0;
          b.life = 0;
        }
      }
    }
    for (const p of world.projectiles) {
      if (p.life <= 0) continue;
      const foe = world.fighters.find((f) => f !== p.owner);
      const touches = foe && foe.state !== 'ko'
        && Math.abs(p.x - foe.x) < foe.def.width / 2 + 12
        && p.y > foe.y - foe.def.height && p.y < foe.y + 6;
      if (!touches) continue;
      if (foe.state === 'block') {
        let chip = Math.max(1, Math.round(p.damage * CHIP_SHARE));
        if (foe.raging) chip = Math.round(chip * RAGE_CHIP);
        foe.hp = Math.max(1, foe.hp - chip);
        foe.blockStun = BLOCK_STUN;
        foe.vx = Math.sign(p.vx) * 140;
        burst(p.x, p.y, '#7ec8ff', 8, 260, 0.3, 4, 300);
        events |= EVENT_BLOCK | maybeRage(foe);
      } else {
        // A bolt that catches the foe mid-swing is a counter hit too.
        const counter = isCounter(foe);
        let damage = p.damage;
        if (p.owner.raging) damage = Math.round(damage * RAGE_DAMAGE);
        if (counter) damage = Math.round(damage * COUNTER_DAMAGE);
        foe.hp -= damage;
        foe.hitStun = HIT_STUN_BASE + 0.1;
        foe.state = 'hit';
        foe.stateT = 0;
        foe.attack = null;
        foe.vx = Math.sign(p.vx) * 260;
        p.owner.combo += 1;
        p.owner.comboT = 1.5;
        foe.combo = 0;
        foe.comboT = 0;
        addMeter(p.owner, 8);
        addMeter(foe, 5);
        world.hitStop = counter ? 0.11 : HIT_STOP;
        world.shake = 8;
        burst(p.x, p.y, p.def.color, 14, 420, 0.45, 5, 900);
        floatText(p.x, p.y - 30, `-${damage}`, '#ffd34d');
        if (counter) {
          floatText(p.x, p.y - 62, 'COUNTER!', '#ff4d5e');
        }
        if (!world.firstHitDone) {
          world.firstHitDone = true;
          floatText(p.x, p.y - 92, 'FIRST ATTACK', '#ffffff');
        }
        events |= EVENT_HIT | maybeRage(foe);
        if (foe.hp <= 0) {
          foe.hp = 0;
          foe.state = 'ko';
          foe.vy = -260;
          foe.airborne = true;
          world.slowmo = KO_SLOWMO;
          events |= EVENT_KO;
        }
      }
      p.life = 0;
    }
    world.projectiles = world.projectiles.filter((p) => p.life > 0 && p.x > -40 && p.x < FIELD.width + 40);
    return events;
  }

  /** Sparks fall and bounce off the floor, damage numbers float up, and the
   *  screen shake decays back to still. */
  function updateParticles(dt) {
    for (const p of world.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.grav * dt;
      if (p.y > FIELD.groundY - 2) {
        p.y = FIELD.groundY - 2;
        p.vy *= -0.3;
        p.vx *= 0.7;
      }
    }
    world.particles = world.particles.filter((p) => p.life > 0);
    for (const f of world.floats) {
      f.life -= dt;
      f.y -= 46 * dt;
    }
    world.floats = world.floats.filter((f) => f.life > 0);
    if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 30);
  }

  /** Keep the fighters from standing inside each other. */
  function separateFighters() {
    const [a, b] = world.fighters;
    const overlap = BODY_PUSH - Math.abs(a.x - b.x);
    if (overlap > 0 && Math.abs(a.y - b.y) < 100) {
      const push = overlap / 2;
      const dir = a.x <= b.x ? -1 : 1;
      a.x = Math.max(WALL_LEFT, a.x + dir * push);
      b.x = Math.min(WALL_RIGHT, b.x - dir * push);
    }
  }

  /** The CPU brain: rethinks its plan a few times a second, then acts on it.
   *  After every attack it rests for a beat (coolUntil), so a round is a
   *  fight with space to breathe, not a damage race: a real fighting game
   *  paces in footsies, blocks and whiffs, and a round should last 30-60 s. */
  function cpuInput(fighter, foe, dt) {
    const ai = fighter.ai;
    const intent = { left: false, right: false, jump: false, crouch: false, punch: false, kick: false, special: false, dash: false };
    ai.nextThink -= dt;
    const dist = Math.abs(foe.x - fighter.x);
    const toward = foe.x > fighter.x ? 'right' : 'left';
    const aggression = [0.35, 0.55, 0.75][world.difficulty] ?? 0.55;
    const reaction = [0.5, 0.7, 0.9][world.difficulty] ?? 0.7;
    // Cooling down after an attack: no new strike until the beat passes.
    const cooling = world.time < ai.coolUntil;
    if (ai.nextThink <= 0) {
      ai.nextThink = rng.range(0.18, 0.34);
      const roll = rng.next();
      if (cooling) {
        ai.plan = roll < 0.45 ? 'wait' : roll < 0.75 ? 'approach' : 'retreat';
      } else if (foe.attack && dist < 170 && rng.next() < reaction * 0.55) ai.plan = 'block';
      else if (fighter.meter >= METER_SPECIAL_COST && dist > 300 && rng.next() < 0.5) ai.plan = 'special';
      else if (dist > 240) ai.plan = roll < 0.55 ? 'approach' : roll < 0.8 ? 'wait' : 'fireball-approach';
      else if (dist > 130) ai.plan = roll < aggression * 0.6 ? 'approach' : roll < 0.75 ? 'poke' : 'wait';
      else ai.plan = roll < aggression ? 'attack' : roll < 0.8 ? 'retreat' : 'wait';
      ai.planT = rng.range(0.25, 0.6);
    }
    ai.planT -= dt;
    if (ai.plan === 'wait') {
      // Stand and watch — sometimes with guard up.
      if (rng.next() < 0.3) intent.crouch = true;
    } else if (ai.plan === 'block') {
      intent.crouch = true;
    } else if (ai.plan === 'special' && fighter.meter >= METER_SPECIAL_COST) {
      intent.special = true;
    } else if (ai.plan === 'fireball-approach') {
      intent[toward] = true;
      if (fighter.meter >= METER_SPECIAL_COST && rng.next() < 0.2) intent.special = true;
    } else if (ai.plan === 'approach') {
      intent[toward] = true;
      if (rng.next() < 0.06) intent.dash = true;
      if (rng.next() < 0.05) intent.jump = true;
    } else if (ai.plan === 'poke') {
      intent[toward] = true;
      if (dist < 150) intent.punch = rng.next() < 0.6;
      if (dist < 120) intent.kick = rng.next() < 0.4;
    } else if (ai.plan === 'attack') {
      const pick = rng.next();
      if (dist < 120) {
        if (pick < 0.3) intent.punch = true;
        else if (pick < 0.55) intent.kick = true;
        else if (pick < 0.7) intent.crouch = true, intent.punch = true;
        else if (pick < 0.85) intent.crouch = true, intent.kick = true;
        else intent.special = fighter.meter >= METER_SPECIAL_COST;
      } else {
        intent[toward] = true;
      }
    } else if (ai.plan === 'retreat') {
      intent[toward === 'right' ? 'left' : 'right'] = true;
      if (rng.next() < 0.1) intent.jump = true;
    }
    // Any strike just thrown starts the rest beat.
    if (intent.punch || intent.kick || intent.special) {
      ai.coolUntil = world.time + rng.range(0.55, 1.0);
    }
    return intent;
  }

  /** One step of a live round: the clock ticks, both fighters move and
   *  strike, bolts fly, and the round ends on a knockout or on time. */
  function stepFight(in1, in2, dt) {
    let events = 0;
    world.timer -= dt;
    const [f1, f2] = world.fighters;
    // Versus CPU: player one is the human, player two is the machine.
    // In two-player mode both intents come from the keyboard.
    const i1 = in1;
    const i2 = world.mode === 'cpu' ? cpuInput(f2, f1, dt) : in2;
    updateFighter(f1, f2, i1, dt);
    updateFighter(f2, f1, i2, dt);
    separateFighters();
    events |= checkAttackHit(f1, f2);
    events |= checkAttackHit(f2, f1);
    events |= updateProjectiles(dt);
    updateParticles(dt);
    if (world.banner.t > 0) world.banner.t -= dt;
    // A knockout ends the round at once.
    const loser = world.fighters.find((f) => f.hp <= 0);
    if (loser) {
      const winnerIdx = world.fighters.indexOf(loser) === 0 ? 1 : 0;
      events |= endRound(winnerIdx);
      events |= EVENT_KO;
      return events;
    }
    // Or the clock runs out: the healthier fighter takes the round, and a
    // dead-even clock means the round is replayed with no winner.
    if (world.timer <= 0) {
      world.timer = 0;
      const [a, b] = world.fighters;
      const winnerIdx = a.hp === b.hp ? null : a.hp > b.hp ? 0 : 1;
      if (winnerIdx !== null) {
        const winner = world.fighters[winnerIdx];
        winner.state = 'win';
        winner.roundsWon += 1;
        if (winner.roundsWon >= ROUNDS_TO_WIN) world.matchWinner = winnerIdx;
      }
      world.banner = { text: 'TIME UP', sub: winnerIdx === null ? 'Dead even — round again' : `${world.fighters[winnerIdx].def.name} leads on health`, t: ROUND_END_SECONDS };
      world.phase = 'roundEnd';
      world.phaseT = 0;
      world.roundWinner = winnerIdx;
      events |= EVENT_ROUND;
    }
    return events;
  }

  /** One fixed step of the whole match: hit-stop freezes everything, a
   *  knockout slows time, and each phase (intro, fight, round end, match
   *  end) advances on its own clock. */
  function step(dt, in1, in2) {
    let events = 0;
    if (world.hitStop > 0) {
      world.hitStop -= dt;
      return 0;
    }
    let scaled = dt;
    if (world.slowmo > 0) {
      world.slowmo -= dt;
      scaled = dt * 0.35;
    }
    world.time += scaled;
    if (world.phase === 'intro') {
      world.phaseT += scaled;
      if (world.banner.t > 0) world.banner.t -= scaled;
      if (world.phaseT >= INTRO_SECONDS) {
        world.phase = 'fight';
        world.phaseT = 0;
        world.banner = { text: 'FIGHT!', sub: '', t: 0.7 };
        events |= EVENT_ROUND;
      }
      updateParticles(scaled);
      return events;
    }
    if (world.phase === 'fight') {
      return stepFight(in1, in2, scaled);
    }
    if (world.phase === 'roundEnd') {
      world.phaseT += scaled;
      if (world.banner.t > 0) world.banner.t -= scaled;
      updateParticles(scaled);
      // The loser keeps sliding to a stop; the winner holds the pose.
      for (const f of world.fighters) {
        f.x += f.vx * scaled;
        f.vx *= Math.max(0, 1 - scaled * 3);
        if (f.airborne || f.vy !== 0) {
          f.vy += GRAVITY * scaled;
          f.y += f.vy * scaled;
          if (f.y >= FIELD.groundY) {
            f.y = FIELD.groundY;
            f.vy = 0;
            f.airborne = false;
          }
        }
      }
      if (world.phaseT >= ROUND_END_SECONDS) {
        if (world.matchWinner !== null) {
          world.phase = 'matchEnd';
          world.phaseT = 0;
          events |= EVENT_MATCH;
        } else {
          world.round += 1;
          startRound();
        }
      }
      return events;
    }
    if (world.phase === 'matchEnd') {
      world.phaseT += scaled;
      updateParticles(scaled);
      return events;
    }
    return events;
  }

  placeFighters();
  startRound();

  return {
    state: world,
    step,
    cpuInput,
    /** Fresh match with new picks (keeps the same stage unless told otherwise). */
    reset(newOpts = {}) {
      Object.assign(opts, newOpts);
      world.round = 1;
      world.matchWinner = null;
      world.fighters.forEach((f) => { f.roundsWon = 0; });
      startRound();
    },
    /** Re-pick fighters/stage/mode and restart from round 1. */
    configure(newOpts = {}) {
      Object.assign(opts, newOpts);
      world.stage = STAGES[opts.stage ?? 0] ?? STAGES[0];
      world.mode = opts.mode ?? 'cpu';
      world.difficulty = opts.difficulty ?? 1;
      world.round = 1;
      world.matchWinner = null;
      world.projectiles = [];
      world.particles = [];
      world.floats = [];
      // A new match starts 0–0: fresh wins, not the last match's.
      startRound(false);
    },
  };
}
