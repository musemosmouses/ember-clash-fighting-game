// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens:
// title, fighter select, fight, paused and match over.
//
// ?seed=N fixes the CPU's choices. ?shot=title|select|fight|ko (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BLOCK, EVENT_FIREBALL, EVENT_HIT, EVENT_KO, EVENT_MATCH, EVENT_RAGE, EVENT_ROUND } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_FIGHT, SCREEN_OVER, SCREEN_PAUSED, SCREEN_SELECT, SCREEN_TITLE, selectBoxes } from './render.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const world = createWorld(createRandom(seed), { p1: 'kairo', p2: 'vesk', stage: 0, mode: 'cpu', difficulty: 1 });
const renderer = createRenderer(canvas);

// What the select screen currently shows; the fight starts from these.
const sel = { p1: 0, p2: 1, stage: 0, mode: 'cpu', difficulty: 1 };

/** Stage one deterministic screenshot scene and paint it twice. */
function runShot(name) {
  const scene = stageShot(name, world);
  const view = { screen: scene.screen, sel, mouse: { x: 640, y: 360, clicked: false, inside: true } };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, view);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the changes.
  function announce(message) {
    status.textContent = message;
  }

  /** Start the match from the select screen's current picks. */
  function startFight() {
    audio.ensure();
    audio.startMusic();
    world.configure({ p1: ['kairo', 'vesk'][sel.p1], p2: ['kairo', 'vesk'][sel.p2], stage: sel.stage, mode: sel.mode, difficulty: sel.difficulty });
    screen = SCREEN_FIGHT;
    announce(`Fight. ${world.state.fighters[0].def.name} versus ${world.state.fighters[1].def.name}.`);
  }

  /** Turn the world's event flags into sounds, and the match end into the
   *  match-over screen. */
  function applyEvents(events) {
    if (events & EVENT_HIT) audio.punch();
    if (events & EVENT_BLOCK) audio.block();
    if (events & EVENT_FIREBALL) audio.fireball();
    if (events & EVENT_KO) audio.ko();
    if (events & EVENT_ROUND) audio.round();
    if (events & EVENT_RAGE) audio.rage();
    if (events & EVENT_MATCH) {
      screen = SCREEN_OVER;
      const winner = world.state.fighters[world.state.matchWinner ?? 0];
      announce(`${winner.def.name} wins the match.`);
    }
  }

  /** One fixed step: on the title a demo bout plays; in a fight the world
   *  steps and its events sound. */
  function step() {
    const [in1, in2] = input.intents();
    if (screen === SCREEN_TITLE) {
      // A demo bout plays behind the title; restart it when it ends.
      if (world.state.phase === 'matchEnd') world.reset();
      world.step(STEP, in1, in2);
      return;
    }
    const events = world.step(STEP, in1, in2);
    applyEvents(events);
    if (world.state.phase === 'matchEnd' && screen === SCREEN_FIGHT) {
      screen = SCREEN_OVER;
    }
  }

  /** Route one click on the select screen to the card it landed on. */
  function handleSelectClick() {
    if (!input.takeClick()) return;
    const mouse = input.mouse;
    for (const box of selectBoxes()) {
      if (mouse.x >= box.x && mouse.x <= box.x + box.w && mouse.y >= box.y && mouse.y <= box.y + box.h) {
        audio.ensure();
        audio.click();
        if (box.id.startsWith('p1-')) sel.p1 = box.value;
        else if (box.id.startsWith('p2-')) sel.p2 = box.value;
        else if (box.id.startsWith('stage-')) sel.stage = box.value;
        else if (box.id === 'mode') sel.mode = sel.mode === 'cpu' ? 'versus' : 'cpu';
        else if (box.id === 'difficulty') sel.difficulty = (sel.difficulty + 1) % 3;
        else if (box.id === 'fight') startFight();
        return;
      }
    }
  }

  /** Arrow keys on the select screen: left/right swap fighters, up/down
   *  change the stage. */
  function handleSelectKeys() {
    const dir = input.takeSelectDir();
    if (dir.x !== 0) {
      audio.ensure();
      if (dir.x < 0) sel.p1 = (sel.p1 + 1) % 2;
      else sel.p2 = (sel.p2 + 1) % 2;
      audio.click();
    }
    if (dir.y !== 0) {
      sel.stage = (sel.stage + dir.y + 3) % 3;
      audio.click();
    }
  }

  /** One animation frame: read the actions, move between screens, catch the
   *  world up in fixed steps, paint, and clear the pressed keys. */
  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
      announce(audio.isMuted() ? 'Sound off.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      if ((actions & ACTION_CONFIRM) || input.takeClick()) {
        audio.ensure();
        audio.click();
        screen = SCREEN_SELECT;
        announce('Choose your fighter.');
      }
    } else if (screen === SCREEN_SELECT) {
      handleSelectClick();
      handleSelectKeys();
      if (actions & ACTION_CONFIRM) {
        // Enter on the select screen starts the fight.
        startFight();
      } else if (actions & ACTION_PAUSE) {
        screen = SCREEN_TITLE;
      }
    } else if (screen === SCREEN_FIGHT) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_FIGHT;
        announce('Fighting.');
      } else if (actions & ACTION_RESTART) {
        world.reset();
        screen = SCREEN_FIGHT;
        announce('Match restarted.');
      }
    } else if (screen === SCREEN_OVER) {
      if (actions & ACTION_RESTART) {
        world.reset();
        screen = SCREEN_FIGHT;
        announce('Rematch.');
      } else if (actions & ACTION_CONFIRM) {
        screen = SCREEN_SELECT;
        announce('Choose your fighter.');
      }
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_FIGHT) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_FIGHT)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      // The select screen still animates: idle the demo world behind it.
      if (screen === SCREEN_SELECT) {
        const idle = { left: false, right: false, jump: false, crouch: false, punch: false, kick: false, special: false, dash: false };
        world.step(STEP, idle, idle);
      }
    }
    renderer.draw(world.state, { screen, sel, mouse: input.mouse });
    input.endFrame();
  }

  // Leaving the tab pauses a running fight rather than letting it run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_FIGHT) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Clash. Press Enter or click to start.');
  // Test hook: a small read-only snapshot for the Playwright smoke test.
  window.__game = () => ({
    screen,
    phase: world.state.phase,
    round: world.state.round,
    timer: Math.round(world.state.timer * 10) / 10,
    hp: world.state.fighters.map((f) => f.hp),
    meter: world.state.fighters.map((f) => Math.round(f.meter)),
    roundsWon: world.state.fighters.map((f) => f.roundsWon),
    particles: world.state.particles.length,
    projectiles: world.state.projectiles.length,
  });
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
