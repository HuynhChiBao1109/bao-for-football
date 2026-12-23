/**
 * Formations, lineup selection, send-offs, kickoff shape and team tactics for the engine.
 * Split out of match-simulation.util.ts (plan.md Phase 4.2); that file re-exports the public names.
 */
import { DEFAULT_PLAYER_AI_PROFILE } from "src/modules/player/player-ai.types";
import { ETeamFormation } from "src/modules/team/enums/team-formation.enum";
import {
  normalizeTeamTactics,
  type TeamMentality,
  type TeamPlayStyle,
  type TeamTactics,
} from "src/modules/team/team-tactics";
import { COACH_STYLE_TUNING } from "./match-play-style.util";
import {
  assignKickoffMarkTargets,
  getLineupInstructionFields,
} from "./match-player-instruction.util";
import {
  applyPlayerStyleTendencies,
  getSecondStrikerAnchorShift,
  resolveActivePlayerStyle,
} from "./match-player-style.util";
import { TrajectoryPoint } from "./match-skills.util";
import { advanceTackleState } from "./match-tackle.util";
import type { AttackingTactics } from "./match-attacking-ai.util";
import type { DefensiveTactics } from "./match-defensive-ai.util";
import type {
  Side,
  SimulationRosterPlayer,
  SimulationTeamInput,
  MatchRenderPlayer,
  MatchKickoffLineups,
  FormationSlot,
  InternalLineupPlayer,
} from "./match-types";
import { distance, normalizeRole, clamp } from "./match-geometry.util";
import { normalizeSkillCharges } from "./match-player.util";

