/**
 * logic.md 7.8: what an individual instruction ("chỉ đạo cá nhân") does in a match.
 *
 * `active` is always the result of getActiveInstructions
 * (team/player-instructions): the groups that work at the player's lineup slot
 * (PI7). A player without instructions is never touched (PI1): every helper
 * returns its input (or the neutral number) and draws no random number, so
 * matches without instructions stay identical. Every effect is a tendency, a
 * weight or a cost on a mechanism that already exists (PI2): nothing is forced
 * and nothing is forbidden. The extra work of the tiring instructions fades
 * with stamina (PI6).
 *
 * Pure functions; the engine calls them (plan.md 40.3–40.5).
 */
import { DEFAULT_PLAYER_AI_PROFILE } from "../player/player-ai.types";
import type { PlayerAiProfile, PlayerAiTendencies } from "../player/player-ai.types";
import { computeOvr } from "../player/player-progress.util";
import { resolveAttackAwareness, resolveDefenseAwareness } from "../player/player-stats.util";
import { getActiveInstructions, resolveMarkTargets } from "../team/player-instructions";
import type {
  MarkCandidate,
  MarkingPlayer,
  PlayerInstructionGroupKey,
  PlayerInstructions,
} from "../team/player-instructions";
import type {
  DefensiveAiPlayer,
  DefensiveAssignment,
  DefensiveAttacker,
  DefensiveResponsibility,
  DefensiveSituation,
  DefensiveSlot,
} from "./match-defensive-ai.util";
import { PITCH, metersBetween } from "./match-pitch.util";
import { PLAYER_STYLE_BALANCE, playerStyleQuality } from "./match-player-style.util";
import { toMatchRole } from "./match-roles.util";
import type { MatchRenderPlayer } from "./match-types";

/** The instructions working at his slot, or nothing. */
export type ActiveInstructions = PlayerInstructions | null | undefined;

export type InstructionPoint = { x: number; y: number };

type TendencyKey = keyof PlayerAiTendencies;
type TendencyChange = {
  /** Multipliers (1 = unchanged). */
  mul?: Partial<Record<TendencyKey, number>>;
  /** Additions. */
  add?: Partial<Record<TendencyKey, number>>;
  /** "về 0": set to 0 after every multiplier and addition, so it wins over them. */
  zero?: readonly TendencyKey[];
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze((value as Record<string, unknown>)[key]);
  }
  return value;
}

/**
 * logic.md 7.8 table IT, the tendencies of the AI profile (5.6). `hard` /
 * `careful`, `tight` / `man` and `hold_shape` change no tendency: they work
 * through the other hooks below.
 */
export const PLAYER_INSTRUCTION_TENDENCIES: Readonly<
  Record<PlayerInstructionGroupKey, Readonly<Record<string, TendencyChange>>>
> = deepFreeze({
  defensiveSupport: {
    stay_forward: { mul: { defensiveWorkRate: 0.45 }, add: { stayForwardBias: 0.6 } },
    // The movement getter reads defensiveWorkRate up to 1.2 only; decisions read the full 1.35.
    come_back: { mul: { defensiveWorkRate: 1.35 }, zero: ["stayForwardBias"] },
  },
  marking: { tight: {}, man: {} },
  pressing: { press_more: { mul: { defensiveWorkRate: 1.15 } }, hold_shape: {} },
  tackling: { hard: {}, careful: {} },
  forwardRuns: {
    stay_back: {
      mul: { offBallRunBias: 0.6, defensiveWorkRate: 1.1 },
      zero: ["boxInfiltrationBias"],
    },
    get_forward: {
      mul: { offBallRunBias: 1.35, defensiveWorkRate: 0.9 },
      add: { boxInfiltrationBias: 0.2 },
    },
  },
  boxRuns: {
    into_box: { add: { boxInfiltrationBias: 0.5 } },
    edge: { zero: ["boxInfiltrationBias"] },
  },
  runType: {
    in_behind: { mul: { offBallRunBias: 1.35, comboBias: 0.9 } },
    come_short: { mul: { offBallRunBias: 0.8, comboBias: 1.25, passBias: 1.1 } },
  },
  width: {
    // × 0.6 is the floor of this tendency: a neutral winger lands on it exactly.
    stay_wide: { mul: { cutInsideBias: 0.6, crossBias: 1.2 } },
    cut_inside: { mul: { cutInsideBias: 1.4, crossBias: 0.8, shootBias: 1.08 } },
  },
  shooting: { more: { mul: { shootBias: 1.25 } }, less: { mul: { shootBias: 0.75 } } },
  dribbling: { more: { mul: { dribbleBias: 1.25 } }, less: { mul: { dribbleBias: 0.75 } } },
  passing: {
    safe: { mul: { passBias: 1.12 }, add: { riskTaking: -0.15 } },
    risky: { mul: { assistBias: 1.15, passBias: 0.95 }, add: { riskTaking: 0.15 } },
  },
  crossing: { more: { mul: { crossBias: 1.4 } }, less: { mul: { crossBias: 0.6 } } },
});

/**
 * PI5: the range each tendency is kept in after an instruction. It is the
 * widest range any engine reader clamps that tendency to
 * (getClampedPlayerAiTendency in match-decision / match-pass / match-shot-action,
 * the getters of match-movement), so clamping here never changes what a reader
 * gets; it only keeps the stored profile honest.
 */
export const PLAYER_INSTRUCTION_TENDENCY_RANGES: Readonly<
  Partial<Record<TendencyKey, readonly [number, number]>>
> = deepFreeze({
  defensiveWorkRate: [0.05, 1.8],
  stayForwardBias: [0, 1],
  passBias: [0.45, 1.4],
  shootBias: [0.65, 1.8],
  dribbleBias: [0.65, 1.75],
  riskTaking: [0, 1],
  offBallRunBias: [0.6, 2],
  boxInfiltrationBias: [0, 1],
  comboBias: [0.6, 1.8],
  assistBias: [0.4, 1.4],
  cutInsideBias: [0.6, 2],
  crossBias: [0.6, 2],
});

