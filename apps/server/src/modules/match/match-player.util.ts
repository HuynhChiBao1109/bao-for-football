/**
 * Per-player engine helpers: active player style, AI tendencies, preferred foot, skill charges.
 * Split out of match-simulation.util.ts (plan.md Phase 4.2); that file re-exports the public names.
 */
import { EPlayerSkill } from "src/modules/player/enum/player-skill.enum";
import type { PlayerAiTendencies } from "src/modules/player/player-ai.types";
import type { ActivePlayerStyle } from "./match-player-style.util";
import {
  DRIBBLE_SKILLS,
  SHOT_SKILLS,
  SKILL_CHARGE_RULES,
  TrajectoryPoint,
  tryActivateSkill,
} from "./match-skills.util";
import { SIM_TICK_MS } from "./match-movement.util";
import type { MatchRenderPlayer, MatchSnapshot, InternalLineupPlayer } from "./match-types";
import { distance, distanceToAttackingGoal, clamp } from "./match-geometry.util";

/** logic.md 5.10 PB1: the style active at his slot (null = none). */
export function getActiveStyleOf(
  player: Pick<MatchRenderPlayer, "playStyle" | "playStyleStrength"> | null | undefined,
): ActivePlayerStyle | null {
  return player?.playStyle
    ? { style: player.playStyle, strength: Number(player.playStyleStrength ?? 0.75) }
    : null;
}

function getPlayerAiTendency(
  player: InternalLineupPlayer,
  key: keyof PlayerAiTendencies,
  fallback: number,
) {
  const value = Number(player.raw.aiProfile?.tendencies?.[key] ?? fallback);
  return Number.isFinite(value) ? value : fallback;
}

export function getClampedPlayerAiTendency(
  player: InternalLineupPlayer,
  key: keyof PlayerAiTendencies,
  fallback: number,
  min: number,
  max: number,
) {
  return clamp(getPlayerAiTendency(player, key, fallback), min, max);
}

export function inferPreferredFoot(player: InternalLineupPlayer): "left" | "right" {
  // logic.md 25.38: the stored strong foot first; the guess below is the fallback.
  const stored = player.raw.feet?.preferredFoot;
  if (stored === "left" || stored === "right") return stored;
  const savedPosition = String(player.raw.savedPosition ?? player.role).toUpperCase();
  if (/^(L|LCB|LWB)/.test(savedPosition)) return "left";
  if (/^(R|RCB|RWB)/.test(savedPosition)) return "right";
  return player.playerId % 2 === 0 ? "left" : "right";
}

export function createSkillContext(
  actor: InternalLineupPlayer,
  defender: InternalLineupPlayer,
  keeper: InternalLineupPlayer,
  random: () => number,
) {
  return {
    actorFinish: actor.raw.stats.finish,
    actorDribbling: actor.raw.stats.dribbling,
    actorSpeed: actor.raw.stats.speed,
    keeperReflex: keeper.raw.stats.gkReflex,
    keeperDiving: keeper.raw.stats.gkDiving,
    keeperReach: keeper.raw.stats.gkReach,
    defenderTackle: defender.raw.stats.tackle,
    attackScore: actor.raw.stats.finish + actor.raw.stats.dribbling,
    defenseScore: defender.raw.stats.tackle + keeper.raw.stats.gkKeeping,
    actorAcceleration: actor.raw.stats.acceleration,
    actorBalance: actor.raw.stats.balance,
    defenderAcceleration: defender.raw.stats.acceleration,
    defenderBalance: defender.raw.stats.balance,
    defenderSpeed: defender.raw.stats.speed,
    random,
  };
}

export function normalizeSkillCharges(
  skills: EPlayerSkill[],
  charges: Array<{ skill: EPlayerSkill; charge: number }> | undefined,
) {
  const chargeMap = new Map(
    (charges ?? []).map((item) => [Number(item.skill) as EPlayerSkill, Number(item.charge ?? 0)]),
  );

  return skills.map((skill) => ({
    skill,
    // logic.md 8.2 SK4: below zero is the cooldown after a use.
    charge: clamp(chargeMap.get(skill) ?? 0, -SKILL_CHARGE_RULES.cooldownCharge, 100),
  }));
}

export function addSkillCharge(player: InternalLineupPlayer, skill: EPlayerSkill, amount: number) {
  if (!player.raw.skills.includes(skill)) {
    return;
  }

  const charges = normalizeSkillCharges(player.raw.skills, player.skillCharges);
  const current = charges.find((item) => item.skill === skill);
  if (!current) {
    charges.push({ skill, charge: clamp(amount, 0, 100) });
  } else {
    current.charge = clamp(
      Math.round((current.charge + amount) * 100) / 100,
      -SKILL_CHARGE_RULES.cooldownCharge,
      100,
    );
  }
  player.skillCharges = charges;
}

/**
 * logic.md 8.2 SK2 / SK3: every frame the bar fills with the time the last
 * frame lasted, plus what the holder did in it for his kind of skill.
 */
