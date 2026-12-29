/**
 * logic.md 25.50: the team learns during the match.
 *
 * After every frame the match remembers how the attacks of both sides went: per
 * idea of the team (25.48) and per flank. The side with the ball leans to what
 * has worked, the side without it to the flank it is attacked on. Old attacks
 * fade, every lean has a cap, and how much of this a team notices comes from
 * how well its players read the game. Score and clock are not looked at here
 * (match-flow.util.ts does that).
 *
 * The memory is a small plain object on the snapshot, like the added time, so
 * a match goes on the same from any stored frame. It holds what happened, not
 * what a team made of it: the reading is applied when the memory is used.
 */
import type { MatchSnapshot } from "./match-types";
import type { TeamIdeaKind } from "./match-team-read.util";

type Side = "home" | "away";
type Point = { x: number; y: number };

/** Faded number of attacks, and the faded sum of how they went. */
export type MemoryRecord = { count: number; score: number };

export type TeamSideMemory = {
  ideas: Partial<Record<TeamIdeaKind, MemoryRecord>>;
  /** Attacks down x < 50, down x > 50 and through the middle. */
  left: MemoryRecord;
  right: MemoryRecord;
  centre: MemoryRecord;
};

/** The attack under way. */
export type AttackSpell = {
  side: Side;
  idea: TeamIdeaKind | null;
  ideaStartedAt: number;
  /** Units from the own goal line where this idea began. */
  ideaDepth: number;
  deepest: number;
  /** Frames past the halfway line: left, centre, right. */
  frames: [number, number, number];
  /** What is left of an attack that ended in a shot: nobody lost anything if it goes no further. */
  afterShot?: boolean;
};

export type MatchTeamMemory = {
  home: TeamSideMemory;
  away: TeamSideMemory;
  spell: AttackSpell | null;
};

export const TEAM_MEMORY_BALANCE = Object.freeze({
  /** TA1: share of the old attacks that is left after each new one. */
  ideaFade: 0.93,
  flankFade: 0.94,
  /** TA1: how an idea went: metres gained, the ball lost, a shot. */
  progressMeters: 30,
  lossScore: -0.5,
  shotScore: 1,
  /** TA1: what each idea brings on average; only better or worse than this teaches anything (measured). */
  usualIdeaScore: {
    counter: 0.21,
    overload_flank: 0.17,
    switch: 0.06,
    draw_out: 0.13,
    attack_box: 0.19,
    keep: 0.25,
  } as Record<TeamIdeaKind, number>,
  /** TA1: an attack counts from this depth, and is on a flank this far from the middle (units). */
  attackDepth: 46,
  flankOffset: 14,
  /**
   * TA1: how far a flank attack got: nothing / full; the rest is for a shot. How deep
   * the ball gets tells a weak flank from a sound one better than shots or room do.
   */
  flankStartDepth: 58,
  flankFullDepth: 88,
  flankReachShare: 0.8,
  usualFlankScore: 0.42,
  /** TA4: faded attacks a team must have seen to believe half of it: poor / good readers. */
  doubtPoor: 8,
  doubtGood: 1.5,
  /** TA2: most an idea can gain or lose (idea scale of 25.48, about 0–1.3). */
  ideaScale: 0.5,
  ideaCap: 0.2,
  /** TA2: a flank: most it counts (−1…1), and what that is worth to an idea and to a pass. */
  flankScale: 5,
  flankIdeaShare: 0.2,
  flankPassPoints: 16,
  /** TA2: the lean fades from this share of the recent attacks on, gone at the second. */
  repeatFrom: 0.5,
  repeatTo: 0.8,
  /** TA3: most the block moves to the threatened flank (units). */
  blockShift: 5,
  threatScale: 2.5,
  threatBase: 0.6,
});

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const clamp01 = (value: number) => clamp(value, 0, 1);
/** Short numbers: the memory travels with every stored frame. */
const round = (value: number) => Math.round(value * 1000) / 1000;

const emptyRecord = (): MemoryRecord => ({ count: 0, score: 0 });
const emptySide = (): TeamSideMemory => ({
  ideas: {},
  left: emptyRecord(),
  right: emptyRecord(),
  centre: emptyRecord(),
});
export const createTeamMemory = (): MatchTeamMemory => ({
  home: emptySide(),
  away: emptySide(),
  spell: null,
});

const depthOf = (side: Side, ball: Point) => (side === "home" ? 96 - ball.y : ball.y - 4);

/** Everything in the group fades, the one that just happened is added. */
function remember(records: MemoryRecord[], latest: MemoryRecord, score: number, fade: number) {
  records.forEach((record) => {
    record.count = round(record.count * fade);
    record.score = round(record.score * fade);
  });
  latest.count = round(latest.count + 1);
  latest.score = round(latest.score + score);
}