/** logic.md 7.8: every other number of tables IT, DS and MM (starting values, tuned when measured). */
export const PLAYER_INSTRUCTION_BALANCE = deepFreeze({
  // PI6: the extra work of a tiring instruction fades between these stamina values.
  effortEmptyStamina: 25,
  effortFullStamina: 45,

  /** Stamina drain multipliers (18), only in the phase the instruction works in. */
  staminaDrain: {
    stay_forward: 0.94,
    come_back: 1.08,
    tight: 1.03,
    man: 1.08,
    press_more: 1.06,
    hold_shape: 0.97,
    stay_back: 0.96,
    get_forward: 1.05,
  },

  // Pressing (11.1). The cost is in pitch units, like the Destroyer's (5.10 PB3).
  pressUnits: 2.4,
  /** `press_more`: second presser from this much further out than the engine's own radius (15). */
  secondPressExtraReach: 3,

  // Tackling (16.2 / 25.22): risk taken in the tackle only, and aggression.
  tackleRisk: 0.25,
  tackleAggression: 8,

  // Shape shifts (units, attack phase, the players applyAttackingWidth moves).
  stayBackDrop: 5,
  getForwardPush: 4,
  inBehindPush: 3,
  comeShortDrop: 7,
  /** `stay_wide`: a winger stands at least this far off the centre line. */
  stayWideOffCentre: 42,
  stayWideFullBack: 3,
  cutInsideInward: 6,

  // Runs into the box at a cross (7.6).
  intoBoxWeight: 1.6,
  /** `into_box` is never worth less than the base weight + this (a full back's base is near 0). */
  intoBoxMinGain: 0.3,
  edgeBoxWeight: 0.4,

  // DS: `stay_forward` / `come_back`.
  /** DS2 / DS3: with the ball this close he presses like anyone else. */
  stayForwardNearBall: 9,
  /** DS2: further away, his cost as presser / cover / interceptor. */
  stayForwardFarCost: 8,
  /** DS1: he leans this share of the way toward the ball's side of the pitch. */
  stayForwardBallShift: 0.12,
  /** DS1: never deeper than the halfway line (units from his own goal line). */
  stayForwardMinDepth: 46,
  /** DS6: a striker who comes back stands this far ahead of the midfield line. */
  comeBackStrikerAhead: 6,
  /** DS1: waiting up the pitch ranks like holding the shape does in the defensive AI (11.2). */
  stayForwardJobPriority: 0.5,

  // MM: `man`.
  /** MM4: goal side of the target at markDistance − markDistanceQuality × Qm. */
  markDistance: 2.6,
  markDistanceQuality: 1,
  /** MM4: a tired marker (PI6) stands up to this much further off. */
  markFatigueSlack: 1.5,
  /** MM5: seconds read ahead = markReadAhead × (base + awareness share × awareness). */
  markReadAhead: 0.55,
  markReadAheadBase: 0.35,
  markReadAheadAwareness: 0.65,
  /** MM7: how deep (units from the marker's own goal line) each line follows its target. */
  markLeashDepth: { defence: 58, midfield: 78, attack: 90 },
  /** MM7: a target who left the leash is picked up again only this far inside it. */
  markLeashHysteresis: 4,
  /** MM8: chance per decision tick to read the offside line (as 25.27 DA3). */
  markOffsideReadBase: 0.55,
  markOffsideReadAwareness: 0.4,
  /** MM6: the target has the ball: the marker's cost as primary presser drops by this. */
  markCarrierPressUnits: 6,
  /** MM9: leaving a target who is elsewhere to press the ball costs this. */
  markLeaveTargetUnits: 2,
  /** MM12: the second marker stands this far from the target, on the ball's side. */
  doubleMarkBallSide: 2.2,
  /** MM3: an order's job ranks like the primary presser's in the defensive AI (11.2). */
  markJobPriority: 1,
  /** MM5: a target running at the marker's goal this fast (units / s) is a run to go with (as 25.10 M15). */
  markRunSpeed: 3,
  /** MM5: with the target this close to the ball (m) keeping up with him is "on the ball" (25.36). */
  markInPlayMeters: 25,

  // `tight`: zonal marking as before, closer.
  tightTightness: 0.25,
  tightDistanceQuality: 0.8,
  /** The cost of being picked as the marker drops by this. */
  tightMarkerUnits: 1.5,
});

function neutralTendency(name: TendencyKey): number {
  // The optional tendencies (combo, assist, cut inside, cross) are neutral at 1.
  return Number(DEFAULT_PLAYER_AI_PROFILE.tendencies[name] ?? 1);
}

/** Added to the code of a profile whose tendencies an instruction changed. */
const INSTRUCTION_PROFILE_SUFFIX = "+instructions";

/**
 * IT / PI5: the AI profile with the instructions' tendencies, on top of
 * whatever the player style did (a new object; the input is untouched).
 * Multipliers first, then additions, then "về 0", then the range of each
 * changed tendency. Without instructions, or with only instructions that
 * change no tendency, the same object comes back (PI1). `code` gets a suffix
 * like the style's (nothing looks a profile up by its code).
 */
export function applyInstructionTendencies(
  profile: PlayerAiProfile,
  active: ActiveInstructions,
): PlayerAiProfile {
  if (!active) return profile;
  const changes: TendencyChange[] = [];
  for (const group of Object.keys(PLAYER_INSTRUCTION_TENDENCIES) as PlayerInstructionGroupKey[]) {
    const option = active[group];
    const options = PLAYER_INSTRUCTION_TENDENCIES[group];
    if (typeof option !== "string" || !Object.prototype.hasOwnProperty.call(options, option)) {
      continue;
    }
    const change = options[option];
    if (change.mul || change.add || change.zero) changes.push(change);
  }
  if (!changes.length) return profile;

  const tendencies: PlayerAiTendencies = { ...profile.tendencies };
  const touched = new Set<TendencyKey>();
  const read = (name: TendencyKey) => {
    const value = Number(tendencies[name] ?? neutralTendency(name));
    return Number.isFinite(value) ? value : neutralTendency(name);
  };
  const write = (name: TendencyKey, value: number) => {
    tendencies[name] = value;
    touched.add(name);
  };
  for (const change of changes) {
    for (const [key, multiplier] of Object.entries(change.mul ?? {})) {
      write(key as TendencyKey, read(key as TendencyKey) * Number(multiplier));
    }
  }
  for (const change of changes) {
    for (const [key, addition] of Object.entries(change.add ?? {})) {
      write(key as TendencyKey, read(key as TendencyKey) + Number(addition));
    }
  }
  for (const change of changes) {
    for (const name of change.zero ?? []) write(name, 0);
  }
  for (const name of touched) {
    const range = PLAYER_INSTRUCTION_TENDENCY_RANGES[name];
    const value = range ? clamp(read(name), range[0], range[1]) : read(name);
    tendencies[name] = Number(value.toFixed(4));
  }
  return {
    ...profile,
    code: `${profile.code}${INSTRUCTION_PROFILE_SUFFIX}`,
    tendencies,
  };
}

/**
 * PI6: how much of the extra work he still does, 0–1: stamina ≥ 45 all of it,
 * ≤ 25 none. A missing stamina counts as fresh.
 */
export function getInstructionEffort(stamina: number | null | undefined): number {
  if (stamina === null || stamina === undefined) return 1;
  const value = Number(stamina);
  if (!Number.isFinite(value)) return 1;
  const balance = PLAYER_INSTRUCTION_BALANCE;
  return clamp(
    (value - balance.effortEmptyStamina) / (balance.effortFullStamina - balance.effortEmptyStamina),
    0,
    1,
  );
}

export type InstructionStaminaContext = {
  /** His team does not have the ball (the opponent has it, or it is loose). */
  outOfPossession: boolean;
  /** MM3: his man-marking order is working now (target on the pitch and inside the leash). */
  manActive?: boolean;
  /**
   * PI6: his stamina. When given, the extra drain of a tiring instruction fades
   * together with the extra work it pays for. Missing = the table's number.
   */
  stamina?: number | null;
};

/**
 * IT "Thể lực ×": stamina drain multiplier (1 without instructions). Each
 * instruction counts only in the phase it works in: `stay_forward`,
 * `come_back`, `tight`, `man`, `press_more` and `hold_shape` while his team is
 * out of possession, `stay_back` and `get_forward` while it has the ball.
 * Several instructions multiply. While his man-marking order is working it
 * replaces the defensive-support one (MM15), so only `man` is charged then.
 * Live ball only: the caller does not ask during a dead ball (PI11).
 */
export function getInstructionStaminaScale(
  active: ActiveInstructions,
  context: InstructionStaminaContext,
): number {
  if (!active) return 1;
  const drain = PLAYER_INSTRUCTION_BALANCE.staminaDrain;
  const effort = getInstructionEffort(context.stamina);
  const tiring = (multiplier: number) => 1 + (multiplier - 1) * effort;
  let scale = 1;
  if (context.outOfPossession) {
    const marking = active.marking === "man" && Boolean(context.manActive);
    if (marking) scale *= tiring(drain.man);
    if (!marking && active.defensiveSupport === "stay_forward") scale *= drain.stay_forward;
    if (!marking && active.defensiveSupport === "come_back") scale *= tiring(drain.come_back);
    if (active.marking === "tight") scale *= tiring(drain.tight);
    if (active.pressing === "press_more") scale *= tiring(drain.press_more);
    if (active.pressing === "hold_shape") scale *= drain.hold_shape;
  } else {
    if (active.forwardRuns === "stay_back") scale *= drain.stay_back;
    if (active.forwardRuns === "get_forward") scale *= tiring(drain.get_forward);
  }
  return scale;
}