export function addTickSkillCharge(lineups: InternalLineupPlayer[], latestTick: MatchSnapshot | null) {
  const rules = SKILL_CHARGE_RULES;
  const seconds = clamp(
    Number(latestTick?.durationMs ?? SIM_TICK_MS) / 1000,
    0,
    rules.maxFrameSeconds,
  );
  const inPlay = !latestTick || (latestTick.matchStep ?? "play") === "play";
  const ownerId = latestTick?.ball.ownerPlayerId ?? null;
  const owner =
    ownerId != null ? (lineups.find((player) => player.userPlayerId === ownerId) ?? null) : null;
  const ball = latestTick ? { x: latestTick.ball.x, y: latestTick.ball.y } : null;
  const positions = new Map(
    [...(latestTick?.homePlayers ?? []), ...(latestTick?.awayPlayers ?? [])].map((player) => [
      player.userPlayerId,
      { x: player.x, y: player.y },
    ]),
  );
  lineups.forEach((player) => {
    if (!player.raw.skills.length) return;
    const shootMultiplier = getClampedPlayerAiTendency(
      player,
      "shootSkillChargeMultiplier",
      1,
      0.6,
      2,
    );
    const dribbleMultiplier = getClampedPlayerAiTendency(
      player,
      "dribbleSkillChargeMultiplier",
      1,
      0.6,
      2,
    );
    for (const skill of player.raw.skills) {
      const multiplier = SHOT_SKILLS.has(skill)
        ? shootMultiplier
        : DRIBBLE_SKILLS.has(skill)
          ? dribbleMultiplier
          : 1;
      const passive = (rules.passivePerSecond[skill] ?? 1) * seconds * multiplier;
      const involvement =
        inPlay && ball ? getSkillInvolvementCharge(player, skill, owner, ball, positions) : 0;
      addSkillCharge(player, skill, passive + involvement);
    }
  });
}

/** logic.md 8.2 SK3: what a frame of doing the skill's job adds to its bar. */
function getSkillInvolvementCharge(
  player: InternalLineupPlayer,
  skill: EPlayerSkill,
  owner: InternalLineupPlayer | null,
  ball: TrajectoryPoint,
  positions: Map<number, TrajectoryPoint>,
): number {
  const rules = SKILL_CHARGE_RULES;
  const involvement = rules.involvement;
  if (owner?.userPlayerId === player.userPlayerId) {
    const goalMeters = distanceToAttackingGoal(player.side, ball);
    if (SHOT_SKILLS.has(skill)) {
      return goalMeters <= rules.finalThirdMeters ? involvement.shotOnBallFinalThird : 0;
    }
    if (DRIBBLE_SKILLS.has(skill)) return involvement.dribbleOnBall;
    if (skill === EPlayerSkill.EAGLE_EYE) {
      return goalMeters <= rules.attackingHalfMeters ? involvement.eagleOnBallAttackingHalf : 0;
    }
    if (skill === EPlayerSkill.ARC_CROSS) {
      return goalMeters <= rules.attackingHalfMeters && Math.abs(ball.x - 50) >= rules.wideUnits
        ? involvement.arcOnBallWide
        : 0;
    }
    return 0;
  }
  if (!owner || owner.side === player.side) return 0;
  if (skill === EPlayerSkill.TANK_TACKLE) {
    const at = positions.get(player.userPlayerId);
    return at && distance(at, ball) <= rules.nearCarrierUnits ? involvement.tankNearCarrier : 0;
  }
  if (skill === EPlayerSkill.IRON_GRIP) {
    return distanceToAttackingGoal(owner.side, ball) <= rules.ownThirdMeters
      ? involvement.ironGripDanger
      : 0;
  }
  return 0;
}

export function consumeSkillCharge(player: InternalLineupPlayer, skill: EPlayerSkill | null) {
  if (!skill) {
    return;
  }

  // logic.md 8.2 SK4: a short cooldown before the bar fills again.
  player.skillCharges = normalizeSkillCharges(player.raw.skills, player.skillCharges).map((item) =>
    item.skill === skill ? { ...item, charge: -SKILL_CHARGE_RULES.cooldownCharge } : item,
  );
}

export function resetUsedSkillChargeForSnapshot(
  lineups: InternalLineupPlayer[],
  userPlayerId: number,
  skill: EPlayerSkill | null,
) {
  if (!skill) {
    return;
  }

  const player = lineups.find((item) => item.userPlayerId === userPlayerId);
  if (player) {
    consumeSkillCharge(player, skill);
  }
}

/** Every skill check goes through the single gate in match-skills.util (plan.md 1.2). */
export function getChargedSkill(
  player: InternalLineupPlayer,
  phase: "shoot" | "dribble" | "tackle" | "build_up" | "save" | "cross",
) {
  return tryActivateSkill({
    skills: player.raw.skills,
    charges: normalizeSkillCharges(player.raw.skills, player.skillCharges),
    role: player.role,
    phase,
  });
}
