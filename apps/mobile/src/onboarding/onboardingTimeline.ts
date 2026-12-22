import { EPlayerSkill } from '../enums/skill';
import type { MatchPitchPlayer, MatchSnapshot } from '../types';
import { ONBOARDING_MATCH } from './onboardingScript';

/*
 * logic.md 1.9 OB3: the scripted last attack of the opening. Not simulated:
 * a fixed list of match frames, played on the real pitch by useMatchMotion
 * (skill charge and release, trails, goal overlay all come from the match
 * view). Edit the spots below to change the play; names and captions are in
 * onboardingScript.ts.
 *
 * Pitch units as in the engine: x 0–100 across, y 0–100 goal to goal.
 * REDLOCK (home) attacks the goal at y = 4; its own goal is at y = 96.
 */

export type OnboardingBeat =
  | 'setup'
  | 'carry'
  | 'eagle'
  | 'receive'
  | 'tackle'
  | 'dribble'
  | 'grip'
  | 'shot'
  | 'celebration'
  | 'end';

export const ONBOARDING_BEATS: readonly OnboardingBeat[] = [
  'setup',
  'carry',
  'eagle',
  'receive',
  'tackle',
  'dribble',
  'grip',
  'shot',
  'celebration',
  'end',
];

export type OnboardingFrame = MatchSnapshot & { beat: OnboardingBeat; caption: string };

/** Engine event codes (EMatchEvent) used by the play. */
const EVENT = {
  MATCH_END: 6,
  GOAL: 7,
  PASS: 35,
  DRIBBLE: 39,
  SKILL_USED: 41,
  TACKLE: 42,
} as const;

type Spot = { x: number; y: number };
type HomeKey = keyof typeof ONBOARDING_MATCH.home;
type AwayKey = keyof typeof ONBOARDING_MATCH.away;
type PlayerKey = `home.${HomeKey}` | `away.${AwayKey}`;

const POSITIONS: Record<PlayerKey, string> = {
  'home.gk': 'GK',
  'home.lcb': 'CB',
  'home.rcb': 'CB',
  'home.lb': 'LB',
  'home.rb': 'RB',
  'home.lcm': 'CM',
  'home.rcm': 'CM',
  'home.cam': 'CAM',
  'home.lw': 'LW',
  'home.rw': 'RW',
  'home.st': 'ST',
  'away.gk': 'GK',
  'away.cb': 'CB',
  'away.cb2': 'CB',
  'away.lb': 'LB',
  'away.rb': 'RB',
  'away.dm': 'CDM',
  'away.lcm': 'CM',
  'away.rcm': 'CM',
  'away.lw': 'LW',
  'away.rw': 'RW',
  'away.st': 'ST',
};

/** Ids on the pitch: "home.cam" → "onb-home-cam". */
export function onboardingPlayerId(key: PlayerKey) {
  return `onb-${key.replace('.', '-')}`;
}

export const ISAGI = onboardingPlayerId('home.cam');
export const LOKI = onboardingPlayerId('home.st');
export const BRASK = onboardingPlayerId('away.cb');
export const OREN = onboardingPlayerId('away.gk');

/** Where everyone stands when the counter starts: Bức Tường Thép massed in our half. */
const KICK_OFF_SPOTS: Record<PlayerKey, Spot> = {
  'home.gk': { x: 50, y: 94 },
  'home.lcb': { x: 40, y: 84 },
  'home.rcb': { x: 60, y: 84 },
  'home.lb': { x: 18, y: 78 },
  'home.rb': { x: 82, y: 74 },
  'home.lcm': { x: 36, y: 70 },
  'home.rcm': { x: 62, y: 72 },
  'home.cam': { x: 50, y: 62 },
  'home.lw': { x: 20, y: 56 },
  'home.rw': { x: 80, y: 54 },
  'home.st': { x: 62, y: 47 },
  'away.gk': { x: 50, y: 7 },
  'away.cb': { x: 38, y: 24 },
  'away.cb2': { x: 44, y: 46 },
  'away.lb': { x: 72, y: 47 },
  'away.rb': { x: 24, y: 46 },
  'away.dm': { x: 56, y: 56 },
  'away.lcm': { x: 36, y: 64 },
  'away.rcm': { x: 66, y: 66 },
  'away.lw': { x: 78, y: 76 },
  'away.rw': { x: 22, y: 74 },
  'away.st': { x: 50, y: 80 },
};

