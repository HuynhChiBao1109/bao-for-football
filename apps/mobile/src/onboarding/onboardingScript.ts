import { lazyTexts, withTexts, type TKey } from '../i18n';
import type { StoryStep } from '../types';

/*
 * logic.md 1.9: the new-account opening ("Tiến đến đỉnh cao") and the prologue.
 * The words are in the dictionary, in both languages (i18n/locales/onboarding.ts);
 * this file holds their order, who speaks, and the people of the scripted play.
 * A text is read from the dictionary when it is shown, never while this file loads:
 *   scene(key)            scene card
 *   says(speaker, key)    a line of dialogue (the speaker is a name: the same in both languages)
 *   narration(key)        narration
 * Positions and timing of the scripted play live in onboardingTimeline.ts;
 * the names and captions it shows are below.
 */

function scene(text: TKey): StoryStep {
  return withTexts({ kind: 'scene' as const }, { text });
}

function says(speaker: string, text: TKey): StoryStep {
  return withTexts({ kind: 'line' as const, speaker }, { text });
}

function narration(text: TKey): StoryStep {
  return withTexts({ kind: 'narration' as const }, { text });
}

/** The key of the title: show it with `t(ONBOARDING_TITLE)`. */
export const ONBOARDING_TITLE: TKey = 'onboarding.title';

/** Before the play. */
export const OPENING_STEPS: StoryStep[] = [
  scene('onboarding.opening.01'),
  narration('onboarding.opening.02'),
  says('Isagi Yoichi', 'onboarding.opening.03'),
  says('Loki', 'onboarding.opening.04'),
  says('Caio Venturim', 'onboarding.opening.05'),
  says('Tiago Marlen', 'onboarding.opening.06'),
  says('Isagi Yoichi', 'onboarding.opening.07'),
  scene('onboarding.opening.08'),
  says('Dario Brask', 'onboarding.opening.09'),
  says('Oren Kastell', 'onboarding.opening.10'),
  scene('onboarding.opening.11'),
  narration('onboarding.opening.12'),
  says('Isagi Yoichi', 'onboarding.opening.13'),
  says('Loki', 'onboarding.opening.14'),
];

/** After the play, before the team set-up. */
export const CLOSING_STEPS: StoryStep[] = [
  says('Isagi Yoichi', 'onboarding.closing.01'),
  says('Loki', 'onboarding.closing.02'),
  narration('onboarding.closing.03'),
  narration('onboarding.closing.04'),
];

/**
 * logic.md 1.9 OB9: the prologue, right after the team is created (on the
 * club hub, before the guided tour). Its texts carry {hlv} = the manager's
 * name the player chose and {doi_nha} = the club's name, filled when shown.
 */
export const PROLOGUE_TITLE: TKey = 'onboarding.prologueTitle';
export const PROLOGUE_STEPS: StoryStep[] = [
  scene('onboarding.prologue.01'),
  narration('onboarding.prologue.02'),
  narration('onboarding.prologue.03'),
  narration('onboarding.prologue.04'),
  says('Kenny', 'onboarding.prologue.05'),
  narration('onboarding.prologue.06'),
  scene('onboarding.prologue.07'),
  narration('onboarding.prologue.08'),
  narration('onboarding.prologue.09'),
];
export const PROLOGUE_FINAL_LABEL: TKey = 'onboarding.prologueFinalLabel';

/** Button labels at the end of each dialogue (keys, as the titles). */
export const OPENING_FINAL_LABEL: TKey = 'onboarding.openingFinalLabel';
export const CLOSING_FINAL_LABEL: TKey = 'onboarding.closingFinalLabel';