/**
 * The engine's call (projection, 18): the drain multiplier of a lineup player
 * for this frame. 1 without instructions and during a dead ball (PI1, PI11).
 */
export function getPlayerInstructionStaminaScale(
  player: Pick<MatchRenderPlayer, "instructions" | "stamina" | "markTargetId">,
  context: {
    liveBall: boolean;
    outOfPossession: boolean;
    manActive?: boolean;
    /** His job in the defensive plan of this frame: tells whether his man order works (MM3). */
    assignment?: Pick<DefensiveAssignment, "opponentId"> | null;
  },
): number {
  if (!player.instructions || !context.liveBall) return 1;
  return getInstructionStaminaScale(player.instructions, {
    outOfPossession: context.outOfPossession,
    manActive: context.manActive ?? isManMarkWorking(player, context.assignment),
    stamina: player.stamina,
  });
}

// ─── Pressing (11.1) ─────────────────────────────────────────────────────────

/**
 * IT: change of his cost of being picked as the presser, in pitch units
 * (negative = sent sooner). `press_more` −2.4 × effort (PI6), `hold_shape`
 * +2.4, otherwise 0.
 */
export function getInstructionPressUnits(
  active: ActiveInstructions,
  stamina?: number | null,
): number {
  if (!active?.pressing) return 0;
  const units = PLAYER_INSTRUCTION_BALANCE.pressUnits;
  return active.pressing === "press_more" ? 0 - units * getInstructionEffort(stamina) : units;
}

/** IT: `hold_shape` is never the second presser. */
export function canInstructionSecondPress(active: ActiveInstructions): boolean {
  return active?.pressing !== "hold_shape";
}

/**
 * IT: how far from the carrier he may be picked as the second presser.
 * `reach` is the engine's own radius for him (15 units today; a centre back
 * is never the second presser) and comes back unchanged without a pressing
 * instruction. `press_more` adds 3 units × effort on top of it; `hold_shape`
 * gives 0 (never picked).
 */
export function getInstructionSecondPressReach(
  active: ActiveInstructions,
  reach: number,
  stamina?: number | null,
): number {
  if (!active?.pressing) return reach;
  if (active.pressing === "hold_shape") return 0;
  return reach + PLAYER_INSTRUCTION_BALANCE.secondPressExtraReach * getInstructionEffort(stamina);
}

/**
 * The engine's call (defensive AI, choosePrimaryPresser): what the
 * instructions add to a defender's cost of being sent to the ball carrier, in
 * pitch units (negative = sent sooner). 0 without instructions. With the
 * situation: `stay_forward` far from the ball counts too (DS2), and a working
 * man-marking order (MM6: − 6 when his man has the ball; MM9: + 2 otherwise).
 */
export function getInstructionPresserCost(
  defender: Pick<DefensiveAiPlayer, "instructions" | "stamina"> &
    Partial<Pick<DefensiveAiPlayer, "id" | "position">>,
  situation?: InstructionSituation,
): number {
  if (!defender.instructions) return 0;
  const press = getInstructionPressUnits(defender.instructions, defender.stamina);
  if (!situation || !defender.position) return press;
  const placed = defender as SupportingDefender;
  return (
    press + getInstructionSupportCost(placed, situation) + getManMarkPressUnits(placed, situation)
  );
}

/**
 * What the defensive AI reads of an instructed lineup player (no key without
 * instructions). `markWasActive` (MM7): the lineup player still carries his
 * job of the last frame, and it was his man.
 */
export function getDefenderInstructionFields(
  player: Pick<MatchRenderPlayer, "instructions" | "markTargetId" | "defensiveAssignment">,
): { instructions?: PlayerInstructions; markTargetId?: number | null; markWasActive?: boolean } {
  if (!player.instructions) return {};
  return {
    instructions: player.instructions,
    ...(player.markTargetId !== undefined ? { markTargetId: player.markTargetId } : {}),
    ...(isManMarkWorking(player, player.defensiveAssignment) ? { markWasActive: true } : {}),
  };
}

// ─── Tackling (16.2 / 25.22) ─────────────────────────────────────────────────

/** IT: added to his riskTaking for the tackle decision only (`hard` +0.25, `careful` −0.25). */
export function getInstructionTackleRisk(active: ActiveInstructions): number {
  if (!active?.tackling) return 0;
  const risk = PLAYER_INSTRUCTION_BALANCE.tackleRisk;
  return active.tackling === "hard" ? risk : 0 - risk;
}

/**
 * The engine's call (tackle decision): the risk he takes in this tackle.
 * `riskTaking` is his own (0–1) and comes back unchanged without a tackling
 * instruction (PI1); with one it moves by ± 0.25 inside 0–1.
 */
export function applyInstructionTackleRisk(active: ActiveInstructions, riskTaking: number): number {
  if (!active?.tackling) return riskTaking;
  return clamp(riskTaking + getInstructionTackleRisk(active), 0, 1);
}

/** IT: added to his aggression (`hard` +8, `careful` −8). */
export function getInstructionAggression(active: ActiveInstructions): number {
  if (!active?.tackling) return 0;
  const aggression = PLAYER_INSTRUCTION_BALANCE.tackleAggression;
  return active.tackling === "hard" ? aggression : 0 - aggression;
}

// ─── Shape while his team has the ball (7.6) ─────────────────────────────────

/**
 * IT "đội hình": where a player holding the shape stands while his team has
 * the ball. Same gating as the attacking width and the player style (runs,
 * receivers, box runners and set pieces are left alone) and the same notion
 * of the build-up phase as applyPlayerStyleShape. `role` is the lineup role
 * (any position code). Home attacks toward y = 0, away toward y = 100.
 *
 * - `stay_back` 5 units toward his own goal, `get_forward` 4 units up (× effort,
 *   PI6): once the ball is past the build-up depth ("đã qua 1/3 sân nhà").
 * - `in_behind` 3 units up, `come_short` 7 units back: outside the build-up.
 * - `stay_wide`: a winger at least 42 units off the centre line, a full back
 *   3 units wider. `cut_inside`: 6 units in, never inside the half space
 *   (14 units off the centre line).
 *
 * The same `target` object comes back when nothing moves.
 */
export function applyInstructionShape(input: {
  active: ActiveInstructions;
  target: InstructionPoint;
  role: string;
  side: "home" | "away";
  ball: InstructionPoint;
  /** PI6; missing = fresh. */
  stamina?: number | null;
}): InstructionPoint {
  const { active, target, ball } = input;
  if (!active || (!active.forwardRuns && !active.runType && !active.width)) return target;
  const role = toMatchRole(input.role);
  if (role === "GK") return target;
  const balance = PLAYER_INSTRUCTION_BALANCE;
  const forward = input.side === "home" ? -1 : 1;
  const ballDepth = Math.abs(ball.y - PITCH.ownGoalLineY[input.side]);
  const buildUp = ballDepth <= PLAYER_STYLE_BALANCE.buildUpDepth;

  // Along the pitch: + = toward the opposing goal.
  let push = 0;
  if (!buildUp) {
    if (active.forwardRuns === "stay_back") push -= balance.stayBackDrop;
    if (active.forwardRuns === "get_forward") {
      push += balance.getForwardPush * getInstructionEffort(input.stamina);
    }
    if (active.runType === "in_behind") push += balance.inBehindPush;
    if (active.runType === "come_short") push -= balance.comeShortDrop;
  }
  const y = push ? clamp(target.y + forward * push, 3, 97) : target.y;

  // Across the pitch.
  let x = target.x;
  if (active.width) {
    const margin = PLAYER_STYLE_BALANCE.touchlineMargin;
    const offCentre = target.x - 50;
    const side = Math.sign(offCentre) || (input.side === "home" ? 1 : -1);
    const distance = Math.abs(offCentre);
    let wanted = distance;
    if (active.width === "stay_wide") {
      if (role === "W") wanted = Math.max(distance, balance.stayWideOffCentre);
      else if (role === "FB") wanted = distance + balance.stayWideFullBack;
    } else {
      wanted = Math.max(
        Math.min(distance, PLAYER_STYLE_BALANCE.halfSpaceOffCentre),
        distance - balance.cutInsideInward,
      );
    }
    if (wanted !== distance) x = clamp(50 + side * wanted, margin, 100 - margin);
  }
  return x === target.x && y === target.y ? target : { x, y };
}

