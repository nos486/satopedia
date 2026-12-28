/** Made-up but repeatable numbers from 0 to 1, so that the film looks the same on every visit. */
export function random(seed: number): () => number {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}
