import type { MatchSnapshot } from "./match-simulation.util";

/**
 * What `generateNextMatchTick` reads from frames older than the latest one.
 *
 * The engine needs the latest frame in full, but only four fields of older
 * frames, for possession / ownership runs (countConsecutivePossessionTicks,
 * countConsecutiveOwnerTicks, hasPostChallengeControlProtection). Keeping
 * whole snapshots (~86 KB each, ~600 per match) is unnecessary.
 */
export type MatchHistoryFrame = {
  frameId: number;
  possession: MatchSnapshot["possession"];
  durationMs: number;
  ball: { ownerPlayerId: number | null };
  highlight: { event: MatchSnapshot["highlight"]["event"] };
};

export function toMatchHistoryFrame(snapshot: MatchHistoryFrame): MatchHistoryFrame {
  return {
    frameId: snapshot.frameId,
    possession: snapshot.possession,
    durationMs: snapshot.durationMs,
    ball: { ownerPlayerId: snapshot.ball?.ownerPlayerId ?? null },
    highlight: { event: snapshot.highlight?.event ?? null },
  };
}

function sameOwner(frame: MatchHistoryFrame, ownerId: number) {
  // Same comparison as the engine: Number(null) === 0 never matches a player.
  return Number(frame.ball?.ownerPlayerId) === ownerId;
}

/**
 * Drops frames no future tick can read. The engine only walks back over the
 * run of frames with the latest possession, and over the run with the latest
 * ball owner plus the one frame before it. A new frame either extends those
 * runs (their start is kept) or starts new ones, so trimming is exact.
 */
export function trimMatchHistory(history: MatchHistoryFrame[]): MatchHistoryFrame[] {
  const latest = history.at(-1);
  if (!latest) return [];

  let possessionStart = history.length - 1;
  while (possessionStart > 0 && history[possessionStart - 1].possession === latest.possession) {
    possessionStart -= 1;
  }
  // Keep the possession run before the latest one too: a first-time rebound
  // re-runs the tick for the side that won the ball, and its possession count
  // reaches back into that run (light and full history must agree).
  if (possessionStart > 0) {
    const previousPossession = history[possessionStart - 1].possession;
    possessionStart -= 1;
    while (
      possessionStart > 0 &&
      history[possessionStart - 1].possession === previousPossession
    ) {
      possessionStart -= 1;
    }
  }

  const ownerId = Number(latest.ball?.ownerPlayerId);
  let ownerStart = history.length - 1;
  while (ownerStart > 0 && sameOwner(history[ownerStart - 1], ownerId)) {
    ownerStart -= 1;
  }

  const keepFrom = Math.max(0, Math.min(possessionStart, ownerStart - 1));
  return keepFrom > 0 ? history.slice(keepFrom) : history;
}

/** Appends a generated frame and trims what no future tick can read. */
export function appendMatchHistory(
  history: readonly MatchHistoryFrame[],
  snapshot: MatchHistoryFrame,
): MatchHistoryFrame[] {
  return trimMatchHistory([...history, toMatchHistoryFrame(snapshot)]);
}

/**
 * The `previousTicks` argument for `generateNextMatchTick`: light history
 * frames, with the last one replaced by the full latest snapshot.
 */
export function buildEngineHistory(
  history: readonly MatchHistoryFrame[],
  latestSnapshot: MatchSnapshot | null,
): Array<MatchHistoryFrame | MatchSnapshot> {
  if (!latestSnapshot) return [];
  const older = history.filter((frame) => frame.frameId < latestSnapshot.frameId);
  return [...older, latestSnapshot];
}

/** frameId of the next frame to generate. */
export function getNextFrameId(latestSnapshot: Pick<MatchSnapshot, "frameId"> | null) {
  return latestSnapshot ? latestSnapshot.frameId + 1 : 0;
}
