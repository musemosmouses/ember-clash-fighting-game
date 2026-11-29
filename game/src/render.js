// Everything the eye sees: the three stages, the two procedural fighters,
// the HUD (health, timer, rounds, meter), the banners, and the menu screens.
// The canvas is a fixed 1280x720 logical field scaled to fit the window, so
// a screenshot at 1280x720 is exactly what a player sees. Drawing is pure:
// the same world state always paints the same frame.
import { FIELD, STAGES } from './config.js';
import { FIGHTERS } from './fighters.js';
import { PALETTE, FONT, FONT_DISPLAY } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_SELECT = 'select';
export const SCREEN_FIGHT = 'fight';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const W = FIELD.width;
const H = FIELD.height;

/** A deterministic 0..1 hash from two integers (skyline buildings): the
 *  same stage always grows the same city. */
function hash01(seed, index) {
  let h = seed * 374761393 + index * 668265263;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** A rounded-rectangle path, ready to fill or stroke. */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** One line of text, centred by default, middle-aligned vertically. */
function text(ctx, str, x, y, size, color, align = 'center', font = FONT, weight = 'bold') {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

/** One row of a skyline: flat rooftops with the odd blinking aerial, drawn
 *  from a hash of the stage id so the same stage always has the same city. */
function skyline(ctx, stage, seed, baseY, height, color, t) {
  ctx.fillStyle = color;
  let x = -20;
  let i = 0;
  while (x < W + 40) {
    const bw = 46 + hash01(seed, i) * 90;
    const bh = height * (0.35 + hash01(seed, i + 100) * 0.65);
    ctx.fillRect(x, baseY - bh, bw, bh);
    if (hash01(seed, i + 200) > 0.6) {
      ctx.fillStyle = stage.accent;
      ctx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 2 + i);
      ctx.fillRect(x + bw * 0.3, baseY - bh - 14, 6, 14);
      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
    }
    x += bw + 8;
    i += 1;
  }
}

/** Paint the whole backdrop for a stage: gradient sky, low sun, two
 *  parallax skylines, the ground slab, and the stage's own prop — torches
 *  that flicker, rain that falls, or neon that hums. */
function drawStage(ctx, stage, t) {
  const sky = ctx.createLinearGradient(0, 0, 0, FIELD.groundY);
  sky.addColorStop(0, stage.skyTop);
  sky.addColorStop(0.55, stage.skyMid);
  sky.addColorStop(1, stage.skyLow);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, FIELD.groundY);
  // The low sun (or moon) with a soft halo around it.
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = stage.sun;
  ctx.beginPath();
  ctx.arc(1060, 130, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.18;
  ctx.beginPath();
  ctx.arc(1060, 130, 92, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  skyline(ctx, stage, 7, FIELD.groundY, 300, stage.far, t);
  skyline(ctx, stage, 21, FIELD.groundY, 190, stage.near, t);
  // The ground slab and its glowing edge.
  ctx.fillStyle = stage.ground;
  ctx.fillRect(0, FIELD.groundY, W, H - FIELD.groundY);
  ctx.fillStyle = stage.groundLine;
  ctx.fillRect(0, FIELD.groundY, W, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let i = 0; i < 9; i += 1) {
    ctx.fillRect(40 + i * 140, FIELD.groundY + 22 + (i % 3) * 14, 70, 3);
  }
  if (stage.prop === 'torches') {
    for (const tx of [120, 1160]) {
      const flick = Math.sin(t * 9 + tx) * 3 + Math.sin(t * 17) * 2;
      ctx.fillStyle = '#4a2c14';
      ctx.fillRect(tx - 4, FIELD.groundY - 120, 8, 120);
      ctx.fillStyle = stage.accent;
      ctx.beginPath();
      ctx.moveTo(tx, FIELD.groundY - 158 + flick);
      ctx.quadraticCurveTo(tx + 16, FIELD.groundY - 132, tx, FIELD.groundY - 116);
      ctx.quadraticCurveTo(tx - 16, FIELD.groundY - 132, tx, FIELD.groundY - 158 + flick);
      ctx.fill();
      ctx.globalAlpha = 0.16;
      ctx.beginPath();
      ctx.arc(tx, FIELD.groundY - 136, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  if (stage.prop === 'rain') {
    ctx.strokeStyle = 'rgba(180,210,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 70; i += 1) {
      const rx = ((i * 173 + t * 420) % (W + 60)) - 30;
      const ry = ((i * 97 + t * 900) % 700);
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 8, ry + 22);
    }
    ctx.stroke();
  }
  if (stage.prop === 'neon') {
    const signs = [
      { x: 90, y: 210, w: 150, h: 54, label: 'RAMEN', color: '#ff5ce1' },
      { x: 1040, y: 180, w: 150, h: 54, label: 'ARCADE', color: '#39ffdc' },
    ];
    for (const s of signs) {
      ctx.save();
      ctx.globalAlpha = 0.85 + 0.15 * Math.sin(t * 3 + s.x);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 3;
      roundRect(ctx, s.x, s.y, s.w, s.h, 8);
      ctx.stroke();
      text(ctx, s.label, s.x + s.w / 2, s.y + s.h / 2 + 1, 24, s.color, 'center', FONT_DISPLAY);
      ctx.restore();
    }
  }
}

/** One fighter, drawn procedurally from its colours and current state.
 *  `scale` grows the figure (title ghosts and portraits) without changing
 *  the hitbox the world simulates. */
function drawFighter(ctx, f, t, scale = 1) {
  const c = f.def.colors;
  const h = f.def.height;
  const w = f.def.width;
  ctx.save();
  ctx.translate(f.x, f.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(0, 4, w * 0.75 * scale, 9 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  // Ember Rage: a pulsing red-orange aura around a fighter under a quarter
  // of max health, so the comeback state reads at a glance.
  if (f.raging && f.state !== 'ko') {
    const pulse = 0.45 + 0.25 * Math.sin(t * 6);
    const glow = ctx.createRadialGradient(0, -h * 0.5, 10, 0, -h * 0.5, h * 0.9);
    glow.addColorStop(0, `rgba(255,77,94,${pulse})`);
    glow.addColorStop(1, 'rgba(255,77,94,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -h * 0.5, h * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
  if (f.state === 'ko') {
    // Flat on the canvas: rotate about the feet so the head lands on the
    // ground in front of the body, the classic knockout sprawl.
    ctx.rotate(f.facing * 1.45);
    ctx.translate(0, -h * 0.06);
    ctx.scale(f.facing * scale, scale);
    drawBody(ctx, c, h, w, 'ko', 0, t);
    ctx.restore();
    return;
  }
  ctx.scale(f.facing * scale, scale);
  const bob = f.state === 'idle' ? Math.sin(t * 3 + f.x) * 2 : 0;
  ctx.translate(0, bob);
  drawBody(ctx, c, h, w, attackPose(f), f.stateT, t);
  ctx.restore();
}

function attackPose(f) {
  if (f.state !== 'attack' || !f.attack) return f.state;
  return `attack-${f.attack.key}`;
}

function limb(ctx, x1, y1, x2, y2, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

/** The fighter's body in local space, facing right: legs, gi torso with a
 *  trim belt, arms posed for the current move, and the head with hair,
 *  headband and a glare toward the foe. `pose` is the fighter's state, or
 *  `attack-<move>` while a strike is out. */
function drawBody(ctx, c, h, w, pose, stateT, t) {
  const hip = -h * 0.48;
  const shoulder = -h * 0.82;
  const head = -h * 0.94;
  // A blocking fighter sinks a little into the guard.
  const sink = pose === 'block' || pose === 'crouch' ? 14 : 0;
  const armY = shoulder + 8 + sink;
  // Legs: a wide stance by default, posed for kicks, jumps and walks.
  if (pose === 'attack-roundhouse') {
    limb(ctx, 0, hip + sink, -14, 0, c.pants, 11);
    limb(ctx, 0, hip + sink, 62, -h * 0.62, c.pants, 11);
    ctx.fillStyle = c.boot;
    ctx.beginPath();
    ctx.arc(66, -h * 0.62, 9, 0, Math.PI * 2);
    ctx.fill();
  } else if (pose === 'attack-sweep') {
    limb(ctx, 0, hip + sink, -18, 0, c.pants, 11);
    limb(ctx, 0, hip + sink, 58, -8, c.pants, 11);
    ctx.fillStyle = c.boot;
    ctx.beginPath();
    ctx.arc(62, -8, 9, 0, Math.PI * 2);
    ctx.fill();
  } else if (pose === 'jump') {
    limb(ctx, 0, hip + sink, -16, -18, c.pants, 11);
    limb(ctx, 0, hip + sink, 16, -26, c.pants, 11);
  } else if (pose === 'walk') {
    const swing = Math.sin(t * 10) * 14;
    limb(ctx, 0, hip + sink, -12 + swing, 0, c.pants, 11);
    limb(ctx, 0, hip + sink, 12 - swing, 0, c.pants, 11);
  } else {
    limb(ctx, 0, hip + sink, -14, 0, c.pants, 11);
    limb(ctx, 0, hip + sink, 14, 0, c.pants, 11);
  }
  // The gi top: a tapered torso with a trim belt at the waist.
  ctx.fillStyle = c.gi;
  ctx.beginPath();
  ctx.moveTo(-w * 0.42, shoulder + sink);
  ctx.lineTo(w * 0.42, shoulder + sink);
  ctx.lineTo(w * 0.34, hip + sink);
  ctx.lineTo(-w * 0.34, hip + sink);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = c.trim;
  ctx.fillRect(-w * 0.36, hip + sink - 5, w * 0.72, 6);
  // Arms: each pose throws a different limb — a jab snaps the lead arm
  // straight out, an uppercut drives it up, a fireball puts both hands
  // forward around the bolt, a block crosses them in front.
  if (pose === 'attack-jab') {
    limb(ctx, 0, armY, 46, armY - 4, c.skin, 10);
    limb(ctx, 0, armY, -8, armY + 16, c.skin, 10);
    glove(ctx, 50, armY - 4, c);
  } else if (pose === 'attack-cross') {
    limb(ctx, 0, armY, 54, armY - 2, c.skin, 10);
    limb(ctx, 0, armY, -10, armY + 14, c.skin, 10);
    glove(ctx, 58, armY - 2, c);
  } else if (pose === 'attack-uppercut') {
    limb(ctx, 0, armY, 26, armY - 44, c.skin, 10);
    limb(ctx, 0, armY, -12, armY + 12, c.skin, 10);
    glove(ctx, 28, armY - 48, c);
  } else if (pose === 'attack-fireball') {
    limb(ctx, 0, armY, 34, armY - 6, c.skin, 10);
    limb(ctx, 0, armY, 30, armY + 14, c.skin, 10);
    glove(ctx, 38, armY - 6, c);
    glove(ctx, 34, armY + 14, c);
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = c.glow;
    ctx.beginPath();
    ctx.arc(58, armY + 4, 12 + Math.sin(t * 20) * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (pose === 'block') {
    limb(ctx, 0, armY, 20, armY - 14, c.skin, 10);
    limb(ctx, 0, armY, 18, armY + 12, c.skin, 10);
    glove(ctx, 24, armY - 16, c);
    glove(ctx, 22, armY + 14, c);
  } else if (pose === 'hit') {
    limb(ctx, 0, armY, -22, armY - 22, c.skin, 10);
    limb(ctx, 0, armY, -16, armY + 18, c.skin, 10);
  } else if (pose === 'win') {
    limb(ctx, 0, armY, 10, armY - 46, c.skin, 10);
    limb(ctx, 0, armY, 22, armY + 8, c.skin, 10);
    glove(ctx, 10, armY - 50, c);
  } else if (pose === 'ko') {
    limb(ctx, -w * 0.3, hip, -w * 0.6, -4, c.skin, 9);
    limb(ctx, w * 0.2, hip, w * 0.55, -6, c.skin, 9);
  } else {
    // Idle and walking: a guard, one glove high, one low.
    limb(ctx, 0, armY, 20, armY + 2, c.skin, 10);
    limb(ctx, 0, armY, 14, armY + 18, c.skin, 10);
    glove(ctx, 24, armY + 2, c);
    glove(ctx, 18, armY + 20, c);
  }
  // Head: skin, a sweep of hair, the headband, and a tail that flutters.
  ctx.fillStyle = c.skin;
  ctx.beginPath();
  ctx.arc(4, head + sink, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = c.hair;
  ctx.beginPath();
  ctx.arc(0, head - 6 + sink, 15, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-11, head - 12 + sink, 22, 6);
  ctx.fillStyle = c.headband;
  ctx.fillRect(-12, head - 9 + sink, 26, 5);
  ctx.fillStyle = c.headband;
  ctx.beginPath();
  ctx.moveTo(-12, head - 7 + sink);
  ctx.lineTo(-26, head + 2 + sink + Math.sin(t * 4) * 2);
  ctx.lineTo(-20, head - 2 + sink);
  ctx.closePath();
  ctx.fill();
  // Eyes: a determined glare toward the foe.
  ctx.fillStyle = '#14100c';
  ctx.fillRect(10, head - 2 + sink, 4, 3);
}

/** A glove: a dark fist with a trim-coloured knuckle dot. */
function glove(ctx, x, y, c) {
  ctx.fillStyle = c.glove;
  ctx.beginPath();
  ctx.arc(x, y, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = c.trim;
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fill();
}

/** A flying bolt: a coloured ellipse with a bright core. */
function drawProjectile(ctx, p) {
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = p.def.color;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, 26, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.def.core;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, 14, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Hit sparks and embers, fading as their life runs out. */
function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** Floating damage numbers, rising and fading. */
function drawFloats(ctx, floats) {
  for (const f of floats) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
    text(ctx, f.text, f.x, f.y, 26, f.color, 'center', FONT_DISPLAY);
    ctx.restore();
  }
}

/** A health bar: a dark trough, a red lag that trails damage, the live
 *  health on top of it, and a pale frame. `flip` drains it from the right
 *  for the second fighter. */
function healthBar(ctx, x, y, w, h, frac, lagFrac, flip, color) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  const lagW = w * Math.max(0, Math.min(1, lagFrac));
  const hpW = w * Math.max(0, Math.min(1, frac));
  const startX = (width) => (flip ? x + w - width : x);
  ctx.fillStyle = '#ff4d5e';
  roundRect(ctx, startX(lagW), y + 2, lagW, h - 4, 4);
  ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, startX(hpW), y + 2, hpW, h - 4, 4);
  ctx.fill();
  ctx.strokeStyle = '#e8e2f2';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 6);
  ctx.stroke();
}

/** A super-meter bar: gold while it builds, the fighter's colour at full,
 *  with its label centred on it. */
function meterBar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x, y, w, h, 5);
  ctx.fill();
  if (frac > 0) {
    ctx.fillStyle = frac >= 1 ? color : '#c9a227';
    roundRect(ctx, x, y + 1, w * Math.min(1, frac), h - 2, 4);
    ctx.fill();
  }
  ctx.strokeStyle = '#e8e2f2';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 5);
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2, 12, '#ffffff', 'center', FONT);
}

/** The fight HUD: names and epithets, health bars with a red lag that trails
 *  damage, round pips, the clock in the middle, super meters at the bottom,
 *  combo callouts, and the stage/mode line. */
function drawHud(ctx, s, lag) {
  const [left, right] = s.fighters;
  text(ctx, left.def.name, 44, 34, 24, '#ffffff', 'left', FONT_DISPLAY);
  text(ctx, right.def.name, W - 44, 34, 24, '#ffffff', 'right', FONT_DISPLAY);
  text(ctx, left.def.epithet, 44, 58, 13, PALETTE.muted, 'left', FONT);
  text(ctx, right.def.epithet, W - 44, 58, 13, PALETTE.muted, 'right', FONT);
  healthBar(ctx, 40, 66, 500, 24, left.hp / left.maxHp, lag[0], false, '#ffb347');
  healthBar(ctx, W - 540, 66, 500, 24, right.hp / right.maxHp, lag[1], true, '#4db8ff');
  // A raging fighter's name burns red with a RAGE tag: the comeback state
  // must read in the HUD as well as on the fighter.
  for (const [i, f] of s.fighters.entries()) {
    if (f.raging) {
      const x = i === 0 ? 44 : W - 44;
      const align = i === 0 ? 'left' : 'right';
      text(ctx, 'RAGE', x, 122, 16, '#ff4d5e', align, FONT_DISPLAY);
    }
  }
  // Round pips: a filled dot for every round taken.
  for (let i = 0; i < 2; i += 1) {
    ctx.fillStyle = i < left.roundsWon ? '#ffb347' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(56 + i * 24, 104, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = i < right.roundsWon ? '#4db8ff' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(W - 56 - i * 24, 104, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  // The round clock, circled in the middle.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.arc(W / 2, 62, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e8e2f2';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(W / 2, 62, 34, 0, Math.PI * 2);
  ctx.stroke();
  text(ctx, String(Math.max(0, Math.ceil(s.timer))), W / 2, 63, 30, '#ffffff', 'center', FONT_DISPLAY);
  // Super meters, bottom corners; they shout when a special is affordable.
  meterBar(ctx, 40, H - 44, 260, 18, left.meter / 100, '#ff7a2f', left.meter >= 50 ? 'SUPER READY — H' : 'SUPER');
  meterBar(ctx, W - 300, H - 44, 260, 18, right.meter / 100, '#7ec8ff', right.meter >= 50 ? 'SUPER READY — /' : 'SUPER');
  // Combo callouts over the fighter who is landing them.
  for (const [i, f] of s.fighters.entries()) {
    if (f.combo >= 2) {
      const x = i === 0 ? 120 : W - 120;
      text(ctx, `${f.combo} HITS!`, x, 150, 30, '#ffd34d', i === 0 ? 'left' : 'right', FONT_DISPLAY);
    }
  }
  text(ctx, `${s.stage.name}  ·  ${s.mode === 'cpu' ? 'VS CPU' : '2 PLAYERS'}`, W / 2, H - 36, 14, PALETTE.muted, 'center', FONT);
}

/** The centre banner (ROUND 1, FIGHT!, K.O.!, TIME UP): big, with a shadow,
 *  fading as its time runs out. FIGHT! pops in slightly larger. */
function drawBanner(ctx, s) {
  const b = s.banner;
  if (!b || b.t <= 0 || !b.text) return;
  const pop = b.text === 'FIGHT!' ? 1 + Math.max(0, b.t) * 0.25 : 1;
  ctx.save();
  ctx.translate(W / 2, 300);
  ctx.scale(pop, pop);
  ctx.globalAlpha = Math.min(1, b.t * 3);
  ctx.shadowColor = '#000000';
  ctx.shadowBlur = 18;
  text(ctx, b.text, 0, 0, b.text.length <= 6 ? 92 : 64, '#ffffff', 'center', FONT_DISPLAY);
  ctx.restore();
  if (b.sub) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, b.t * 3);
    text(ctx, b.sub, W / 2, 360, 22, '#ffd34d', 'center', FONT);
    ctx.restore();
  }
}

/** The title screen: a demo bout behind a dim veil, the big two-line logo,
 *  the feature line, and the controls. The start prompt pulses. */
function drawTitle(ctx, s, t) {
  drawStage(ctx, s.stage, t);
  // Two idle fighters squaring off behind the logo, clear of the text.
  const ghost = (x, facing, def) => ({
    x, y: FIELD.groundY, facing, def, state: 'idle', stateT: 0, attack: null, def2: null,
  });
  drawFighter(ctx, ghost(300, 1, FIGHTERS[0]), t, 1.3);
  drawFighter(ctx, ghost(980, -1, FIGHTERS[1]), t, 1.3);
  ctx.fillStyle = 'rgba(8,6,14,0.45)';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.shadowColor = '#ff7a2f';
  ctx.shadowBlur = 34;
  text(ctx, 'EMBER', W / 2, 218, 110, '#ff9a3d', 'center', FONT_DISPLAY);
  ctx.shadowColor = '#7ec8ff';
  text(ctx, 'CLASH', W / 2, 322, 110, '#8fd4ff', 'center', FONT_DISPLAY);
  ctx.restore();
  text(ctx, 'A TWO-PLAYER FIGHTING GAME', W / 2, 402, 24, '#f4eefc', 'center', FONT);
  text(ctx, '2 fighters  ·  6 attacks each  ·  3 stages  ·  best of 3 rounds  ·  super meter', W / 2, 438, 18, PALETTE.muted, 'center', FONT);
  const pulse = 0.6 + 0.4 * Math.sin(t * 4);
  ctx.save();
  ctx.globalAlpha = pulse;
  text(ctx, 'PRESS ENTER OR CLICK TO START', W / 2, 520, 26, '#ffffff', 'center', FONT);
  ctx.restore();
  text(ctx, 'P1: A/D move · W jump · S block · F punch · G kick · H special · Q dash', W / 2, 600, 16, PALETTE.muted, 'center', FONT);
  text(ctx, 'P2: Arrows move · , punch · . kick · / special · Right Shift dash      P pause · M mute', W / 2, 626, 16, PALETTE.muted, 'center', FONT);
  text(ctx, 'Best of 3 rounds · 60 second clock · first to 2 rounds takes the match', W / 2, 664, 15, '#8b93a3', 'center', FONT);
}

function statBar(ctx, x, y, w, label, value) {
  text(ctx, label, x, y, 13, PALETTE.muted, 'left', FONT);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, x + 64, y - 6, w, 12, 6);
  ctx.fill();
  ctx.fillStyle = '#ffb347';
  roundRect(ctx, x + 64, y - 6, w * (value / 5), 12, 6);
  ctx.fill();
}

function fighterCard(ctx, def, x, y, w, h, selected, hover, tag) {
  ctx.fillStyle = selected ? 'rgba(255,179,71,0.16)' : 'rgba(255,255,255,0.05)';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = selected ? '#ffb347' : hover ? '#8b93a3' : '#3a2d55';
  ctx.lineWidth = selected ? 3 : 2;
  roundRect(ctx, x, y, w, h, 12);
  ctx.stroke();
  // Portrait: the fighter drawn large on a stage-coloured disc.
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + w / 2, y + 96, 66, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = def.colors.gi;
  ctx.fillRect(x + w / 2 - 66, y + 30, 132, 132);
  ctx.restore();
  const mini = { x: x + w / 2, y: y + 190, facing: 1, def, state: 'idle', stateT: 0, attack: null };
  drawFighter(ctx, mini, 1.2, 1.0);
  text(ctx, tag, x + w / 2, y + 20, 13, PALETTE.muted, 'center', FONT);
  text(ctx, def.name, x + w / 2, y + 206, 34, '#ffffff', 'center', FONT_DISPLAY);
  text(ctx, def.epithet, x + w / 2, y + 234, 15, def.colors.trim, 'center', FONT);
  statBar(ctx, x + 24, y + 264, w - 110, 'SPEED', def.stats.speed);
  statBar(ctx, x + 24, y + 288, w - 110, 'POWER', def.stats.power);
  statBar(ctx, x + 24, y + 312, w - 110, 'REACH', def.stats.reach);
  text(ctx, def.projectile.name, x + w / 2, y + h - 16, 14, def.colors.bolt, 'center', FONT);
}

export const SELECT_LAYOUT = {
  p1Card: { x: 90, y: 130, w: 300, h: 350 },
  p2Card: { x: 890, y: 130, w: 300, h: 350 },
  stageCards: [
    { x: 430, y: 130, w: 420, h: 96 },
    { x: 430, y: 238, w: 420, h: 96 },
    { x: 430, y: 346, w: 420, h: 96 },
  ],
  modeRow: { x: 430, y: 500, w: 420, h: 44 },
  diffRow: { x: 430, y: 552, w: 420, h: 44 },
  fightBtn: { x: 490, y: 620, w: 300, h: 56 },
};

/** The fighter select screen: two fighter cards with portraits and stat
 *  bars, three stage cards, the mode and difficulty rows, and the big
 *  FIGHT! button. Clicks land through selectBoxes(); arrow keys cycle the
 *  fighters and stages instead. */
function drawSelect(ctx, s, sel, mouse, t) {
  drawStage(ctx, s.stage, t);
  ctx.fillStyle = 'rgba(8,6,14,0.55)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'CHOOSE YOUR FIGHTER', W / 2, 66, 44, '#ffffff', 'center', FONT_DISPLAY);
  text(ctx, 'Click a card or use ← → · Enter starts the fight', W / 2, 100, 16, PALETTE.muted, 'center', FONT);
  const L = SELECT_LAYOUT;
  const hover = (r) => mouse.inside && mouse.x >= r.x && mouse.x <= r.x + r.w && mouse.y >= r.y && mouse.y <= r.y + r.h;
  fighterCard(ctx, FIGHTERS[sel.p1], L.p1Card.x, L.p1Card.y, L.p1Card.w, L.p1Card.h, true, hover(L.p1Card), 'PLAYER 1');
  fighterCard(ctx, FIGHTERS[sel.p2], L.p2Card.x, L.p2Card.y, L.p2Card.w, L.p2Card.h, true, hover(L.p2Card), sel.mode === 'cpu' ? 'CPU OPPONENT' : 'PLAYER 2');
  // The three stage cards, one highlighted.
  STAGES.forEach((stage, i) => {
    const r = L.stageCards[i];
    const picked = sel.stage === i;
    ctx.fillStyle = picked ? 'rgba(255,179,71,0.16)' : 'rgba(255,255,255,0.05)';
    roundRect(ctx, r.x, r.y, r.w, r.h, 10);
    ctx.fill();
    ctx.strokeStyle = picked ? '#ffb347' : hover(r) ? '#8b93a3' : '#3a2d55';
    ctx.lineWidth = picked ? 3 : 2;
    roundRect(ctx, r.x, r.y, r.w, r.h, 10);
    ctx.stroke();
    ctx.fillStyle = stage.accent;
    ctx.fillRect(r.x + 16, r.y + 16, 10, r.h - 32);
    text(ctx, stage.name, r.x + 40, r.y + 34, 22, '#ffffff', 'left', FONT_DISPLAY);
    text(ctx, stage.tagline, r.x + 40, r.y + 64, 14, PALETTE.muted, 'left', FONT);
  });
  // Mode and difficulty rows (difficulty only matters against the CPU).
  const modeText = sel.mode === 'cpu' ? '◀  VS CPU  ▶' : '◀  2 PLAYERS  ▶';
  text(ctx, modeText, 640, L.modeRow.y + 22, 22, '#ffffff', 'center', FONT);
  const diffs = ['EASY', 'NORMAL', 'HARD'];
  const diffText = sel.mode === 'cpu' ? `CPU: ◀  ${diffs[sel.difficulty]}  ▶` : 'CPU: — (2 players)';
  text(ctx, diffText, 640, L.diffRow.y + 22, 18, sel.mode === 'cpu' ? '#ffffff' : PALETTE.muted, 'center', FONT);
  // The FIGHT! button, brighter under the pointer.
  const fb = L.fightBtn;
  const fbHover = hover(fb);
  ctx.fillStyle = fbHover ? '#ff8a3d' : '#ff7a2f';
  roundRect(ctx, fb.x, fb.y, fb.w, fb.h, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  roundRect(ctx, fb.x, fb.y, fb.w, fb.h, 12);
  ctx.stroke();
  text(ctx, 'FIGHT!', fb.x + fb.w / 2, fb.y + fb.h / 2 + 1, 30, '#ffffff', 'center', FONT_DISPLAY);
}

/** The pause veil. */
function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8,6,14,0.6)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'PAUSED', W / 2, 300, 72, '#ffffff', 'center', FONT_DISPLAY);
  text(ctx, 'P or Esc to resume · R to restart the match', W / 2, 370, 20, PALETTE.muted, 'center', FONT);
}

/** The match-end veil: the winner's name, the round score, and the ways out. */
function drawMatchEnd(ctx, s) {
  const winner = s.fighters[s.matchWinner ?? 0];
  const loser = s.fighters[1 - (s.matchWinner ?? 0)];
  ctx.fillStyle = 'rgba(8,6,14,0.55)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, `${winner.def.name} WINS`, W / 2, 280, 84, winner.def.colors.trim, 'center', FONT_DISPLAY);
  text(ctx, `${winner.def.epithet} takes the match ${winner.roundsWon} – ${loser.roundsWon}`, W / 2, 350, 22, '#ffffff', 'center', FONT);
  text(ctx, 'R for rematch · Enter for fighter select', W / 2, 420, 20, PALETTE.muted, 'center', FONT);
}

/** Clickable regions of the select screen, for the main loop to route clicks. */
export function selectBoxes() {
  const L = SELECT_LAYOUT;
  const boxes = [];
  FIGHTERS.forEach((f, i) => {
    boxes.push({ id: `p1-${f.id}`, ...L.p1Card, value: i });
    boxes.push({ id: `p2-${f.id}`, ...L.p2Card, value: i });
  });
  STAGES.forEach((stage, i) => {
    boxes.push({ id: `stage-${stage.id}`, ...L.stageCards[i], value: i });
  });
  boxes.push({ id: 'mode', ...L.modeRow, value: 0 });
  boxes.push({ id: 'difficulty', ...L.diffRow, value: 0 });
  boxes.push({ id: 'fight', ...L.fightBtn, value: 0 });
  return boxes;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const lag = [1, 1];
  let lastT = 0;

  /** Size the backing store to the element, capped at 2x for sharpness. */
  function fit() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(2, Math.round(rect.width * dpr));
    canvas.height = Math.max(2, Math.round(rect.height * dpr));
  }

  /** Paint one frame: letterbox the 1280x720 field into the canvas, ease the
   *  health lag bars, shake on hits, then draw the current screen. */
  function draw(world, view) {
    const s = world;
    const t = s.time;
    fit();
    const scale = Math.min(canvas.width / W, canvas.height / H);
    const ox = (canvas.width - W * scale) / 2;
    const oy = (canvas.height - H * scale) / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    // Ease each red lag bar toward the fighter's real health.
    for (let i = 0; i < 2; i += 1) {
      const frac = s.fighters[i].hp / s.fighters[i].maxHp;
      lag[i] += (frac - lag[i]) * 0.06;
      if (Math.abs(lag[i] - frac) < 0.005) lag[i] = frac;
    }
    const shakeX = s.shake > 0 ? Math.sin(t * 91) * s.shake : 0;
    const shakeY = s.shake > 0 ? Math.cos(t * 113) * s.shake * 0.6 : 0;
    ctx.save();
    ctx.translate(shakeX, shakeY);
    if (view.screen === SCREEN_TITLE) {
      drawTitle(ctx, s, t);
    } else if (view.screen === SCREEN_SELECT) {
      drawSelect(ctx, s, view.sel, view.mouse, t);
    } else {
      drawStage(ctx, s.stage, t);
      for (const f of s.fighters) drawFighter(ctx, f, t);
      for (const p of s.projectiles) drawProjectile(ctx, p);
      drawParticles(ctx, s.particles);
      drawFloats(ctx, s.floats);
      drawHud(ctx, s, lag);
      drawBanner(ctx, s);
      if (view.screen === SCREEN_PAUSED) drawPaused(ctx);
      if (view.screen === SCREEN_OVER) drawMatchEnd(ctx, s);
    }
    ctx.restore();
    lastT = t;
  }

  return { draw, selectBoxes, lastTime: () => lastT };
}
