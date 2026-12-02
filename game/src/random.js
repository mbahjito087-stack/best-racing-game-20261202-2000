// A small seeded random number generator (splitmix32): the same seed gives the
// same numbers, which is what makes the screenshot scenes repeatable. The game
// itself only uses it for scenery placement and the odd AI wobble.

export function createRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x9e3779b9) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 16), 0x21f0aaad);
    t = Math.imul(t ^ (t >>> 15), 0x735a2d97);
    t = (t ^ (t >>> 15)) >>> 0;
    return t / 4294967296;
  };
}