/**
 * The engine's call (projection): applyInstructionShape for a lineup player.
 * `pushedUp` says the instruction moved him toward the opposing goal: the
 * caller then reads the offside line for him like for any run (25.26 V2), so
 * a poor reader strays offside more often, which is the price of `in_behind`.
 * Without instructions the same target comes back and nothing is pushed.
 */
export function getInstructionShapeTarget(
  player: Pick<MatchRenderPlayer, "instructions" | "role" | "side" | "stamina">,
  target: InstructionPoint,
  ball: InstructionPoint,
): { target: InstructionPoint; pushedUp: boolean } {
  if (!player.instructions) return { target, pushedUp: false };
  const shaped = applyInstructionShape({
    active: player.instructions,
    target,
    role: player.role,
    side: player.side,
    ball,
    stamina: player.stamina,
  });
  const forward = player.side === "home" ? -1 : 1;
  return { target: shaped, pushedUp: (shaped.y - target.y) * forward > 0 };
}

// ─── Runs into the box at a cross (7.6) ──────────────────────────────────────

/**
 * IT: his weight of being one of the box runners at a cross, from the weight
 * his role has today (`baseWeight`: ST 1, CAM 0.8, W 0.75, CM 0.35, CDM 0.12,
 * a full back 0.08). `into_box`: × 1.6 and never less than the base + 0.3, so
 * a full back or a holding midfielder becomes a real candidate; `edge`: × 0.4.
 * Without a box-run instruction the same number comes back (PI1).
 */
export function getInstructionBoxWeight(active: ActiveInstructions, baseWeight: number): number {
  const balance = PLAYER_INSTRUCTION_BALANCE;
  if (active?.boxRuns === "into_box") {
    return Math.max(baseWeight * balance.intoBoxWeight, baseWeight + balance.intoBoxMinGain);
  }
  if (active?.boxRuns === "edge") return baseWeight * balance.edgeBoxWeight;
  return baseWeight;
}

/** IT: `edge`, when he is picked all the same, takes the edge-of-the-box spot first. */
export function prefersBoxEdge(active: ActiveInstructions): boolean {
  return active?.boxRuns === "edge";
}

/**
 * The engine's call (box runs at a cross): the order in which he takes the box
 * spots. `preference` is his role's order and comes back as the same array
 * unless he is told to stay on the edge: then `edgeSpot` goes first.
 */
export function orderInstructionBoxSpots(
  active: ActiveInstructions,
  preference: readonly number[],
  edgeSpot: number,
): readonly number[] {
  if (!prefersBoxEdge(active)) return preference;
  return [edgeSpot, ...preference.filter((spot) => spot !== edgeSpot)];
}

// ─── DS: defensive support ───────────────────────────────────────────────────

/**
 * DS2 / DS3: `stay_forward` still presses a ball within 9 units like anyone
 * else; further away his cost as presser, cover or interceptor rises by 8
 * units, so it is nearly always someone else. Not while his man-marking order
 * is working (MM15).
 */
export function getStayForwardPressUnits(
  active: ActiveInstructions,
  ballDistance: number,
  manActive = false,
): number {
  if (active?.defensiveSupport !== "stay_forward" || manActive) return 0;
  const balance = PLAYER_INSTRUCTION_BALANCE;
  return ballDistance <= balance.stayForwardNearBall ? 0 : balance.stayForwardFarCost;
}

/**
 * DS8: `come_back` when tired: the spot between his normal one and the
 * dropped one, by effort (PI6). Fresh = the dropped spot, empty = the normal one.
 */
export function blendComeBackSpot(
  normal: InstructionPoint,
  dropped: InstructionPoint,
  stamina: number | null | undefined,
): InstructionPoint {
  const effort = getInstructionEffort(stamina);
  if (effort <= 0) return normal;
  if (effort >= 1) return dropped;
  return {
    x: normal.x + (dropped.x - normal.x) * effort,
    y: normal.y + (dropped.y - normal.y) * effort,
  };
}

// The defensive AI's calls for DS (match-defensive-ai, 11.1). Each one leaves a
// defender without that instruction exactly as he was.

type SupportingDefender = Pick<DefensiveAiPlayer, "id" | "instructions" | "stamina" | "position">;

/** What these calls read of the engine's situation. */
type InstructionSituation = Pick<DefensiveSituation, "predictedCarrier" | "carrier"> &
  MarkingSituation;

/**
 * DS2 / DS3, the engine's call: what `stay_forward` adds to his cost of being
 * picked as the presser, the cover or the interceptor (units): 0 with the ball
 * within 9 units of him, + 8 beyond. 0 for everybody else, and while his
 * man-marking order works (MM15).
 */
export function getInstructionSupportCost(
  defender: SupportingDefender,
  situation: InstructionSituation,
): number {
  if (defender.instructions?.defensiveSupport !== "stay_forward") return 0;
  return getStayForwardPressUnits(
    defender.instructions,
    Math.hypot(
      defender.position.x - situation.predictedCarrier.x,
      defender.position.y - situation.predictedCarrier.y,
    ),
    getManMarkOrder(defender, situation) != null,
  );
}

/**
 * DS3, the engine's call: whether he may be the second presser from `gap`
 * units away. `stay_forward` joins the hunt only with the ball within 9 units
 * ("chỉ tham gia khi bóng trong 9 đv"); everybody else: yes, and he too while
 * his man-marking order works (MM15).
 */
export function joinsSecondPress(
  defender: Pick<DefensiveAiPlayer, "id" | "instructions">,
  gap: number,
  situation?: InstructionSituation,
): boolean {
  if (defender.instructions?.defensiveSupport !== "stay_forward") return true;
  if (situation && getManMarkOrder(defender, situation)) return true;
  return gap <= PLAYER_INSTRUCTION_BALANCE.stayForwardNearBall;
}

/**
 * DS6 – DS8: `come_back` is extra work, so it is on only while he has the legs
 * for some of it (PI6: none at stamina ≤ 25; he is then a player without it).
 */
export function comesBackToDefend(
  defender: Pick<DefensiveAiPlayer, "instructions" | "stamina">,
): boolean {
  return (
    defender.instructions?.defensiveSupport === "come_back" &&
    getInstructionEffort(defender.stamina) > 0
  );
}

/**
 * DS1 / DS6 for a CAM, the engine's call where it decides whether he drops
 * into the midfield line (27.2 R21): true = `come_back` ("nhập hẳn vào hàng
 * tiền vệ"), false = `stay_forward` never does, null = no order: the engine's
 * own rule.
 */
export function getInstructionLineDrop(
  defender: Pick<DefensiveAiPlayer, "instructions" | "stamina">,
): boolean | null {
  if (defender.instructions?.defensiveSupport === "stay_forward") return false;
  return comesBackToDefend(defender) ? true : null;
}