/** Full rage bars of the four who cast in the play (logic.md 8.4): the ring shows "ready". */
const READY_SKILLS: Partial<Record<PlayerKey, number[]>> = {
  'home.cam': [EPlayerSkill.EAGLE_EYE],
  'home.st': [EPlayerSkill.LIGHTNING_DRIBBLE, EPlayerSkill.SHOOT_THUNDER],
  'away.cb': [EPlayerSkill.TANK_TACKLE],
  'away.gk': [EPlayerSkill.IRON_GRIP],
};

type BeatSpec = {
  beat: OnboardingBeat;
  /** Play time of the frame (ms), before any skill charge. */
  durationMs: number;
  /** Who moved, and where to; everybody else stays where the last beat left him. */
  moves: Partial<Record<PlayerKey, Spot>>;
  ball: Spot & { owner: PlayerKey | null; path?: Spot[] };
  highlight: {
    event: number | null;
    actor?: PlayerKey;
    secondary?: PlayerKey;
    skill?: number;
    teamSide?: 'home' | 'away';
    passStyle?: string;
  };
  /** The skill drawn on the ball's flight (trail / curve). */
  ballSkill?: number;
  /** The token shows this skill's badge. */
  casting?: { player: PlayerKey; skill: number };
  matchStep?: MatchSnapshot['matchStep'];
  /** Home goals after this beat. */
  homeScore?: number;
};

/** Where the Thunder Shot meets the Iron Grip arms: they break once the ball passes this line. */
export const GRIP_IMPACT_Y = 7.6;
/** Centre and width (pitch x units) of the Iron Grip arms; their depth is width / 2.5. */
export const GRIP_BOX = { x: 50, y: 5.5, width: 36 } as const;

const SHOT_FROM: Spot = { x: 50.4, y: 12.6 };
const SHOT_PATH: Spot[] = [
  { x: 51, y: 9.5 },
  { x: 51.8, y: 6 },
];
const SHOT_TO: Spot = { x: 52.6, y: 1.8 };

