// Keyboard and pointer input for two local players. Held keys steer and
// block; attack keys are edge-triggered (a press between two frames is
// never lost and never counted twice), so the fixed-step loop reads one
// fresh intent per frame and reuses it for every sub-step of that frame.
//
// Player 1 fights on the left hand (A/D/W/S + F/G/H + Q); player 2 on the
// arrows and the comma, period and slash keys, with right shift to dash.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;

const P1_KEYS = {
  left: new Set(['KeyA']),
  right: new Set(['KeyD']),
  jump: new Set(['KeyW']),
  crouch: new Set(['KeyS']),
  punch: new Set(['KeyF']),
  kick: new Set(['KeyG']),
  special: new Set(['KeyH']),
  dash: new Set(['KeyQ']),
};
const P2_KEYS = {
  left: new Set(['ArrowLeft']),
  right: new Set(['ArrowRight']),
  jump: new Set(['ArrowUp']),
  crouch: new Set(['ArrowDown']),
  punch: new Set(['Comma']),
  kick: new Set(['Period']),
  special: new Set(['Slash']),
  dash: new Set(['ShiftRight']),
};
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const RESTART = new Set(['KeyR']);
const SELECT_LEFT = new Set(['KeyA', 'ArrowLeft']);
const SELECT_RIGHT = new Set(['KeyD', 'ArrowRight']);
const SELECT_UP = new Set(['KeyW', 'ArrowUp']);
const SELECT_DOWN = new Set(['KeyS', 'ArrowDown']);

// Attacks, jumps and dashes fire on the press; movement and blocking read
// the held keys.
const EDGE_ACTIONS = new Set(['punch', 'kick', 'special', 'dash', 'jump']);

function emptyIntent() {
  return {
    left: false, right: false, jump: false, crouch: false,
    punch: false, kick: false, special: false, dash: false,
  };
}

/** One player's held/pressed snapshot for its key map. */
function readIntent(held, pressed, keys) {
  const intent = emptyIntent();
  for (const [action, codes] of Object.entries(keys)) {
    const edge = EDGE_ACTIONS.has(action);
    for (const code of codes) {
      if (edge ? pressed.has(code) : held.has(code)) intent[action] = true;
    }
  }
  return intent;
}

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  let actions = 0;
  let selectDir = { x: 0, y: 0 };
  const mouse = { x: 0, y: 0, clicked: false, inside: false };

  window.addEventListener('keydown', (event) => {
    if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    }
    if (SELECT_LEFT.has(event.code) && !event.repeat) selectDir.x = -1;
    if (SELECT_RIGHT.has(event.code) && !event.repeat) selectDir.x = 1;
    if (SELECT_UP.has(event.code) && !event.repeat) selectDir.y = -1;
    if (SELECT_DOWN.has(event.code) && !event.repeat) selectDir.y = 1;
    if (!event.repeat) pressed.add(event.code);
    held.add(event.code);
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Slash'].includes(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of all.
  window.addEventListener('blur', () => {
    held.clear();
  });
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 1280;
    mouse.y = ((event.clientY - rect.top) / rect.height) * 720;
    mouse.inside = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 1280;
    mouse.y = ((event.clientY - rect.top) / rect.height) * 720;
    // Clicks are routed by takeClick(), never as a confirm key: on the
    // select screen a click on a card must not also start the fight.
    mouse.clicked = true;
  });

  return {
    mouse,
    /** Fresh per-frame intents for both fighters. */
    intents() {
      return [readIntent(held, pressed, P1_KEYS), readIntent(held, pressed, P2_KEYS)];
    },
    /** Menu navigation nudges since the last call ({x, y}, each -1/0/1). */
    takeSelectDir() {
      const dir = selectDir;
      selectDir = { x: 0, y: 0 };
      return dir;
    },
    /** One-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** True if the pointer was clicked since the last call. */
    takeClick() {
      const was = mouse.clicked;
      mouse.clicked = false;
      return was;
    },
    /** Clear the edge-triggered press set: call once per frame, after reading. */
    endFrame() {
      pressed.clear();
    },
  };
}