/** TA1: −0.5…1: how one idea went. */
export function getIdeaScore(input: { metersGained: number; lost: boolean; shot: boolean }) {
  const balance = TEAM_MEMORY_BALANCE;
  if (input.shot) return balance.shotScore;
  return clamp(
    clamp(input.metersGained / balance.progressMeters, -0.5, 0.7) +
      (input.lost ? balance.lossScore : 0),
    -1,
    1,
  );
}

function settleIdea(memory: TeamSideMemory, spell: AttackSpell, depth: number, end: { lost: boolean; shot: boolean }) {
  if (!spell.idea) return;
  const record = (memory.ideas[spell.idea] ??= emptyRecord());
  remember(
    Object.values(memory.ideas) as MemoryRecord[],
    record,
    getIdeaScore({ metersGained: (depth - spell.ideaDepth) * 1.05, ...end }),
    TEAM_MEMORY_BALANCE.ideaFade,
  );
}

function settleFlank(memory: TeamSideMemory, spell: AttackSpell, shot: boolean) {
  const balance = TEAM_MEMORY_BALANCE;
  const [left, centre, right] = spell.frames;
  if (left + centre + right === 0) return;
  // As much left as right is an attack across the pitch: it counts as the middle.
  const record =
    left > right && left >= centre ? memory.left : right > left && right >= centre ? memory.right : memory.centre;
  const reach = clamp01(
    (spell.deepest - balance.flankStartDepth) / (balance.flankFullDepth - balance.flankStartDepth),
  );
  remember(
    [memory.left, memory.centre, memory.right],
    record,
    reach * balance.flankReachShare + (shot ? 1 - balance.flankReachShare : 0),
    balance.flankFade,
  );
}

const copySide = (side: TeamSideMemory): TeamSideMemory => ({
  ideas: Object.fromEntries(
    Object.entries(side.ideas).map(([kind, record]) => [kind, { ...record }]),
  ),
  left: { ...side.left },
  right: { ...side.right },
  centre: { ...side.centre },
});

/** TA1: the memory after the frame `next`, played after `latest`. Neither is changed. */
export function advanceTeamMemory(
  latest: MatchSnapshot | null,
  next: MatchSnapshot,
): MatchTeamMemory {
  const before = latest?.teamMemory ?? createTeamMemory();
  const memory: MatchTeamMemory = {
    home: copySide(before.home),
    away: copySide(before.away),
    spell: before.spell && { ...before.spell, frames: [...before.spell.frames] },
  };
  const inPlay = next.phase === "first_half" || next.phase === "second_half";
  if (!inPlay || (latest && latest.phase !== next.phase)) memory.spell = null;
  if (!inPlay) return memory;

  const side = next.possession;
  let spell = memory.spell;
  let endedInShot = false;
  if (spell && latest) {
    const shots = (snapshot: MatchSnapshot, team: Side) =>
      Number(snapshot.matchStats?.[team]?.shots ?? 0);
    const shot = shots(next, spell.side) > shots(latest, spell.side);
    const lost = spell.side !== side;
    if (shot || lost) {
      const depth = depthOf(spell.side, latest.ball);
      if (shot || !spell.afterShot) {
        settleIdea(memory[spell.side], spell, depth, { lost, shot });
        settleFlank(memory[spell.side], spell, shot);
      }
      spell = null;
      endedInShot = shot && !lost;
    }
  }

  const depth = depthOf(side, next.ball);
  const idea = (side === "home" ? next.homePlayers : next.awayPlayers).find(
    (player) => player.attackingIntent?.teamIdea,
  )?.attackingIntent?.teamIdea;
  if (!spell) {
    spell = {
      side,
      idea: idea?.kind ?? null,
      ideaStartedAt: idea?.startedAtTick ?? 0,
      ideaDepth: round(depth),
      deepest: round(depth),
      frames: [0, 0, 0],
      ...(endedInShot ? { afterShot: true } : {}),
    };
  } else if (idea && (idea.kind !== spell.idea || idea.startedAtTick !== spell.ideaStartedAt)) {
    // A new idea after the shot: they are building again.
    if (spell.afterShot) delete spell.afterShot;
    else settleIdea(memory[side], spell, depth, { lost: false, shot: false });
    spell.idea = idea.kind;
    spell.ideaStartedAt = idea.startedAtTick;
    spell.ideaDepth = round(depth);
  }
  spell.deepest = round(Math.max(spell.deepest, depth));
  if (depth >= TEAM_MEMORY_BALANCE.attackDepth) {
    const offset = next.ball.x - 50;
    const lane = Math.abs(offset) < TEAM_MEMORY_BALANCE.flankOffset ? 1 : offset < 0 ? 0 : 2;
    spell.frames[lane] += 1;
  }
  memory.spell = spell;
  return memory;
}