export const FORMATION_LAYOUTS: Record<number, FormationSlot[]> = {
  [ETeamFormation.F433]: [
    { slotId: "gk", role: "GK", label: "GK", x: 50, y: 92 },
    { slotId: "lb", role: "LB", label: "LB", x: 18, y: 77 },
    { slotId: "lcb", role: "CB", label: "CB", x: 38, y: 79 },
    { slotId: "rcb", role: "CB", label: "CB", x: 62, y: 79 },
    { slotId: "rb", role: "RB", label: "RB", x: 82, y: 77 },
    { slotId: "lcm", role: "LCM", label: "CM", x: 31, y: 57 },
    { slotId: "cm", role: "CM", label: "CM", x: 50, y: 53 },
    { slotId: "rcm", role: "RCM", label: "CM", x: 69, y: 57 },
    { slotId: "lw", role: "LW", label: "LW", x: 20, y: 30 },
    { slotId: "st", role: "ST", label: "ST", x: 50, y: 22 },
    { slotId: "rw", role: "RW", label: "RW", x: 80, y: 30 },
  ],
  [ETeamFormation.F442]: [
    { slotId: "gk", role: "GK", label: "GK", x: 50, y: 92 },
    { slotId: "lb", role: "LB", label: "LB", x: 18, y: 77 },
    { slotId: "lcb", role: "CB", label: "CB", x: 38, y: 79 },
    { slotId: "rcb", role: "CB", label: "CB", x: 62, y: 79 },
    { slotId: "rb", role: "RB", label: "RB", x: 82, y: 77 },
    { slotId: "lm", role: "LM", label: "LM", x: 18, y: 56 },
    { slotId: "lcm", role: "LCM", label: "CM", x: 40, y: 58 },
    { slotId: "rcm", role: "RCM", label: "CM", x: 60, y: 58 },
    { slotId: "rm", role: "RM", label: "RM", x: 82, y: 56 },
    { slotId: "st", role: "LST", label: "ST", x: 42, y: 25 },
    { slotId: "st2", role: "RST", label: "ST", x: 58, y: 25 },
  ],
  [ETeamFormation.F352]: [
    { slotId: "gk", role: "GK", label: "GK", x: 50, y: 92 },
    { slotId: "lcb", role: "CB", label: "CB", x: 28, y: 78 },
    { slotId: "cb", role: "CB", label: "CB", x: 50, y: 80 },
    { slotId: "rcb", role: "CB", label: "CB", x: 72, y: 78 },
    { slotId: "lm", role: "LM", label: "LM", x: 14, y: 56 },
    { slotId: "lcm", role: "LCM", label: "CM", x: 34, y: 58 },
    { slotId: "cm", role: "CM", label: "CM", x: 50, y: 53 },
    { slotId: "rcm", role: "RCM", label: "CM", x: 66, y: 58 },
    { slotId: "rm", role: "RM", label: "RM", x: 86, y: 56 },
    { slotId: "st", role: "LST", label: "ST", x: 42, y: 24 },
    { slotId: "st2", role: "RST", label: "ST", x: 58, y: 24 },
  ],
  [ETeamFormation.F343]: [
    { slotId: "gk", role: "GK", label: "GK", x: 50, y: 92 },
    { slotId: "lcb", role: "CB", label: "CB", x: 28, y: 78 },
    { slotId: "cb", role: "CB", label: "CB", x: 50, y: 80 },
    { slotId: "rcb", role: "CB", label: "CB", x: 72, y: 78 },
    { slotId: "lm", role: "LM", label: "LM", x: 17, y: 56 },
    { slotId: "lcm", role: "LCM", label: "CM", x: 40, y: 58 },
    { slotId: "rcm", role: "RCM", label: "CM", x: 60, y: 58 },
    { slotId: "rm", role: "RM", label: "RM", x: 83, y: 56 },
    { slotId: "lw", role: "LW", label: "LW", x: 20, y: 28 },
    { slotId: "st", role: "ST", label: "ST", x: 50, y: 22 },
    { slotId: "rw", role: "RW", label: "RW", x: 80, y: 28 },
  ],
  [ETeamFormation.F451]: [
    { slotId: "gk", role: "GK", label: "GK", x: 50, y: 92 },
    { slotId: "lb", role: "LB", label: "LB", x: 17, y: 76 },
    { slotId: "lcb", role: "CB", label: "CB", x: 38, y: 78 },
    { slotId: "rcb", role: "CB", label: "CB", x: 62, y: 78 },
    { slotId: "rb", role: "RB", label: "RB", x: 83, y: 76 },
    { slotId: "lm", role: "LM", label: "LM", x: 15, y: 48 },
    { slotId: "lcm", role: "LCM", label: "CM", x: 33, y: 57 },
    { slotId: "cm", role: "CM", label: "CM", x: 50, y: 53 },
    { slotId: "rcm", role: "RCM", label: "CM", x: 67, y: 57 },
    { slotId: "rm", role: "RM", label: "RM", x: 85, y: 48 },
    { slotId: "st", role: "ST", label: "ST", x: 50, y: 23 },
  ],
  [ETeamFormation.F541]: [
    { slotId: "gk", role: "GK", label: "GK", x: 50, y: 92 },
    { slotId: "lb", role: "LB", label: "LB", x: 10, y: 69 },
    { slotId: "lcb", role: "CB", label: "CB", x: 30, y: 79 },
    { slotId: "cb", role: "CB", label: "CB", x: 50, y: 81 },
    { slotId: "rcb", role: "CB", label: "CB", x: 70, y: 79 },
    { slotId: "rb", role: "RB", label: "RB", x: 90, y: 69 },
    { slotId: "lm", role: "LM", label: "LM", x: 17, y: 50 },
    { slotId: "lcm", role: "LCM", label: "CM", x: 40, y: 57 },
    { slotId: "rcm", role: "RCM", label: "CM", x: 60, y: 57 },
    { slotId: "rm", role: "RM", label: "RM", x: 83, y: 50 },
    { slotId: "st", role: "ST", label: "ST", x: 50, y: 22 },
  ],
};

export const SLOT_POSITION_MAP: Record<string, string[]> = {
  GK: ["GK"],
  LB: ["LB"],
  RB: ["RB"],
  CB: ["CB"],
  LCM: ["CM", "CDM", "CAM"],
  CM: ["CM", "CDM", "CAM"],
  RCM: ["CM", "CDM", "CAM"],
  LM: ["LM", "LW"],
  RM: ["RM", "RW"],
  LW: ["LW", "LM", "ST"],
  RW: ["RW", "RM", "ST"],
  ST: ["ST", "SS", "CAM"],
  LST: ["ST", "SS", "CAM"],
  RST: ["ST", "SS", "CAM"],
};