/**
 * DS1, the engine's call after it has given everybody his slot in the block: a
 * winger or a CAM told to stay forward is out of the block like a striker: no
 * slot in a line and no zone to mark in (25.10 M14), which is the price of the
 * instruction ("khối phòng ngự thiếu một người"). Nobody else is touched.
 */
export function applyInstructionBlockSlots(
  defenders: readonly Pick<DefensiveAiPlayer, "id" | "instructions" | "homePosition">[],
  slots: Map<number, DefensiveSlot>,
): void {
  for (const defender of defenders) {
    if (defender.instructions?.defensiveSupport !== "stay_forward") continue;
    const slot = slots.get(defender.id);
    if (!slot || slot.unit === "forward" || slot.unit === "back") continue;
    slots.set(defender.id, {
      unit: "forward",
      index: slot.index,
      x: defender.homePosition.x,
      depthError: 0,
    });
  }
}

/** What the engine hands over for his spot while the opponents have the ball (depths: units from his own goal line). */
export type DefensiveSupportContext = {
  /** Where the block puts him without the instruction. */
  normal: InstructionPoint;
  /** The ball as the block reads it. */
  ball: InstructionPoint;
  /** DS1: the highest y he may wait at: level with the opposition's second-last player, onside (25.24). */
  onsideY: number;
  /** DS6: the midfield line, and his own slot in the block across the pitch (when he has one). */
  midfieldDepth: number;
  slotX?: number | null;
  /** DS8 for a CAM: how far in front of that line he stands without the instruction (27.2 R21). */
  attackingAhead: number;
};

/**
 * DS1 / DS6 / DS8, the engine's call: where `stay_forward` or `come_back`
 * puts him while the opponents have the ball.
 *
 * - `stay_forward` (DS1): level with their second-last player and never deeper
 *   than the halfway line; his own lane, 12 % of the way toward the ball. The
 *   ball's depth is not read at all: he does not drop with it (DS3, DS5).
 * - `come_back` (DS6): a striker 6 units in front of the midfield line, a
 *   winger level with it on his own flank whichever side the ball is on, a
 *   CAM in the line itself (the block has him there, getInstructionLineDrop).
 *   Never higher than his normal spot. Tired (DS8), the spot between the
 *   normal one and this one by effort.
 *
 * Without either instruction `normal` comes back as it is.
 */
export function getDefensiveSupportShape(
  defender: Pick<DefensiveAiPlayer, "instructions" | "stamina" | "role" | "side" | "homePosition">,
  context: DefensiveSupportContext,
): InstructionPoint {
  const support = defender.instructions?.defensiveSupport;
  if (!support) return context.normal;
  const balance = PLAYER_INSTRUCTION_BALANCE;
  const ownGoalY = PITCH.ownGoalLineY[defender.side];
  const upPitch = defender.side === "home" ? -1 : 1;
  const yAt = (depth: number) => ownGoalY + upPitch * depth;

  if (support === "stay_forward") {
    const lane = defender.homePosition.x;
    return {
      x: clamp(lane + (context.ball.x - lane) * balance.stayForwardBallShift, 7, 93),
      y: clamp(
        yAt(
          Math.max(
            getDepthFromOwnGoal({ x: lane, y: context.onsideY }, defender.side),
            balance.stayForwardMinDepth,
          ),
        ),
        8,
        92,
      ),
    };
  }

  if (!comesBackToDefend(defender)) return context.normal;
  const normalDepth = getDepthFromOwnGoal(context.normal, defender.side);
  const role = toMatchRole(defender.role);
  if (role === "ST") {
    const depth = Math.min(normalDepth, context.midfieldDepth + balance.comeBackStrikerAhead);
    return blendComeBackSpot(
      context.normal,
      { x: context.normal.x, y: clamp(yAt(depth), 8, 92) },
      defender.stamina,
    );
  }
  if (role === "W") {
    const depth = Math.min(normalDepth, context.midfieldDepth);
    return blendComeBackSpot(
      context.normal,
      { x: context.slotX ?? context.normal.x, y: clamp(yAt(depth), 8, 92) },
      defender.stamina,
    );
  }
  // A CAM: `normal` is already his slot in the line; tired, he hangs in front of it.
  return blendComeBackSpot(
    { x: context.normal.x, y: clamp(yAt(normalDepth + context.attackingAhead), 8, 92) },
    context.normal,
    defender.stamina,
  );
}

/**
 * DS1 / DS3 / DS5, the engine's call for a defender with no other job this
 * frame: told to stay forward, he holds his spot up the pitch whatever the
 * phase (a retreating team, a lead to protect, the ball in his own box): he is
 * never sent back. `spot` is his shape target (getDefensiveSupportShape).
 */
export function getStayForwardJob(
  defender: Pick<DefensiveAiPlayer, "id">,
  spot: InstructionPoint,
): DefensiveResponsibility {
  return {
    defenderId: defender.id,
    preferredState: "HoldShape",
    target: spot,
    opponentId: null,
    priority: PLAYER_INSTRUCTION_BALANCE.stayForwardJobPriority,
    reason: "coach's order: stays forward for the counter",
  };
}

// ─── MM: man marking, and `tight` ────────────────────────────────────────────

/**
 * MM4: Qm, 0–1: Q of the marking stat the defensive AI already has
 * (DefensiveAttributes.marking: tackle 0.42 + defence awareness 0.30 +
 * balance 0.16 + work rate 0.12), on the scale of the styles (55 → 0, 95 → 1).
 */
export function getMarkingQuality(marking: number | null | undefined): number {
  return playerStyleQuality(marking ?? undefined);
}

/**
 * MM4: how far goal side of his target a man-marker stands (units):
 * 2.6 − 1.0 × Qm, so 1.6 for the best and 2.6 for a poor one; a tired marker
 * (PI6) stands up to 1.5 further off.
 */
export function getManMarkDistance(quality: number, stamina?: number | null): number {
  const balance = PLAYER_INSTRUCTION_BALANCE;
  return (
    balance.markDistance -
    balance.markDistanceQuality * clamp(quality, 0, 1) +
    balance.markFatigueSlack * (1 - getInstructionEffort(stamina))
  );
}

/**
 * `tight`: the zonal mark distance made closer by 0.8 × Qm × effort
 * (`distance` is the engine's own: 2.6, or the counter-attack one).
 */
export function getTightMarkDistance(
  distance: number,
  quality: number,
  stamina?: number | null,
): number {
  return (
    distance -
    PLAYER_INSTRUCTION_BALANCE.tightDistanceQuality *
      clamp(quality, 0, 1) *
      getInstructionEffort(stamina)
  );
}

/** `tight`: the marking job's tightness (0–1) raised by 0.25 × effort. */
export function getTightMarkTightness(tightness: number, stamina?: number | null): number {
  const extra = PLAYER_INSTRUCTION_BALANCE.tightTightness * getInstructionEffort(stamina);
  return extra ? Math.min(1, tightness + extra) : tightness;
}

/**
 * MM5: how many seconds ahead the marker reads his target's run:
 * 0.55 × (0.35 + 0.65 × awareness), awareness 0–1. A poor reader is always a
 * beat late when the target turns.
 */
export function getMarkReadAheadSeconds(awareness: number): number {
  const balance = PLAYER_INSTRUCTION_BALANCE;
  return (
    balance.markReadAhead *
    (balance.markReadAheadBase + balance.markReadAheadAwareness * clamp(awareness, 0, 1))
  );
}

/** Depth of a point from the goal line `side` defends (units, 0–92). */
export function getDepthFromOwnGoal(point: InstructionPoint, side: "home" | "away"): number {
  return Math.abs(point.y - PITCH.ownGoalLineY[side]);
}

/**
 * MM7: how deep the marker follows his target, measured from the marker's own
 * goal line: CB / FB 58, CDM / CM / CAM 78, W / ST 90. A goalkeeper follows
 * nobody (0).
 */