/** The ten beats of the play (a–f of the brief), in order. */
const BEATS: BeatSpec[] = [
  {
    // a. Counter-attack set-up: Isagi has won the ball in our half. Short pause.
    beat: 'setup',
    durationMs: 1100,
    moves: {
      'home.cam': { x: 50, y: 61 },
      'home.st': { x: 61.5, y: 46 },
      'home.lw': { x: 20, y: 54.5 },
      'home.rw': { x: 80, y: 52.5 },
      'away.dm': { x: 55, y: 58 },
      'away.st': { x: 50, y: 78.5 },
      'away.lw': { x: 77, y: 74.5 },
      'away.rw': { x: 23, y: 72.5 },
      'away.lcm': { x: 37, y: 63 },
      'away.rcm': { x: 65, y: 64.5 },
    },
    ball: { x: 50, y: 60, owner: 'home.cam' },
    highlight: { event: null, actor: 'home.cam', teamSide: 'home' },
  },
  {
    // b. Isagi carries it past the first man; Loki starts his run.
    beat: 'carry',
    durationMs: 900,
    moves: {
      'home.cam': { x: 46, y: 55 },
      'home.st': { x: 60, y: 41 },
      'home.lw': { x: 21, y: 50 },
      'home.rw': { x: 79, y: 48 },
      'home.rb': { x: 82, y: 70 },
      'home.lcm': { x: 38, y: 66 },
      'home.rcm': { x: 60, y: 68 },
      'away.dm': { x: 52, y: 57.5 },
      'away.cb2': { x: 45, y: 44.5 },
      'away.lb': { x: 70.5, y: 45.5 },
      'away.rb': { x: 26, y: 45 },
      'away.cb': { x: 40, y: 24 },
      'away.lcm': { x: 39, y: 61 },
      'away.rcm': { x: 62, y: 62 },
    },
    ball: { x: 45.8, y: 54, owner: 'home.cam' },
    highlight: { event: EVENT.DRIBBLE, actor: 'home.cam', teamSide: 'home' },
  },
  {
    // b. Eagle Eye: a through ball that threads the back line and lands in Loki's stride.
    beat: 'eagle',
    durationMs: 1700,
    moves: {
      'home.cam': { x: 46.5, y: 52.5 },
      'home.st': { x: 58, y: 29.5 },
      'home.lw': { x: 23, y: 44 },
      'home.rw': { x: 76, y: 42 },
      'home.rb': { x: 80, y: 63 },
      'home.lcm': { x: 40, y: 62 },
      'home.rcm': { x: 58, y: 64 },
      'away.gk': { x: 50, y: 8 },
      'away.cb': { x: 46, y: 23.5 },
      'away.cb2': { x: 47.5, y: 40.5 },
      'away.lb': { x: 66, y: 41 },
      'away.rb': { x: 29, y: 41.5 },
      'away.dm': { x: 50, y: 55 },
      'away.lcm': { x: 41, y: 57 },
      'away.rcm': { x: 59, y: 57 },
      'away.st': { x: 50, y: 74 },
      'away.lw': { x: 75, y: 70 },
      'away.rw': { x: 25, y: 68 },
    },
    ball: {
      x: 57,
      y: 28,
      owner: null,
      path: [
        { x: 48.5, y: 48 },
        { x: 51.5, y: 41.5 },
        { x: 54.5, y: 34.5 },
      ],
    },
    highlight: {
      event: EVENT.PASS,
      actor: 'home.cam',
      secondary: 'home.st',
      skill: EPlayerSkill.EAGLE_EYE,
      teamSide: 'home',
      passStyle: 'through',
    },
    ballSkill: EPlayerSkill.EAGLE_EYE,
    casting: { player: 'home.cam', skill: EPlayerSkill.EAGLE_EYE },
  },
  {
    // c. Loki takes it in stride.
    beat: 'receive',
    durationMs: 600,
    moves: {
      'home.st': { x: 56.6, y: 26 },
      'home.cam': { x: 47, y: 50 },
      'home.lw': { x: 24, y: 41 },
      'home.rw': { x: 74, y: 39 },
      'home.rb': { x: 79, y: 60 },
      'away.gk': { x: 50, y: 8.5 },
      'away.cb': { x: 50, y: 22.5 },
      'away.cb2': { x: 49, y: 37.5 },
      'away.lb': { x: 63, y: 38 },
      'away.rb': { x: 31, y: 38.5 },
    },
    ball: { x: 56.4, y: 25, owner: 'home.st' },
    highlight: { event: EVENT.DRIBBLE, actor: 'home.st', teamSide: 'home' },
  },
  {
    // c. Brask charges in with Tank Tackle.
    beat: 'tackle',
    durationMs: 700,
    moves: {
      'home.st': { x: 55.8, y: 24 },
      'home.cam': { x: 47.5, y: 47 },
      'home.lw': { x: 25, y: 38 },
      'home.rw': { x: 72, y: 36 },
      'home.rb': { x: 78, y: 57 },
      'away.gk': { x: 50, y: 9 },
      'away.cb': { x: 54, y: 22.6 },
      'away.cb2': { x: 50.5, y: 34.5 },
      'away.lb': { x: 61, y: 35 },
      'away.rb': { x: 33, y: 35.5 },
    },
    ball: { x: 55.6, y: 23.2, owner: 'home.st' },
    highlight: {
      event: EVENT.TACKLE,
      actor: 'away.cb',
      secondary: 'home.st',
      skill: EPlayerSkill.TANK_TACKLE,
      teamSide: 'away',
    },
    casting: { player: 'away.cb', skill: EPlayerSkill.TANK_TACKLE },
  },
  {
    // d. Lightning Dribble round Brask: one on one with Oren.
    beat: 'dribble',
    durationMs: 900,
    moves: {
      'home.st': { x: 51.2, y: 14.4 },
      'home.cam': { x: 48, y: 43 },
      'home.lw': { x: 27, y: 32 },
      'home.rw': { x: 69, y: 30 },
      'home.rb': { x: 77, y: 53 },
      // Oren steps back onto his line: the arms grow from where he stands.
      'away.gk': { x: 50, y: 8 },
      'away.cb': { x: 57, y: 24.5 },
      'away.cb2': { x: 51, y: 29 },
      'away.lb': { x: 59, y: 30 },
      'away.rb': { x: 35, y: 31 },
    },
    ball: {
      x: 50.6,
      y: 13.6,
      owner: 'home.st',
      path: [
        { x: 58.5, y: 21.5 },
        { x: 56, y: 18 },
        { x: 52.5, y: 15.5 },
      ],
    },
    highlight: {
      event: EVENT.DRIBBLE,
      actor: 'home.st',
      secondary: 'away.cb',
      skill: EPlayerSkill.LIGHTNING_DRIBBLE,
      teamSide: 'home',
    },
    ballSkill: EPlayerSkill.LIGHTNING_DRIBBLE,
    casting: { player: 'home.st', skill: EPlayerSkill.LIGHTNING_DRIBBLE },
  },
  {
    // e. Oren casts Iron Grip: two arms spread across the goal (drawn by OnboardingPlay).
    beat: 'grip',
    durationMs: 1000,
    moves: {
      'home.st': { x: 50.8, y: 13.4 },
      'home.cam': { x: 48.5, y: 39 },
      'home.lw': { x: 29, y: 28 },
      'home.rw': { x: 66, y: 26 },
      'home.rb': { x: 76, y: 49 },
      'away.cb': { x: 55.5, y: 21 },
      'away.cb2': { x: 51.5, y: 25 },
      'away.lb': { x: 57.5, y: 26.5 },
      'away.rb': { x: 37, y: 27 },
    },
    ball: { ...SHOT_FROM, owner: 'home.st' },
    highlight: {
      event: EVENT.SKILL_USED,
      actor: 'home.st',
      // Iron Grip's caster is the secondary player (useMatchMotion SECONDARY_CASTER_SKILLS).
      secondary: 'away.gk',
      skill: EPlayerSkill.IRON_GRIP,
      teamSide: 'away',
    },
    casting: { player: 'away.gk', skill: EPlayerSkill.IRON_GRIP },
  },
  {
    // f. Thunder Shot: it smashes the arms and hits the net.
    beat: 'shot',
    durationMs: 650,
    moves: {
      'home.st': { x: 50.6, y: 12.2 },
      'home.cam': { x: 48.5, y: 37 },
      'home.lw': { x: 30, y: 25.5 },
      'home.rw': { x: 64.5, y: 23.5 },
      'home.rb': { x: 75, y: 47 },
      'away.cb': { x: 54.5, y: 18.5 },
      'away.cb2': { x: 51.5, y: 23 },
    },
    ball: { ...SHOT_TO, owner: null, path: SHOT_PATH },
    highlight: {
      event: EVENT.GOAL,
      actor: 'home.st',
      secondary: 'away.gk',
      skill: EPlayerSkill.SHOOT_THUNDER,
      teamSide: 'home',
    },
    ballSkill: EPlayerSkill.SHOOT_THUNDER,
    casting: { player: 'home.st', skill: EPlayerSkill.SHOOT_THUNDER },
  },
  {
    // f. 3–2: the celebration.
    beat: 'celebration',
    durationMs: 1800,
    matchStep: 'goal_celebration',
    homeScore: ONBOARDING_MATCH.homeScore + 1,
    moves: {
      'home.st': { x: 64, y: 12 },
      'home.lw': { x: 58, y: 16 },
      'home.rw': { x: 66, y: 15 },
      'home.cam': { x: 56, y: 26 },
      'home.rb': { x: 70, y: 30 },
      'away.gk': { x: 48, y: 6.5 },
      'away.cb': { x: 53, y: 17 },
    },
    ball: { ...SHOT_TO, owner: null },
    highlight: { event: EVENT.GOAL, actor: 'home.st', teamSide: 'home' },
  },
  {
    // The final whistle.
    beat: 'end',
    durationMs: 1300,
    matchStep: 'full_time',
    moves: {
      'home.st': { x: 63, y: 13 },
      'home.lw': { x: 60, y: 15 },
      'home.rw': { x: 65, y: 16 },
      'home.cam': { x: 59, y: 19 },
    },
    ball: { ...SHOT_TO, owner: null },
    highlight: { event: EVENT.MATCH_END, teamSide: 'home' },
  },
];