export function prepareMatchKickoffLineups(
  homeTeam: SimulationTeamInput,
  awayTeam: SimulationTeamInput,
): MatchKickoffLineups {
  const homeLineup = selectLineup(homeTeam, "home");
  const awayLineup = selectLineup(awayTeam, "away");
  // logic.md 7.8 MM1: each man-marking order becomes one opponent, now that both XIs exist.
  assignKickoffMarkTargets(homeLineup, awayLineup);
  assignKickoffMarkTargets(awayLineup, homeLineup);

  applyKickoffShape(homeLineup, awayLineup);
  applyHomeKickoffPair(homeLineup);

  return {
    homeLineup: stripInternalLineup(homeLineup),
    awayLineup: stripInternalLineup(awayLineup),
  };
}

/**
 * Removes red-carded players and patches the shape (plan.md 1.1):
 * - keeper sent off: the centre back nearest the goal takes the gloves, and a
 *   midfielder drops into his place;
 * - defender sent off: the nearest DM / CM drops into the back line;
 * - midfielder or forward sent off: the team plays one short in that line.
 */
export function applySendOffs<T extends InternalLineupPlayer>(lineup: T[]): T[] {
  const sentOff = lineup.filter((player) => player.card === "red");
  if (!sentOff.length) return lineup;
  const active = lineup.filter((player) => player.card !== "red");
  sentOff.forEach((player) => fillVacatedSlot(active, player));
  return active;
}

function fillVacatedSlot(active: InternalLineupPlayer[], removed: InternalLineupPlayer) {
  const role = normalizeRole(removed.role);
  const nearestTo = (candidates: InternalLineupPlayer[]) =>
    [...candidates].sort(
      (left, right) =>
        distance(left.anchors, removed.anchors) - distance(right.anchors, removed.anchors) ||
        left.userPlayerId - right.userPlayerId,
    )[0] ?? null;

  if (role === "GK") {
    const stand =
      nearestTo(active.filter((player) => normalizeRole(player.role) === "CB")) ??
      nearestTo(active.filter((player) => normalizeRole(player.role) !== "GK"));
    if (!stand) return;
    const vacated = { ...stand, anchors: { ...stand.anchors } };
    takeOverSlot(stand, removed);
    fillVacatedSlot(active, vacated);
    return;
  }
  if (role === "CB" || role === "FB") {
    const filler = nearestTo(
      active.filter((player) => ["DM", "CM"].includes(normalizeRole(player.role))),
    );
    if (filler) takeOverSlot(filler, removed);
  }
}

function takeOverSlot(player: InternalLineupPlayer, slotOwner: InternalLineupPlayer) {
  player.role = slotOwner.role;
  player.displayRole = slotOwner.displayRole;
  player.anchors = { ...slotOwner.anchors };
  player.homeX = slotOwner.anchors.x;
  player.homeY = slotOwner.anchors.y;
}

export function toInternalLineupPlayer(player: MatchRenderPlayer): InternalLineupPlayer {
  const skills = Array.isArray(player.skills) ? player.skills : [];
  return {
    ...player,
    skills,
    skillCharges: normalizeSkillCharges(skills, player.skillCharges),
    anchors: {
      x: Number(player.homeX ?? player.x ?? 50),
      y: Number(player.homeY ?? player.y ?? 50),
    },
    raw: {
      userPlayerId: player.userPlayerId,
      playerId: player.playerId,
      teamId: player.teamId,
      name: player.name,
      slug: player.slug,
      aiProfile: player.aiProfile ?? DEFAULT_PLAYER_AI_PROFILE,
      savedSlotId: null,
      savedPosition: null,
      savedX: null,
      savedY: null,
      positions: [{ position: player.displayRole || player.role, effect: 1 }],
      skills,
      skillSlugs: player.skillSlugs,
      stats: player.stats ?? {
        lowPass: 70,
        loftedPass: 70,
        vision: 70,
        finish: 70,
        heading: 70,
        jumping: 70,
        kickingPower: 70,
        tackle: 70,
        balance: 70,
        dribbling: 70,
        acceleration: 70,
        speed: 70,
        stamina: Number(player.stamina ?? 70),
        gkKeeping: 70,
        gkReflex: 70,
        gkDiving: 70,
        gkReach: 70,
      },
      feet: player.feet,
    },
  };
}