export function getMarkLeashDepth(role: string): number {
  const leash = PLAYER_INSTRUCTION_BALANCE.markLeashDepth;
  switch (toMatchRole(role)) {
    case "GK":
      return 0;
    case "CB":
    case "FB":
      return leash.defence;
    case "W":
    case "ST":
      return leash.attack;
    default:
      return leash.midfield;
  }
}

/**
 * MM7: whether the target is inside the marker's leash. A target followed
 * last frame stays followed up to the leash depth; one who left it is picked
 * up again only 4 units inside it, so the order does not flicker at the edge.
 */
export function isMarkTargetInLeash(input: {
  /** getDepthFromOwnGoal(target, marker's side). */
  targetDepth: number;
  /** The marker's lineup role. */
  role: string;
  /** The order was working last frame. */
  wasActive: boolean;
}): boolean {
  const leash = getMarkLeashDepth(input.role);
  if (leash <= 0) return false;
  const limit = input.wasActive ? leash : leash - PLAYER_INSTRUCTION_BALANCE.markLeashHysteresis;
  return input.targetDepth <= limit;
}

/**
 * MM8: chance per decision tick that the marker reads the offside line when
 * his target stands beyond it: 0.55 + 0.40 × awareness (0–1). A wrong read
 * follows the target and plays him onside.
 */
export function getMarkOffsideReadChance(awareness: number): number {
  const balance = PLAYER_INSTRUCTION_BALANCE;
  return clamp(
    balance.markOffsideReadBase + balance.markOffsideReadAwareness * clamp(awareness, 0, 1),
    0,
    1,
  );
}

// The defensive AI's calls for MM and `tight` (match-defensive-ai, 11.1). A
// team without a man order and a defender without `tight` are left as they were.

/** One man-marking order that works in a situation (MM3). */
export type ManMarkOrder = {
  markerId: number;
  targetId: number;
  /** MM12: the second of two markers on this target (lineup order). */
  second: boolean;
};

/** What the man-marking calls read of a situation (`markWasActive`: MM7, from getDefenderInstructionFields). */
type MarkingSituation = {
  defenders: readonly (DefensiveAiPlayer & { markWasActive?: boolean })[];
  attackers: readonly DefensiveAttacker[];
};

const NO_MAN_MARKS: ReadonlyMap<number, ManMarkOrder> = new Map();
const NO_ORDER_MARKED: ReadonlySet<number> = new Set();
const manMarksBySituation = new WeakMap<object, ReadonlyMap<number, ManMarkOrder>>();

/**
 * MM3 / MM7 / MM13: the man-marking orders that work in this situation, by
 * marker id. An order works while its target is on the pitch (he is one of the
 * situation's attackers) and inside the marker's leash; the situation exists
 * only while the opponents have the ball or it is loose. Two markers on one
 * target at most (MM2). Read once per situation.
 */
export function getActiveManMarks(situation: MarkingSituation): ReadonlyMap<number, ManMarkOrder> {
  const cached = manMarksBySituation.get(situation);
  if (cached) return cached;
  let orders: Map<number, ManMarkOrder> | null = null;
  for (const defender of situation.defenders) {
    if (defender.instructions?.marking !== "man" || defender.markTargetId == null) continue;
    const target = situation.attackers.find((attacker) => attacker.id === defender.markTargetId);
    if (!target) continue;
    const inLeash = isMarkTargetInLeash({
      targetDepth: getDepthFromOwnGoal(target.position, defender.side),
      role: defender.role,
      wasActive: Boolean(defender.markWasActive),
    });
    if (!inLeash) continue;
    orders ??= new Map();
    let markers = 0;
    for (const order of orders.values()) if (order.targetId === target.id) markers += 1;
    if (markers >= 2) continue;
    orders.set(defender.id, { markerId: defender.id, targetId: target.id, second: markers === 1 });
  }
  const result = orders ?? NO_MAN_MARKS;
  manMarksBySituation.set(situation, result);
  return result;
}

/** His working man order in this situation, if he has one (the situation is not read without a man order). */
function getManMarkOrder(
  defender: Pick<DefensiveAiPlayer, "id" | "instructions">,
  situation: MarkingSituation,
): ManMarkOrder | null {
  if (defender.instructions?.marking !== "man") return null;
  return getActiveManMarks(situation).get(defender.id) ?? null;
}

/**
 * MM6 / MM9: what a working man order adds to his cost of being the primary
 * presser (units): − 6 when his man has the ball (he is the first candidate,
 * the costs are still compared), + 2 when the ball is with somebody else (he
 * may still leave his man for it). 0 without a working order.
 */
export function getManMarkPressUnits(
  defender: Pick<DefensiveAiPlayer, "id" | "instructions">,
  situation: MarkingSituation & Pick<DefensiveSituation, "carrier">,
): number {
  const order = getManMarkOrder(defender, situation);
  if (!order) return 0;
  const balance = PLAYER_INSTRUCTION_BALANCE;
  return situation.carrier?.id === order.targetId
    ? 0 - balance.markCarrierPressUnits
    : balance.markLeaveTargetUnits;
}

/**
 * MM9, the engine's call (chooseSecondaryPresser): leaving his man to be the
 * second presser costs the same + 2 units; 0 when his man is the carrier and
 * for everybody without a working order.
 */
export function getInstructionSecondPressCost(
  defender: Pick<DefensiveAiPlayer, "id" | "instructions">,
  situation: MarkingSituation & Pick<DefensiveSituation, "carrier">,
): number {
  const order = getManMarkOrder(defender, situation);
  if (!order || situation.carrier?.id === order.targetId) return 0;
  return PLAYER_INSTRUCTION_BALANCE.markLeaveTargetUnits;
}

/** What the engine hands over for the man-marking jobs. */
export type ManMarkContext = {
  /** The engine's pure roll for (tick, id, salt), 0–1: nothing is drawn from a random stream. */
  roll: (tick: number, id: number, salt: number) => number;
  /** 25.10 X9: an opponent this far beyond the line is in an offside position. */
  offsideMargin: number;
};

/** MM8: the salt of the offside-read roll (the defensive AI uses 17 – 59). */
const MARK_OFFSIDE_SALT = 61;

/**
 * MM4 / MM5 / MM8 / MM12: the job of one working order.
 *
 * - He reads where his man will be `getMarkReadAheadSeconds` from now (MM5:
 *   a poor reader is a beat late when the man turns).
 * - The first marker stands goal side of that point at `getManMarkDistance`
 *   (MM4: 1.6 – 2.6 units by Qm, further off when tired). The second marker
 *   (MM12) stands 2.2 units on the ball's side, on the pass to him.
 * - MM8: a man standing beyond the rest of the line, who is neither the
 *   carrier nor the receiver of a pass on its way: the marker reads the offside
 *   line with a chance from his awareness. A good read holds him level with the
 *   line; a bad one follows the man and plays him onside.
 *
 * TrackRunner while the man runs at goal, MarkOpponent otherwise. Whether he
 * keeps up is his own pace and the utility scoring: nothing here sticks him to
 * the man.
 */