const PLAYER_KEYS = Object.keys(KICK_OFF_SPOTS) as PlayerKey[];

function nameOf(key: PlayerKey) {
  const [side, slot] = key.split('.') as ['home' | 'away', string];
  const roster = ONBOARDING_MATCH[side] as Record<string, { name: string; number: number }>;
  return roster[slot];
}

function buildPlayers(
  side: 'home' | 'away',
  spots: Record<PlayerKey, Spot>,
  owner: PlayerKey | null,
  casting: BeatSpec['casting'],
  spent: Set<string>,
): MatchPitchPlayer[] {
  return PLAYER_KEYS.filter((key) => key.startsWith(`${side}.`)).map((key) => {
    const { name, number } = nameOf(key);
    const skills = READY_SKILLS[key] ?? [];
    return {
      id: onboardingPlayerId(key),
      name,
      position: POSITIONS[key],
      jerseyNumber: number,
      teamSide: side,
      x: spots[key].x,
      y: spots[key].y,
      hasBall: owner === key,
      activeSkill: casting?.player === key ? casting.skill : null,
      skills,
      skillCharges: skills.map((skill) => ({
        skill,
        charge: spent.has(`${key}:${skill}`) ? 0 : 100,
      })),
    };
  });
}

function idOrNull(key: PlayerKey | undefined) {
  return key ? onboardingPlayerId(key) : null;
}