/**
 * logic.md 25.24 K1–K4: the shape at a kickoff, as depths in metres from the
 * player's own goal line. The back line stands at the team's defensive-line
 * height; the other lines spread in formation order up to just behind halfway.
 */
export const KICKOFF_SHAPE_BALANCE = Object.freeze({
  keeperMeters: 5,
  /** Back line at defensiveLine 0... */
  backLineMeters: 26,
  /** ...plus this much at defensiveLine 1. */
  backLinePerDefensiveLine: 12,
  /** The most advanced players, just behind the halfway line (48.3 m). */
  frontMeters: 47,
  /** Nobody but the keeper inside his own box (16.5 m), however deep his slot. */
  minOutfieldMeters: 18,
  /** Formation depth (units from the own end) of a back-line slot and of the striker's. */
  backAnchorDepth: 21,
  frontAnchorDepth: 78,
});

/** K1–K4: where a player stands for a kickoff. */
export function getKickoffShapePosition(player: {
  side: Side;
  role: string;
  anchors: TrajectoryPoint;
  defensiveTactics?: { defensiveLine?: number } | null;
}): TrajectoryPoint {
  const balance = KICKOFF_SHAPE_BALANCE;
  const anchorDepth = player.side === "home" ? 100 - player.anchors.y : player.anchors.y;
  const line = clamp(player.defensiveTactics?.defensiveLine ?? 0.5, 0, 1);
  const backLine = balance.backLineMeters + balance.backLinePerDefensiveLine * line;
  const depthMeters =
    normalizeRole(player.role) === "GK"
      ? balance.keeperMeters
      : clamp(
          backLine +
            ((anchorDepth - balance.backAnchorDepth) /
              (balance.frontAnchorDepth - balance.backAnchorDepth)) *
              (balance.frontMeters - backLine),
          balance.minOutfieldMeters,
          balance.frontMeters,
        );
  const depthUnits = depthMeters / 1.05;
  return {
    x: player.anchors.x,
    y: player.side === "home" ? 96 - depthUnits : 4 + depthUnits,
  };
}

function applyKickoffShape(homeLineup: InternalLineupPlayer[], awayLineup: InternalLineupPlayer[]) {
  [...homeLineup, ...awayLineup].forEach((player) => {
    const next = getKickoffShapePosition(player);
    player.x = next.x;
    player.y = next.y;
  });
}

export function resetLineupsToOwnHalf(
  homeLineup: InternalLineupPlayer[],
  awayLineup: InternalLineupPlayer[],
) {
  homeLineup.forEach((player) => resetPlayerToOwnHalf(player));
  awayLineup.forEach((player) => resetPlayerToOwnHalf(player));
}

function resetPlayerToOwnHalf(player: InternalLineupPlayer) {
  // logic.md 25.24: second half and kickoffs after a goal use the same shape.
  const next = getKickoffShapePosition(player);
  player.x = next.x;
  player.y = next.y;
}

export function applyHomeKickoffPair(homeLineup: InternalLineupPlayer[]) {
  const { kickoff: homeKickoff, partner: homeKickoffPartner } = selectKickoffPair(
    homeLineup,
    "home",
  );

  homeKickoff.x = 50;
  homeKickoff.y = 51;
  homeKickoffPartner.x = 54;
  homeKickoffPartner.y = 54;

  return {
    homeKickoff,
    homeKickoffPartner,
    kickoff: homeKickoff,
    partner: homeKickoffPartner,
  };
}

export function applyAwayKickoffPair(awayLineup: InternalLineupPlayer[]) {
  const { kickoff: awayKickoff, partner: awayKickoffPartner } = selectKickoffPair(
    awayLineup,
    "away",
  );

  awayKickoff.x = 50;
  awayKickoff.y = 49;
  awayKickoffPartner.x = 46;
  awayKickoffPartner.y = 46;

  return {
    awayKickoff,
    awayKickoffPartner,
    kickoff: awayKickoff,
    partner: awayKickoffPartner,
  };
}

