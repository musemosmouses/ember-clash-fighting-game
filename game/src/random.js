// A small seeded generator (mulberry32) so the screenshot scenes and the
// CPU's choices replay exactly from a seed. The live game seeds it from
// the clock; the ?shot= scenes seed it from the URL, so the same seed
// always stages the same frame.
export function createRandom(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return {
    /** The next float in [0, 1). */
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    /** A float in [min, max). */
    range(min, max) {
      return min + this.next() * (max - min);
    },
    /** An integer in [min, max], both ends inclusive. */
    int(min, max) {
      return min + Math.floor(this.next() * (max - min + 1));
    },
    /** One element of the array, picked uniformly. */
    pick(items) {
      return items[Math.floor(this.next() * items.length)];
    },
  };
}