export function getManMarkJob(
  situation: DefensiveSituation,
  marker: DefensiveAiPlayer,
  target: DefensiveAttacker,
  order: ManMarkOrder,
  context: ManMarkContext,
): DefensiveResponsibility {
  const balance = PLAYER_INSTRUCTION_BALANCE;
  const side = marker.side;
  const awareness = clamp(Number(marker.stats.awareness ?? 50) / 100, 0, 1);
  const seconds = getMarkReadAheadSeconds(awareness);
  const read = {
    x: target.position.x + target.velocity.x * seconds,
    y: target.position.y + target.velocity.y * seconds,
  };
  const stepToward = (point: InstructionPoint, length: number): InstructionPoint | null => {
    const gap = Math.hypot(point.x - read.x, point.y - read.y);
    if (!(gap > 0)) return null;
    return {
      x: read.x + ((point.x - read.x) / gap) * length,
      y: read.y + ((point.y - read.y) / gap) * length,
    };
  };
  const ball = situation.predictedBall;
  const ballSide =
    order.second && Math.hypot(ball.x - read.x, ball.y - read.y) > balance.doubleMarkBallSide
      ? stepToward(ball, balance.doubleMarkBallSide)
      : null;
  let spot =
    ballSide ??
    stepToward(
      situation.ownGoal,
      getManMarkDistance(getMarkingQuality(marker.stats.marking), marker.stamina),
    ) ??
    read;
  let reason = ballSide
    ? "coach's order: second marker, on the ball's side of his man"
    : "coach's order: man-marks his target, goal side";

  const onTheBall =
    situation.carrier?.id === target.id || situation.ball.intendedReceiverId === target.id;
  if (!onTheBall) {
    const lineDepth = Math.min(
      ...situation.defenders
        .filter((player) => player.id !== marker.id && toMatchRole(player.role) !== "GK")
        .map((player) => getDepthFromOwnGoal(player.position, side)),
    );
    const beyondLine =
      Number.isFinite(lineDepth) &&
      getDepthFromOwnGoal(target.position, side) < lineDepth - context.offsideMargin;
    if (
      beyondLine &&
      context.roll(situation.tick, marker.id * 31 + target.id, MARK_OFFSIDE_SALT) <
        getMarkOffsideReadChance(awareness)
    ) {
      const depth = Math.max(getDepthFromOwnGoal(spot, side), lineDepth);
      spot = { x: spot.x, y: PITCH.ownGoalLineY[side] + (side === "home" ? -1 : 1) * depth };
      reason = "coach's order: holds the offside line instead of following his man beyond it";
    }
  }

  const goalwardSpeed = target.velocity.y * (side === "home" ? 1 : -1);
  return {
    defenderId: marker.id,
    preferredState: goalwardSpeed >= balance.markRunSpeed ? "TrackRunner" : "MarkOpponent",
    target: { x: clamp(spot.x, 3, 97), y: clamp(spot.y, 3, 97) },
    opponentId: target.id,
    priority: balance.markJobPriority,
    reason,
  };
}

/**
 * MM3 / MM9 / MM10, the engine's call (assignDefensiveResponsibilities, after
 * the pressers, the ball over the top and the loose ball, before the cover and
 * the zones): every working order whose marker has no job yet becomes his job.
 * A marker the ball has already taken (MM9) keeps that job and his man is
 * left to the zones. Returns the opponents marked by order: zonal marking
 * skips them (MM10). Without a working order: nothing is written, an empty set.
 */
export function assignManMarkJobs(
  situation: DefensiveSituation,
  responsibilities: Map<number, DefensiveResponsibility>,
  context: ManMarkContext,
): ReadonlySet<number> {
  const orders = getActiveManMarks(situation);
  if (!orders.size) return NO_ORDER_MARKED;
  const marked = new Set<number>();
  for (const order of orders.values()) {
    if (responsibilities.has(order.markerId)) continue;
    const marker = situation.defenders.find((player) => player.id === order.markerId);
    const target = situation.attackers.find((player) => player.id === order.targetId);
    if (!marker || !target) continue;
    responsibilities.set(marker.id, getManMarkJob(situation, marker, target, order, context));
    marked.add(target.id);
  }
  return marked;
}

/**
 * `tight`, the engine's call (chooseMarker): his cost of being picked as the
 * zonal marker: − 1.5 units × effort (PI6). 0 for everybody else.
 */
export function getInstructionMarkerCost(
  defender: Pick<DefensiveAiPlayer, "instructions" | "stamina">,
): number {
  if (defender.instructions?.marking !== "tight") return 0;
  return 0 - PLAYER_INSTRUCTION_BALANCE.tightMarkerUnits * getInstructionEffort(defender.stamina);
}

/**
 * `tight`, the engine's call (getZonalMarkTarget): how far goal side of the
 * opponent he stands. `distance` is the engine's own and comes back unchanged
 * without the instruction; with it: − 0.8 × Qm × effort.
 */
export function getInstructionMarkDistance(
  defender: Pick<DefensiveAiPlayer, "instructions" | "stamina" | "stats">,
  distance: number,
): number {
  if (defender.instructions?.marking !== "tight") return distance;
  return getTightMarkDistance(distance, getMarkingQuality(defender.stats.marking), defender.stamina);
}

/**
 * `tight`, the engine's call (getZonalMarkTarget): how far he leaves his zone
 * for the opponent (0–1). Unchanged without the instruction; with it + 0.25 × effort.
 */
export function getInstructionMarkTightness(
  defender: Pick<DefensiveAiPlayer, "instructions" | "stamina">,
  tightness: number,
): number {
  if (defender.instructions?.marking !== "tight") return tightness;
  return getTightMarkTightness(tightness, defender.stamina);
}

// The projection's calls for MM (match-projection, 18 and 25.36).

/**
 * MM3 for a lineup player: his man order is the job he has in the defensive
 * plan of a frame (`assignment`: this frame's for the projection, the last
 * frame's on the lineup player for the leash's hysteresis, MM7).
 */
export function isManMarkWorking(
  player: Pick<MatchRenderPlayer, "instructions" | "markTargetId">,
  assignment: Pick<DefensiveAssignment, "opponentId"> | null | undefined,
): boolean {
  return (
    player.instructions?.marking === "man" &&
    player.markTargetId != null &&
    assignment?.opponentId === player.markTargetId
  );
}

/**
 * MM5, the engine's call (projection, getInvolvedPace): keeping up with the
 * man he marks by order is a reason to run fast (25.36): "primary" (on the
 * ball) while the man is within 25 m of the ball or runs at the marker's goal,
 * "secondary" otherwise. null without a working order, when the frame's job
 * is not the marking itself, and when something else moves him this frame
 * (MM14 / PI11: a set-piece spot, a chase, the wall: `moveTarget` is then not
 * the job's spot).
 */
export function getManMarkChase(
  player: Pick<MatchRenderPlayer, "instructions" | "markTargetId" | "side">,
  context: {
    assignment: Pick<DefensiveAssignment, "opponentId" | "state" | "target"> | null | undefined;
    /** Where the frame really sends him. */
    moveTarget: InstructionPoint;
    opponents: readonly Pick<MatchRenderPlayer, "userPlayerId" | "x" | "y" | "vy">[];
    ball: InstructionPoint;
  },
): "primary" | "secondary" | null {
  if (!isManMarkWorking(player, context.assignment)) return null;
  const state = context.assignment?.state;
  if (state !== "MarkOpponent" && state !== "TrackRunner") return null;
  const spot = context.assignment?.target;
  if (!spot || spot.x !== context.moveTarget.x || spot.y !== context.moveTarget.y) return null;
  const target = context.opponents.find((opponent) => opponent.userPlayerId === player.markTargetId);
  if (!target) return null;
  const balance = PLAYER_INSTRUCTION_BALANCE;
  const goalwardSpeed = Number(target.vy ?? 0) * (player.side === "home" ? 1 : -1);
  const inPlay =
    metersBetween({ x: target.x, y: target.y }, context.ball) <= balance.markInPlayMeters;
  return inPlay || goalwardSpeed >= balance.markRunSpeed ? "primary" : "secondary";
}

// ─── The match lineup: instructions, mark targets, in-match orders (IA, PI9) ─

/** What an instructed player carries on the match lineup (logic.md 7.8 IA). */
export type LineupInstructionFields = {
  instructions: PlayerInstructions;
  aiProfileBase: PlayerAiProfile;
  aiProfile: PlayerAiProfile;
};