export function selectKickoffPair(lineup: InternalLineupPlayer[], side: Side) {
  const candidates = lineup.filter((player) => !isGoalkeeperRole(player.role));
  const sorted = (candidates.length ? candidates : lineup).sort(
    (left, right) =>
      getKickoffRolePriority(left.role) - getKickoffRolePriority(right.role) ||
      distance(left.anchors, getKickoffSpot(side)) - distance(right.anchors, getKickoffSpot(side)),
  );
  const kickoff = sorted[0] ?? lineup[0];
  const partner =
    sorted.find(
      (player) =>
        player.userPlayerId !== kickoff.userPlayerId && getKickoffRolePriority(player.role) <= 30,
    ) ??
    sorted.find((player) => player.userPlayerId !== kickoff.userPlayerId) ??
    kickoff;

  return { kickoff, partner };
}

function getKickoffRolePriority(role: string) {
  const upperRole = role.toUpperCase();
  if (upperRole === "GK") return 999;
  if (upperRole === "ST" || upperRole === "CF" || upperRole === "SS") return 0;
  if (upperRole === "CAM") return 8;
  if (upperRole === "CM" || upperRole === "CDM" || upperRole === "DM") return 12;
  if (upperRole === "LM" || upperRole === "RM" || upperRole === "LW" || upperRole === "RW") {
    return 18;
  }
  if (upperRole === "LB" || upperRole === "RB" || upperRole.includes("WB")) return 32;
  if (upperRole.includes("CB")) return 45;
  return 24;
}

function isGoalkeeperRole(role: string) {
  return role.toUpperCase() === "GK";
}

function getKickoffSpot(side: Side) {
  return side === "home" ? { x: 50, y: 51 } : { x: 50, y: 49 };
}

function stripInternalLineup(lineup: InternalLineupPlayer[]): MatchRenderPlayer[] {
  return lineup.map(({ anchors: _a, raw: _r, ...player }) => ({
    ...player,
    hasBall: false,
    activeSkill: null,
  }));
}