const MATCH = {
  homeTeam: 'B4F',
  awayTeam: 'Steel Wall',
  /** Score before the last attack; the play adds one home goal. */
  homeScore: 2,
  awayScore: 2,
  clock: '90:00',
  /** One caption per beat of onboardingTimeline.ts. */
  captions: lazyTexts({
    setup: 'onboarding.caption.setup',
    carry: 'onboarding.caption.carry',
    eagle: 'onboarding.caption.eagle',
    receive: 'onboarding.caption.receive',
    tackle: 'onboarding.caption.tackle',
    dribble: 'onboarding.caption.dribble',
    grip: 'onboarding.caption.grip',
    shot: 'onboarding.caption.shot',
    celebration: 'onboarding.caption.celebration',
    end: 'onboarding.caption.end',
  }),
  goalLabel: 'Loki · Thunder Shot',
  /** Shirt names and numbers; ids and positions are fixed in the timeline. */
  home: {
    gk: { name: 'Dorian Kell', number: 1 },
    lcb: { name: 'Milan Quist', number: 4 },
    rcb: { name: 'Harlan Drew', number: 5 },
    lb: { name: 'Teo Kessler', number: 3 },
    rb: { name: 'Tiago Marlen', number: 2 },
    lcm: { name: 'Benji Lorne', number: 6 },
    rcm: { name: 'Gael Hollis', number: 8 },
    cam: { name: 'Isagi Yoichi', number: 10 },
    lw: { name: 'Caio Venturim', number: 7 },
    rw: { name: 'Quade Arden', number: 17 },
    st: { name: 'Loki', number: 9 },
  },
  away: {
    gk: { name: 'Oren Kastell', number: 1 },
    cb: { name: 'Dario Brask', number: 5 },
    cb2: { name: 'Sten Varg', number: 4 },
    lb: { name: 'Ivar Nord', number: 3 },
    rb: { name: 'Erik Falk', number: 2 },
    dm: { name: 'Mats Ek', number: 6 },
    lcm: { name: 'Leif Rune', number: 8 },
    rcm: { name: 'Arne Dahl', number: 14 },
    lw: { name: 'Bjorn Sallo', number: 11 },
    rw: { name: 'Kai Lund', number: 7 },
    st: { name: 'Rurik Hale', number: 9 },
  },
} as const;

/**
 * The scripted play: scoreboard, captions and the people on the pitch.
 * `captions`, `continueLabel` and `skipLabel` are read from the dictionary on each access.
 */
export const ONBOARDING_MATCH = withTexts(MATCH, {
  continueLabel: 'onboarding.playContinue',
  skipLabel: 'common.skip',
});

/** "Ngạc nhiên" → "ngac-nhien" (same as the server's story parser). */
function emotionId(value: string): string | null {
  const id = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
    .replace(/[\s_-]+/g, '-')
    .replace(/[^a-z0-9-]/g, '');
  return id || null;
}

/**
 * Reads one line of a script written in the story.md notation: "[Cảnh: …]" is a scene,
 * "**Tên:** …" a line, the rest narration (as the server's story parser). The scripts
 * above no longer pass through it: their words are in the dictionary.
 */
export function parseScriptLine(line: string): StoryStep | null {
  const text = line.trim();
  if (!text) return null;
  const sceneCard = /^\[\s*c[aả]nh\s*:\s*(.*?)\s*\]$/iu.exec(text.normalize('NFC'));
  if (sceneCard) return { kind: 'scene', text: sceneCard[1] };
  const dialogue = /^\*\*\s*([^*]+?)\s*(?::\s*\*\*|\*\*\s*:)\s*(.*)$/u.exec(text);
  if (dialogue && dialogue[1].trim()) {
    // logic.md 1.8 S14: "**Kenny (cười):** …" names an emotion; the speaker is "Kenny".
    const named = /^(.*?)\s*\(\s*([^()]*?)\s*\)$/u.exec(dialogue[1].trim());
    const speaker = named && named[1].trim() ? named[1].trim() : dialogue[1].trim();
    const emotion = named && named[1].trim() ? emotionId(named[2]) : null;
    const line = { kind: 'line' as const, speaker, text: dialogue[2].trim() };
    return emotion ? { ...line, emotion } : line;
  }
  const wrapped = /^([*_])(?!\1)(.+)\1$/u.exec(text);
  return { kind: 'narration', text: wrapped ? wrapped[2].trim() : text };
}

export function parseScript(script: string): StoryStep[] {
  return script
    .split(/\r?\n/)
    .map(parseScriptLine)
    .filter((step): step is StoryStep => step !== null);
}