/**
 * PI8 / PI7 / PI5: the lineup fields of a player, from his stored
 * instructions, his slot position and his profile after the player style.
 * null when nothing works at his slot: the caller then adds no field, and the
 * player is built exactly as without instructions (PI1).
 */
export function getLineupInstructionFields(
  profile: PlayerAiProfile,
  instructions: PlayerInstructions | null | undefined,
  slotPosition: string | null | undefined,
): LineupInstructionFields | null {
  const active = getActiveInstructions(instructions, slotPosition);
  if (!active) return null;
  return {
    instructions: active,
    aiProfileBase: profile,
    aiProfile: applyInstructionTendencies(profile, active),
  };
}

/**
 * IA: what the engine copies from a lineup player into the next frame, so an
 * instructed player keeps his instructions, the profile he had before them
 * and his resolved mark target for the whole match. An empty object without
 * instructions: no key is added to the player (PI1).
 */
export function getCarriedInstructionFields(
  player: Pick<MatchRenderPlayer, "instructions" | "aiProfileBase" | "markTargetId">,
): Pick<MatchRenderPlayer, "instructions" | "aiProfileBase" | "markTargetId"> {
  if (!player.instructions) return {};
  return {
    instructions: player.instructions,
    ...(player.aiProfileBase ? { aiProfileBase: player.aiProfileBase } : {}),
    ...(player.markTargetId !== undefined ? { markTargetId: player.markTargetId } : {}),
  };
}

/** A sent-off player stays in the lineup with his red card; he is not on the pitch. */
function isOnPitch(player: Pick<MatchRenderPlayer, "card">): boolean {
  return player.card !== "red";
}

function hasManOrder(player: Pick<MatchRenderPlayer, "instructions">): boolean {
  return player.instructions?.marking === "man";
}

/** Home anchor, match frame (the away XI is already turned round). */
function toMarkingPlayer(player: MatchRenderPlayer): MarkingPlayer {
  return {
    id: player.userPlayerId,
    position: player.role,
    x: Number(player.homeX ?? player.x),
    y: Number(player.homeY ?? player.y),
    markTarget: player.instructions?.markTarget,
  };
}

function toMarkCandidate(player: MatchRenderPlayer): MarkCandidate {
  // The position the coach sees (a formation slot role such as LCM / LST shows as CM / ST).
  const position = player.displayRole || player.role;
  const stats = player.stats;
  return {
    userPlayerId: player.userPlayerId,
    playerId: player.playerId,
    position,
    x: Number(player.homeX ?? player.x),
    y: Number(player.homeY ?? player.y),
    ovr: stats
      ? computeOvr(
          {
            ...stats,
            attackAwareness: resolveAttackAwareness(stats),
            defenseAwareness: resolveDefenseAwareness(stats),
          },
          position,
        )
      : 0,
    // logic.md 8.0 SP1: a skill belongs to a special player only.
    special: Boolean(player.skills?.length),
  };
}

/**
 * MM1 at kick-off: every man-marking order of `lineup` becomes one player of
 * `opponents`, written as `markTargetId` (null = no target: the order is off
 * for this match). Markers are taken in lineup order (MM12, and the limits of
 * PI10). Only players with a man order are touched, in place: the lineup was
 * just built. A lineup without a man order is not read at all (PI1).
 */
export function assignKickoffMarkTargets(
  lineup: MatchRenderPlayer[],
  opponents: readonly MatchRenderPlayer[],
): void {
  const markers = lineup.filter(hasManOrder);
  if (!markers.length) return;
  const assignments = resolveMarkTargets(
    markers.map(toMarkingPlayer),
    opponents.filter(isOnPitch).map(toMarkCandidate),
  );
  markers.forEach((player, index) => {
    player.markTargetId = assignments[index]?.targetId ?? null;
  });
}

export type InstructionLineups = {
  homeLineup: MatchRenderPlayer[];
  awayLineup: MatchRenderPlayer[];
};

/** The `instructions` coach command: every instruction of one player; null clears them. */
export type PlayerInstructionsOrder = {
  userPlayerId: number;
  instructions: PlayerInstructions | null;
};

/**
 * PI9: all the instructions of one player on the pitch replaced during a
 * match. Pure: the same lineups and order always give the same result, so a
 * replay applies it identically.
 *
 * - Only the groups that work at his role are kept (PI7).
 * - His profile is recomputed from `aiProfileBase`, the profile before any
 *   instruction (his current profile when he never had one): two orders in a
 *   row never stack.
 * - A man order is resolved again against the opponents on the pitch (MM1);
 *   his team-mates keep their targets, which count toward the limits.
 * - No instruction left: the three fields are removed and his profile is the
 *   base again, as if he never had instructions (PI1).
 * - A player who is not in that side's lineup, or was sent off: nothing
 *   changes and the same `lineups` object comes back. Position, stamina and
 *   skill charges are never touched.
 */
export function applyPlayerInstructionsOrder(
  lineups: InstructionLineups,
  side: "home" | "away",
  order: PlayerInstructionsOrder,
): InstructionLineups {
  const own = side === "home" ? lineups.homeLineup : lineups.awayLineup;
  const opponents = side === "home" ? lineups.awayLineup : lineups.homeLineup;
  const index = own.findIndex((player) => player.userPlayerId === Number(order?.userPlayerId));
  const player = own[index];
  if (!player || !isOnPitch(player)) return lineups;

  const active = getActiveInstructions(order.instructions, player.role);
  const {
    instructions: previous,
    aiProfileBase: previousBase,
    markTargetId: previousTarget,
    ...bare
  } = player;
  const hadInstructions =
    previous !== undefined || previousBase !== undefined || previousTarget !== undefined;
  if (!active && !hadInstructions) return lineups;

  const base = previousBase ?? player.aiProfile ?? DEFAULT_PLAYER_AI_PROFILE;
  let next: MatchRenderPlayer;
  if (!active) {
    next = { ...bare, aiProfile: base };
  } else {
    next = {
      ...bare,
      aiProfile: applyInstructionTendencies(base, active),
      instructions: active,
      aiProfileBase: base,
    };
    if (active.marking === "man") {
      const [assignment] = resolveMarkTargets(
        [toMarkingPlayer(next)],
        opponents.filter(isOnPitch).map(toMarkCandidate),
        {
          assigned: own
            .filter(
              (mate, mateIndex) => mateIndex !== index && isOnPitch(mate) && hasManOrder(mate),
            )
            .map((mate) => mate.markTargetId),
        },
      );
      next.markTargetId = assignment?.targetId ?? null;
    }
  }
  const lineup = own.map((mate, mateIndex) => (mateIndex === index ? next : mate));
  return side === "home" ? { ...lineups, homeLineup: lineup } : { ...lineups, awayLineup: lineup };
}

/** IA: one player's instructions as a client reads them, with the opponent a man order resolved to. */
export type ResolvedPlayerInstructions = PlayerInstructions & { markTargetId?: number | null };

/**
 * IA `GET /api/v1/matches/:id`: the instructions the players of a lineup
 * carry, keyed by userPlayerId. A man order has `markTargetId` (null = no
 * target, MM1); players without instructions are not in the map.
 */
export function readLineupInstructions(
  lineup: readonly MatchRenderPlayer[] | null | undefined,
): Record<string, ResolvedPlayerInstructions> {
  const result: Record<string, ResolvedPlayerInstructions> = {};
  for (const player of lineup ?? []) {
    if (!player?.instructions) continue;
    result[String(player.userPlayerId)] = {
      ...player.instructions,
      ...(hasManOrder(player) ? { markTargetId: player.markTargetId ?? null } : {}),
    };
  }
  return result;
}