function selectLineup(team: SimulationTeamInput, side: Side): InternalLineupPlayer[] {
  const formation =
    FORMATION_LAYOUTS[team.formation ?? ETeamFormation.F433] ??
    FORMATION_LAYOUTS[ETeamFormation.F433];
  const pool = [...team.players];
  // logic.md 6.5 S4: never two versions of one footballer on the pitch, even if an
  // old saved lineup has both: the first saved keeps his place, the slot of the
  // other is filled from the rest of the squad.
  const pickedIdentities = new Set<string>();
  const identityOf = (player: SimulationRosterPlayer) => player.identityKey || null;
  const isAvailable = (player: SimulationRosterPlayer) => {
    const identity = identityOf(player);
    return !identity || !pickedIdentities.has(identity);
  };
  return formation.map((slot, index) => {
    const savedSlotIndex = pool.findIndex(
      (player) => player.savedSlotId === slot.slotId && isAvailable(player),
    );
    const bestIndex =
      savedSlotIndex >= 0
        ? savedSlotIndex
        : pool.reduce(
            (best, player, playerIndex) => {
              if (!isAvailable(player)) return best;
              const score = playerFitScore(player, slot);
              return score > best.score ? { index: playerIndex, score } : best;
            },
            { index: 0, score: Number.NEGATIVE_INFINITY },
          ).index;
    const picked = pool.splice(bestIndex, 1)[0] ?? team.players[index];
    const pickedIdentity = identityOf(picked);
    if (pickedIdentity) pickedIdentities.add(pickedIdentity);
    const savedX =
      picked.savedX !== null && Number.isFinite(Number(picked.savedX))
        ? clamp(Number(picked.savedX), 4, 96)
        : slot.x;
    const savedY =
      picked.savedY !== null && Number.isFinite(Number(picked.savedY))
        ? clamp(Number(picked.savedY), 4, 96)
        : slot.y;
    const savedRole = String(picked.savedPosition || "")
      .trim()
      .toUpperCase();
    // logic.md 5.10 ST7: a second striker on the slot's spot stands a little deeper.
    const slotY =
      savedY + (picked.savedY == null ? getSecondStrikerAnchorShift(savedRole) : 0);
    const anchors = side === "home" ? { x: savedX, y: slotY } : { x: savedX, y: 100 - slotY };
    // logic.md 5.10 ST3 / PB1: the slot decides whether his style works; when it
    // does, it shapes his AI profile. Without one the player is untouched.
    const activeStyle = picked.playStyle
      ? resolveActivePlayerStyle({
          playStyle: picked.playStyle,
          position: savedRole || slot.role,
          stats: picked.stats,
        })
      : null;
    const styledProfile = applyPlayerStyleTendencies(picked.aiProfile, activeStyle);
    // logic.md 7.8 PI8 / PI7 / PI5: the coach's instructions for him that work at
    // this slot go on top of the style. Without any he is built as before (PI1).
    const storedInstructions = team.playerInstructions?.[String(picked.userPlayerId)];
    const instructed = storedInstructions
      ? getLineupInstructionFields(styledProfile, storedInstructions, savedRole || slot.role)
      : null;
    const aiProfile = instructed ? instructed.aiProfile : styledProfile;
    const raw = activeStyle || instructed ? { ...picked, aiProfile } : picked;
    return {
      userPlayerId: picked.userPlayerId,
      playerId: picked.playerId,
      teamId: team.id,
      side,
      role: savedRole || slot.role,
      displayRole: savedRole || slot.label,
      name: picked.name,
      shortName: shortenName(picked.name),
      slug: picked.slug,
      aiProfile,
      stats: picked.stats,
      feet: picked.feet,
      ...(activeStyle
        ? { playStyle: activeStyle.style, playStyleStrength: activeStyle.strength }
        : {}),
      ...(instructed
        ? { instructions: instructed.instructions, aiProfileBase: instructed.aiProfileBase }
        : {}),
      teamTactics: getSimulationTeamAttackingTactics(team),
      defensiveTactics: getSimulationTeamDefensiveTactics(team),
      skills: picked.skills,
      skillSlugs: picked.skillSlugs,
      skillCharges: normalizeSkillCharges(picked.skills, undefined),
      x: anchors.x,
      y: anchors.y,
      homeX: anchors.x,
      homeY: anchors.y,
      stamina: picked.stats.stamina,
      card: null,
      tackleState: advanceTackleState(null, 0),
      activeSkill: null,
      hasBall: false,
      anchors,
      raw,
    };
  });
}