/** TA4: 0–1: how much of what happened a team of this reading (0–1) believes. */
export function getMemoryTrust(count: number, read: number) {
  const balance = TEAM_MEMORY_BALANCE;
  const doubt =
    balance.doubtPoor + (balance.doubtGood - balance.doubtPoor) * clamp01(read);
  return count / (count + doubt);
}

/** TA2: 1 while it is one of several ways, 0 when it is all they still do. */
function getFreshness(count: number, total: number) {
  const balance = TEAM_MEMORY_BALANCE;
  if (total <= 0) return 1;
  return clamp01(
    (balance.repeatTo - count / total) / (balance.repeatTo - balance.repeatFrom),
  );
}

/** What the side with the ball makes of its own attacks so far. */
export type AttackLean = {
  ideas: Partial<Record<TeamIdeaKind, number>>;
  /** −1 (left, x < 50) … 1 (right). */
  flank: number;
};

export function getAttackLean(
  memory: MatchTeamMemory | null | undefined,
  side: Side,
  read: number,
): AttackLean | null {
  const own = memory?.[side];
  if (!own) return null;
  const balance = TEAM_MEMORY_BALANCE;
  const total = Object.values(own.ideas).reduce((sum, record) => sum + (record?.count ?? 0), 0);
  const ideas: AttackLean["ideas"] = {};
  (Object.entries(own.ideas) as [TeamIdeaKind, MemoryRecord][]).forEach(([kind, record]) => {
    if (record.count <= 0) return;
    const better = record.score / record.count - balance.usualIdeaScore[kind];
    const lean = clamp(
      better * getMemoryTrust(record.count, read) * balance.ideaScale,
      -balance.ideaCap,
      balance.ideaCap,
    );
    // Only the good news wears off: what keeps failing stays unattractive.
    ideas[kind] = lean > 0 ? lean * getFreshness(record.count, total) : lean;
  });
  const worth = (record: MemoryRecord) =>
    record.count <= 0
      ? 0
      : (record.score / record.count - balance.usualFlankScore) *
        getMemoryTrust(record.count, read);
  const flank = clamp((worth(own.right) - worth(own.left)) * balance.flankScale, -1, 1);
  const favourite = flank < 0 ? own.left : own.right;
  return {
    ideas,
    flank: flank * getFreshness(favourite.count, own.left.count + own.right.count + own.centre.count),
  };
}

/** TA2: the ratings of 25.48 with what the match has taught them. */
export function leanTeamIdeas<R extends Record<TeamIdeaKind, { value: number; flank: -1 | 0 | 1 }>>(
  ratings: R,
  lean: AttackLean | null | undefined,
): R {
  if (!lean) return ratings;
  return Object.fromEntries(
    (Object.entries(ratings) as [TeamIdeaKind, { value: number; flank: -1 | 0 | 1 }][]).map(
      ([kind, rating]) => [
        kind,
        // An idea that is not on (0) stays off.
        rating.value <= 0
          ? rating
          : {
              ...rating,
              value: Math.max(
                0.01,
                rating.value +
                  (lean.ideas[kind] ?? 0) +
                  rating.flank * lean.flank * TEAM_MEMORY_BALANCE.flankIdeaShare,
              ),
            },
      ],
    ),
  ) as R;
}

/** TA2: points (±) for a pass by where it takes the attack, for a carrier who has noticed. */
export function getFlankPassBonus(input: {
  lean: AttackLean | null | undefined;
  from: Point;
  to: Point;
}) {
  if (!input.lean) return 0;
  return (
    TEAM_MEMORY_BALANCE.flankPassPoints *
    input.lean.flank *
    clamp((input.to.x - input.from.x) / 25, -1, 1)
  );
}

/** TA3: −1…1: the flank (x < 50 / x > 50) the defending side sees most danger on. */
export function getDefensiveFlankLean(
  memory: MatchTeamMemory | null | undefined,
  defendingSide: Side,
  read: number,
) {
  const attack = memory?.[defendingSide === "home" ? "away" : "home"];
  if (!attack) return 0;
  const danger = (record: MemoryRecord) =>
    record.count * TEAM_MEMORY_BALANCE.threatBase + Math.max(0, record.score);
  const left = danger(attack.left);
  const right = danger(attack.right);
  if (left + right <= 0) return 0;
  return clamp(
    ((right - left) / (left + right)) *
      TEAM_MEMORY_BALANCE.threatScale *
      getMemoryTrust(attack.left.count + attack.right.count, read),
    -1,
    1,
  );
}

/** TA3: how far (units) the block stands to that side. */
export function getMemoryBlockShift(flankLean: number | null | undefined) {
  return clamp(flankLean ?? 0, -1, 1) * TEAM_MEMORY_BALANCE.blockShift;
}
