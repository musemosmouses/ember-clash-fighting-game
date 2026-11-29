// The screenshot scenes behind ?shot=title|select|fight|ko. Each one plays
// the real rules forward from a fresh world for a fixed number of steps,
// steered by the CPU brain on both sides, so the frame is what a real game
// looks like and the same seed always stages the same frame.
import { STEP } from './config.js';
import { SCREEN_FIGHT, SCREEN_SELECT, SCREEN_TITLE } from './render.js';

/** Seconds of CPU-vs-CPU fighting the mid-fight scene shows. */
const FIGHT_SECONDS = 9;
/** The longest the knockout scene will play before giving up. */
const KO_LIMIT_SECONDS = 600;
const EMPTY_INTENT = {
  left: false, right: false, jump: false, crouch: false,
  punch: false, kick: false, special: false, dash: false,
};

/** Run the world forward with both fighters on CPU for `seconds`, stopping
 *  early if a round ends. */
function simulate(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, EMPTY_INTENT, EMPTY_INTENT);
    if (world.state.phase === 'roundEnd' || world.state.phase === 'matchEnd') break;
  }
}

/** Run until a real knockout lands — a round that ends on the clock does
 *  not count, so the sim plays on into the next round if it must. */
function simulateToKo(world) {
  const limit = Math.round(KO_LIMIT_SECONDS / STEP);
  for (let i = 0; i < limit; i += 1) {
    world.step(STEP, EMPTY_INTENT, EMPTY_INTENT);
    const s = world.state;
    const koLanded = s.fighters.some((f) => f.state === 'ko');
    if ((s.phase === 'roundEnd' && koLanded) || s.phase === 'matchEnd') break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Unknown names stage the title.
 */
export function stageShot(name, world) {
  world.configure({ p1: 'kairo', p2: 'vesk', stage: 0, mode: 'cpu', difficulty: 1 });
  if (name === 'select') {
    return { screen: SCREEN_SELECT };
  }
  if (name === 'fight') {
    simulate(world, FIGHT_SECONDS);
    return { screen: SCREEN_FIGHT };
  }
  if (name === 'ko') {
    simulateToKo(world);
    return { screen: SCREEN_FIGHT };
  }
  return { screen: SCREEN_TITLE };
}