export function getSimulationTeamAttackingTactics(
  team: Omit<SimulationTeamInput, "id" | "name" | "formation" | "players">,
): AttackingTactics {
  const configured = normalizeTeamTactics(team);
  // logic.md 7.7 PS3–PS4: a coach's style replaces the two style selects and
  // shifts the sliders; without one everything below is as before.
  const style = configured.playStyle ? COACH_STYLE_TUNING[configured.playStyle] : null;
  const pass = clamp(Number(style ? style.passRatio : (team.passRatio ?? 50)) / 100, 0, 1);
  const shot = clamp(Number(team.shotRatio ?? 50) / 100, 0, 1);
  const pressure = clamp(Number(team.pressure ?? 50) / 100, 0, 1);
  const mentality = getMentalityAttackBias(configured.mentality);
  const width = style
    ? clamp(levelToRatio(configured.attackingWidth, 10) + style.attack.width, 0, 1)
    : levelToRatio(configured.attackingWidth, 10);
  const playersInBox = style
    ? clamp(levelToRatio(configured.playersInBox, 10) + style.attack.box, 0, 1)
    : levelToRatio(configured.playersInBox, 10);
  const buildUpProfile = style ? style.buildUp : getPlayStyleProfile(configured.buildUpPlay);
  const chanceProfile = style ? style.chance : getPlayStyleProfile(configured.chanceCreation);

  return {
    risk: clamp(
      0.38 + mentality * 0.26 + chanceProfile.risk * 0.2 + playersInBox * 0.12 + shot * 0.08,
      0,
      1,
    ),
    tempo: clamp(
      0.4 + mentality * 0.18 + buildUpProfile.tempo * 0.28 + pressure * 0.08,
      0,
      1,
    ),
    directness: clamp(
      0.32 + buildUpProfile.directness * 0.38 + chanceProfile.directness * 0.2 + (1 - pass) * 0.1,
      0,
      1,
    ),
    compactness: clamp(
      0.74 - width * 0.4 + buildUpProfile.compactness * 0.22 + pass * 0.08,
      0,
      1,
    ),
    shootingPriority: clamp(
      0.32 + chanceProfile.shooting * 0.28 + playersInBox * 0.18 + mentality * 0.16 + shot * 0.08,
      0,
      1,
    ),
    dribbleFrequency: clamp(
      0.34 + chanceProfile.dribbling * 0.3 + mentality * 0.12 + (1 - pass) * 0.08,
      0,
      1,
    ),
    carryDirectness: clamp(
      0.34 + buildUpProfile.directness * 0.3 + chanceProfile.directness * 0.24 + mentality * 0.12,
      0,
      1,
    ),
    riskTolerance: clamp(
      0.36 + mentality * 0.3 + chanceProfile.risk * 0.22 + playersInBox * 0.08,
      0,
      1,
    ),
    width,
    playersInBox,
    cornerCommitment: levelToRatio(configured.corners, 5),
    freeKickCommitment: levelToRatio(configured.freeKicks, 5),
    buildUpStyle: configured.buildUpPlay,
    chanceCreationStyle: configured.chanceCreation,
    // Only when set: a null style adds no key, so old snapshots hash the same.
    ...(configured.playStyle ? { playStyle: configured.playStyle } : {}),
  };
}

export function getSimulationTeamDefensiveTactics(
  team: Omit<SimulationTeamInput, "id" | "name" | "formation" | "players">,
): DefensiveTactics {
  const configured = normalizeTeamTactics(team);
  const mentality = getMentalityAttackBias(configured.mentality);
  const width = levelToRatio(configured.defensiveWidth, 10);
  const depth = levelToRatio(configured.defensiveDepth, 10);
  const counterAttack = configured.buildUpPlay === "counter_attack" ? 1 : 0;
  const highLine = configured.mentality === "high_line" ? 1 : 0;

  const tactics: DefensiveTactics = {
    defensiveLine: clamp(0.14 + depth * 0.65 + mentality * 0.12 + highLine * 0.2, 0, 1),
    pressingIntensity: clamp(0.22 + depth * 0.48 + mentality * 0.22 + highLine * 0.12, 0, 1),
    compactness: clamp(0.84 - width * 0.46 - mentality * 0.06, 0, 1),
    markingStyle: depth >= 0.75 ? "man" : depth <= 0.3 ? "zonal" : "hybrid",
    riskTolerance: clamp(0.26 + depth * 0.38 + mentality * 0.28 + highLine * 0.08, 0, 1),
    counterPress: clamp(0.2 + depth * 0.42 + mentality * 0.28 - counterAttack * 0.18, 0, 1),
  };
  if (!configured.playStyle) return tactics;
  // logic.md 7.7 PS4 / PS9: the style's defensive biases; the build-up select
  // no longer applies, so its counter-attack discount is taken back out.
  const bias = COACH_STYLE_TUNING[configured.playStyle].defence;
  return {
    ...tactics,
    defensiveLine: clamp(tactics.defensiveLine + bias.line, 0, 1),
    pressingIntensity: clamp(tactics.pressingIntensity + bias.press, 0, 1),
    compactness: clamp(tactics.compactness + bias.compactness, 0, 1),
    counterPress: clamp(
      0.2 + depth * 0.42 + mentality * 0.28 + bias.counterPress,
      0,
      1,
    ),
  };
}

