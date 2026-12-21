/**
 * Deterministic per-action random stream (LCG seeded by tick and player id).
 * Split out of match-simulation.util.ts (plan.md Phase 4.2); that file re-exports the public names.
 */


export function createDeterministicSkillRandom(tick: number, playerId: number) {
  let seed = Math.max(1, Math.floor(tick * 1103515245 + playerId * 12345));
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}