/**
 * The frames of the play, frame ids 1, 2, 3… (useMatchMotion interpolates
 * only between consecutive ids). Frame 1 is the still set-up shown at once;
 * each later frame is one beat.
 */
export function buildOnboardingFrames(): OnboardingFrame[] {
  const { captions, clock, awayScore } = ONBOARDING_MATCH;
  const spots = { ...KICK_OFF_SPOTS };
  const spent = new Set<string>();
  let homeScore: number = ONBOARDING_MATCH.homeScore;
  let ball: Spot = { x: 50, y: 61 };

  const frame = (
    frameId: number,
    spec: Pick<BeatSpec, 'beat' | 'durationMs' | 'highlight' | 'ballSkill' | 'casting' | 'matchStep'> & {
      ball: BeatSpec['ball'];
    },
    from: Spot,
  ): OnboardingFrame => ({
    frameId,
    tick: frameId,
    durationMs: spec.durationMs,
    matchStep: spec.matchStep ?? 'play',
    minute: 90,
    second: 90 * 60,
    displaySecond: 90 * 60,
    clockLabel: clock,
    homeScore,
    awayScore,
    possession: 'home',
    ball: {
      x: spec.ball.x,
      y: spec.ball.y,
      fromX: from.x,
      fromY: from.y,
      ownerPlayerId: idOrNull(spec.ball.owner ?? undefined),
      ownerSide: spec.ball.owner ? (spec.ball.owner.startsWith('home') ? 'home' : 'away') : null,
      trajectory: spec.ball.path?.map((point) => ({ ...point })),
      skillTrajectory: spec.ballSkill ?? null,
    },
    highlight: {
      event: spec.highlight.event,
      label: spec.beat === 'shot' || spec.beat === 'celebration' ? ONBOARDING_MATCH.goalLabel : captions[spec.beat],
      teamSide: spec.highlight.teamSide ?? null,
      actorPlayerId: idOrNull(spec.highlight.actor),
      secondaryPlayerId: idOrNull(spec.highlight.secondary),
      skill: spec.highlight.skill ?? null,
      passStyle: spec.highlight.passStyle ?? null,
    },
    homePlayers: buildPlayers('home', spots, spec.ball.owner, spec.casting, spent),
    awayPlayers: buildPlayers('away', spots, spec.ball.owner, spec.casting, spent),
    beat: spec.beat,
    caption: captions[spec.beat],
  });

  const frames: OnboardingFrame[] = [
    frame(
      1,
      {
        beat: 'setup',
        durationMs: 0,
        ball: { ...ball, owner: 'home.cam' },
        highlight: { event: null, actor: 'home.cam', teamSide: 'home' },
      },
      ball,
    ),
  ];

  BEATS.forEach((spec, index) => {
    Object.assign(spots, spec.moves);
    if (spec.homeScore !== undefined) homeScore = spec.homeScore;
    const from = ball;
    frames.push(frame(index + 2, spec, from));
    ball = { x: spec.ball.x, y: spec.ball.y };
    // A skill is spent once its beat has played: the bar is empty from the next frame on.
    if (spec.casting) spent.add(`${spec.casting.player}:${spec.casting.skill}`);
  });

  return frames;
}

/** Total play time (ms) without the skill charges, for tests and docs. */
export function onboardingPlayMs(frames: OnboardingFrame[] = buildOnboardingFrames()) {
  return frames.reduce((sum, item) => sum + Number(item.durationMs ?? 0), 0);
}

/** Where the shot crosses GRIP_IMPACT_Y (pitch units), to aim the cracks. */
export function gripImpactPoint(): Spot {
  const path = [SHOT_FROM, ...SHOT_PATH, SHOT_TO];
  for (let index = 1; index < path.length; index += 1) {
    const from = path[index - 1];
    const to = path[index];
    if ((from.y - GRIP_IMPACT_Y) * (to.y - GRIP_IMPACT_Y) <= 0 && from.y !== to.y) {
      const share = (from.y - GRIP_IMPACT_Y) / (from.y - to.y);
      return { x: from.x + (to.x - from.x) * share, y: GRIP_IMPACT_Y };
    }
  }
  return { x: SHOT_TO.x, y: GRIP_IMPACT_Y };
}