export function applyTeamTacticsToLineup(
  lineup: MatchRenderPlayer[],
  tactics: TeamTactics,
): MatchRenderPlayer[] {
  const legacy = getMovementRatiosFromConfiguredTactics(tactics);
  const simulationInput = { ...legacy, ...tactics };
  const teamTactics = getSimulationTeamAttackingTactics(simulationInput);
  const defensiveTactics = getSimulationTeamDefensiveTactics(simulationInput);

  return lineup.map((player) => ({
    ...player,
    teamTactics: { ...teamTactics },
    defensiveTactics: { ...defensiveTactics },
  }));
}

function levelToRatio(level: number, max: number) {
  return clamp((Number(level) - 1) / Math.max(1, max - 1), 0, 1);
}

function getMentalityAttackBias(mentality: TeamMentality) {
  const values: Record<TeamMentality, number> = {
    park_the_bus: -1,
    ultra_defensive: -0.72,
    defensive: -0.38,
    balanced: 0,
    attacking: 0.38,
    ultra_attacking: 0.72,
    high_line: 0.9,
  };
  return values[mentality];
}

function getPlayStyleProfile(style: TeamPlayStyle) {
  const profiles: Record<
    TeamPlayStyle,
    { directness: number; tempo: number; compactness: number; risk: number; shooting: number; dribbling: number }
  > = {
    long_ball: { directness: 1, tempo: 0.68, compactness: 0.24, risk: 0.64, shooting: 0.58, dribbling: 0.28 },
    short_passing: { directness: 0.08, tempo: 0.42, compactness: 0.92, risk: 0.24, shooting: 0.34, dribbling: 0.52 },
    balanced: { directness: 0.5, tempo: 0.5, compactness: 0.5, risk: 0.5, shooting: 0.5, dribbling: 0.5 },
    counter_attack: { directness: 0.9, tempo: 1, compactness: 0.36, risk: 0.78, shooting: 0.72, dribbling: 0.7 },
  };
  return profiles[style];
}

function getMovementRatiosFromConfiguredTactics(tactics: TeamTactics) {
  const buildUpPass: Record<TeamPlayStyle, number> = {
    long_ball: 34,
    short_passing: 72,
    balanced: 50,
    counter_attack: 38,
  };
  return {
    passRatio: buildUpPass[tactics.buildUpPlay],
    shotRatio: 30 + tactics.playersInBox * 5,
    pressure: 15 + tactics.defensiveDepth * 7,
  };
}

export function getSimulationTeamDefensiveTacticsFromPlayers(
  players: InternalLineupPlayer[],
): DefensiveTactics {
  return (
    players.find((player) => player.defensiveTactics)?.defensiveTactics ?? {
      defensiveLine: 0.5,
      pressingIntensity: 0.5,
      compactness: 0.58,
      markingStyle: "hybrid",
      riskTolerance: 0.45,
      counterPress: 0.5,
    }
  );
}

export function getMovementTeamTactics(players: InternalLineupPlayer[]) {
  const attacking = players.find((player) => player.teamTactics)?.teamTactics;
  const defending = getSimulationTeamDefensiveTacticsFromPlayers(players);
  return {
    pressure: defending.pressingIntensity * 100,
    passRatio: (attacking?.compactness ?? 0.5) * 100,
    shotRatio: (attacking?.shootingPriority ?? 0.5) * 100,
  };
}

function playerFitScore(player: SimulationRosterPlayer, slot: FormationSlot): number {
  const preferred = SLOT_POSITION_MAP[slot.role] ?? [slot.label];
  const positionScore = player.positions.reduce((best, item) => {
    const position = String(item.position || "").toUpperCase();
    // Players saved before the rename still carry AM (same position as CAM).
    const normalized = position === "AM" ? "CAM" : position;
    return preferred.includes(normalized) ? Math.max(best, Number(item.effect ?? 0)) : best;
  }, 0);
  if (slot.role === "GK")
    return positionScore * 100 + player.stats.gkKeeping + player.stats.gkReflex;
  return (
    positionScore * 100 +
    player.stats.finish * 0.55 +
    player.stats.lowPass * 0.35 +
    player.stats.speed * 0.1
  );
}

export function shortenName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1) return name;
  return `${parts[0].slice(0, 1)}. ${parts[parts.length - 1]}`;
}
