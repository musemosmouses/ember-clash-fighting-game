// Synthesised sound: every effect is an oscillator or a burst of filtered
// noise, so the game ships no audio files and makes no network request.
// Everything is guarded: in a headless browser (or with audio off) the
// calls become no-ops instead of throwing. Music is a quiet bass pulse
// that starts on the first user gesture.

const MUSIC_NOTES = [55, 55, 65.41, 49, 55, 55, 82.41, 73.42];
const MUSIC_STEP_SECONDS = 0.22;

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let musicTimer = null;
  let musicStep = 0;

  /** Build the context on first use (browsers demand a gesture first). */
  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return true;
    }
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return false;
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  /** One oscillator blip, sliding from `freq` down to `slideTo`. */
  function tone(freq, dur, type, vol, slideTo) {
    if (!ctx || muted) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), now + dur);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {
      // A failed blip never stops the fight.
    }
  }

  /** A burst of noise through a low-pass filter — the thud of a hit. */
  function noise(dur, vol, filterFreq) {
    if (!ctx || muted) return;
    try {
      const now = ctx.currentTime;
      const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(now);
    } catch {
      // See tone(): never let audio break the game.
    }
  }

  return {
    ensure,
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = value ? 0 : 0.5;
    },
    isMuted() {
      return muted;
    },
    /** A short thud: noise plus a falling square wave. */
    punch() {
      noise(0.09, 0.5, 900);
      tone(180, 0.08, 'square', 0.25, 60);
    },
    /** A heavier thud, lower and longer than a punch. */
    kick() {
      noise(0.12, 0.55, 600);
      tone(120, 0.11, 'square', 0.3, 45);
    },
    /** An uppercut rises: a sawtooth climbing fast. */
    upper() {
      tone(140, 0.16, 'sawtooth', 0.3, 420);
      noise(0.14, 0.4, 1200);
    },
    /** A guard clink: a short bright triangle ping. */
    block() {
      tone(320, 0.06, 'triangle', 0.25, 240);
      noise(0.05, 0.2, 2400);
    },
    jump() {
      tone(280, 0.12, 'sine', 0.15, 520);
    },
    dash() {
      noise(0.1, 0.25, 1800);
    },
    /** A fireball whooshes out: a falling sawtooth under bright noise. */
    fireball() {
      tone(520, 0.28, 'sawtooth', 0.22, 110);
      noise(0.22, 0.2, 3000);
    },
    /** The knockout: a deep fall, a crash, and a single flat note. */
    ko() {
      tone(90, 0.7, 'sawtooth', 0.4, 28);
      noise(0.5, 0.5, 500);
      tone(440, 0.5, 'square', 0.12, 440);
    },
    /** The round bell: two rising squares. */
    round() {
      tone(660, 0.1, 'square', 0.22);
      tone(880, 0.16, 'square', 0.22);
    },
    /** Ember Rage lighting: a rising sawtooth under a bright crash. */
    rage() {
      tone(180, 0.35, 'sawtooth', 0.3, 720);
      noise(0.25, 0.35, 2600);
      tone(720, 0.2, 'square', 0.15, 720);
    },
    click() {
      tone(740, 0.05, 'triangle', 0.2);
    },
    /** Start the bass loop; a second call while it runs does nothing. */
    startMusic() {
      if (!ensure() || musicTimer !== null) return;
      musicTimer = window.setInterval(() => {
        if (muted || !ctx) return;
        const freq = MUSIC_NOTES[musicStep % MUSIC_NOTES.length];
        tone(freq, MUSIC_STEP_SECONDS * 0.9, 'triangle', 0.14);
        if (musicStep % 2 === 0) tone(freq * 2, 0.08, 'sine', 0.06);
        musicStep += 1;
      }, MUSIC_STEP_SECONDS * 1000);
    },
    stopMusic() {
      if (musicTimer !== null) {
        window.clearInterval(musicTimer);
        musicTimer = null;
      }
    },
  };
}
