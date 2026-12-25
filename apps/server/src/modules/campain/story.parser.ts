/**
 * logic.md 1.8 S3: reads story.md. Pure (no file system), so it is easy to test.
 *
 *   # Chương 1: Tên chương
 *   ## Màn 1: Tên màn
 *   ```man
 *   doi_thu: tu_sinh            (or: tour vietnam 3)
 *   ten_doi: Red Star Academy
 *   quoc_gia: vietnam
 *   suc_manh: 58
 *   so_do: 4-3-3
 *   ngoi_sao: Loki
 *   ket_qua: thang              (or: khong_thua)
 *   cach_biet: 2
 *   giu_sach_luoi: co
 *   ghi_ban_toi_thieu: 2
 *   nguoi_ghi_ban: Loki
 *   nguoc_dong: co
 *   thuong: 1500000
 *   the: training_card_s
 *   cau_thu: Tiago Marlen       (S13: a special player joins on the first clear)
 *   nhan_vat: Leo Baxter (ST)   (S17: ordinary players of the opponent with a name of their own)
 *   chac_thang: co              (S15: the manager cannot lose this match; a number: wins by at least that many)
 *   can_cau_thu: Hao Steven     (S16: he must be in the starting XI)
 *   can_nang_chi_so: co         (S18: a stat point must have been spent on a player)
 *   ```
 *   ```sao                       (0–2 blocks, S10: a star of the opponent)
 *   ten: Leo Baxter
 *   vi_tri: ST
 *   suc_manh: 72
 *   skill: shoot-thunder
 *   gioi_thieu: Chân sút số một của đội.
 *   ```
 *   ### Mở đầu / ### Thắng / ### Thua
 *     every non-empty line is one step (S11):
 *     [Cảnh: Sân tập, 6 giờ sáng]   scene card
 *     **Bà Lan:** Cậu là HLV mới?   dialogue line
 *     anything else                  narration
 *     {doi_nha}                      the user's team name (filled when shown)
 *     {hlv}                          the coach's name (teams.manager_name; a team without one
 *                                    uses the account's name), also in speaker names: **{hlv}:** …
 *
 * HTML comments (<!-- … -->) are ignored, so the guide can live in the file.
 */
import { EPlayerSkill, getPlayerSkillSlug } from "../player/enum/player-skill.enum";
import { isSkillAllowedForRole } from "../match/match-skills.util";
import { findShopItem } from "../shop/shop.catalogue";
import { resolveManagerName, type ManagerNameLanguage } from "../team/team-name.util";
import type { StoryCustomStar, StoryNamedPlayer } from "./entities/generated-team.entity";
import { isFormationLabel } from "./generated-team.util";
import { TOUR_COUNTRIES, getTourTeamSpecs } from "./tour.config";

/**
 * logic.md 1.8 S11: one click of the story dialogue. S14: a line may name an
 * emotion ("**Hannah (vui):** …"); story.art.ts adds the portrait of the
 * speaker and the background of the scene card when story/art has them.
 */
export type StoryStep =
  | { kind: "scene"; text: string; background?: string | null }
  | { kind: "line"; speaker: string; text: string; emotion?: string | null; portrait?: string | null }
  | { kind: "narration"; text: string };

export type StoryObjective = {
  result: "win" | "not_lose";
  goalDiff: number | null;
  cleanSheet: boolean;
  minGoals: number | null;
  scorer: string | null;
  comeback: boolean;
};

export type StoryOpponent =
  | { kind: "tour"; countrySlug: string; teamIndex: number; customStars: StoryCustomStar[] }
  | {
      kind: "generated";
      name: string | null;
      countrySlug: string;
      strength: number;
      formation: string | null;
      stars: string[];
      customStars: StoryCustomStar[];
      /** S17 */
      namedPlayers: StoryNamedPlayer[];
    };

export type StoryStage = {
  /** "chuong-1/man-2" (or chapter/explicit `ma`). */
  key: string;
  chapterKey: string;
  /** 0-based order inside the chapter. */
  index: number;
  title: string;
  intro: string;
  winText: string;
  loseText: string;
  /** S11: the same texts as steps (scene / dialogue line / narration). */
  introSteps: StoryStep[];
  winSteps: StoryStep[];
  loseSteps: StoryStep[];
  opponent: StoryOpponent;
  objective: StoryObjective;
  reward: number;
  card: string | null;
  /**
   * S13: name of a template player (players.name) the user gets on the first
   * clear, like a gacha pull. Whether the name exists is checked against the
   * database by GameModesService (the parser has no database).
   */
  rewardPlayer: string | null;
  /** S15: the engine sees to it that the user's team wins this match by at least this many goals. */
  assuredWinBy: number | null;
  /** S16: name of the player who must start for the user until the stage is cleared. */
  requiredPlayer: string | null;
  /** S18: a stat point must have been spent on one of the user's players until the stage is cleared. */
  requiresUpgrade: boolean;
  line: number;
};

export type StoryChapter = {
  key: string;
  index: number;
  title: string;
  stages: StoryStage[];
  line: number;
};

export type StoryIssue = {
  level: "error" | "warning";
  line: number;
  chapter: string | null;
  stage: string | null;
  message: string;
};

export type ParsedStory = { chapters: StoryChapter[]; issues: StoryIssue[] };

export const STORY_DEFAULTS = Object.freeze({
  strength: 60,
  minStrength: 30,
  maxStrength: 99,
  countrySlug: "vietnam",
  maxReward: 1_000_000_000,
  /** S10: at most this many ```sao blocks per stage. */
  maxCustomStars: 2,
  /** S15: the widest win a stage may promise. */
  maxAssuredWin: 5,
  /** S10: a star without suc_manh plays this much above his team. */
  starStrengthLift: 8,
});

/** S10: positions a ```sao star may take (aliases on the right). */
const STAR_POSITIONS = new Set(["GK", "CB", "LB", "RB", "LWB", "RWB", "CDM", "CM", "CAM", "LM", "RM", "LW", "RW", "ST"]);
const STAR_POSITION_ALIASES: Record<string, string> = { DM: "CDM", AM: "CAM", CF: "ST", SS: "ST" };

const STAR_KEY_ALIASES: Record<string, "name" | "position" | "strength" | "skill" | "intro"> = {
  ten: "name",
  name: "name",
  vi_tri: "position",
  position: "position",
  suc_manh: "strength",
  strength: "strength",
  skill: "skill",
  ky_nang: "skill",
  gioi_thieu: "intro",
  intro: "intro",
};

/** "shoot-thunder", "Shoot Thunder", "shoot_thunder", "1" → the skill, or null. */
export function resolveSkillSlug(value: string): EPlayerSkill | null {
  const text = value.trim().toLowerCase().replace(/[\s_]+/g, "-");
  const skills = Object.values(EPlayerSkill).filter((item): item is EPlayerSkill => typeof item === "number");
  if (/^\d+$/.test(text)) return skills.find((skill) => skill === Number(text)) ?? null;
  return skills.find((skill) => getPlayerSkillSlug(skill) === text) ?? null;
}

/**
 * S14: "Hannah (vui)" → speaker "Hannah", emotion "vui"; "Ông Dalton (ngạc nhiên)"
 * → "ngac-nhien" (no diacritics, words joined by "-"). No brackets: no emotion.
 */
export function splitSpeakerEmotion(raw: string): { speaker: string; emotion: string | null } {
  const text = raw.trim();
  const match = /^(.*?)\s*\(\s*([^()]*?)\s*\)$/.exec(text);
  if (!match || !match[1].trim()) return { speaker: text, emotion: null };
  const emotion = normalizeToken(match[2]).replace(/_/g, "-").replace(/[^a-z0-9-]/g, "");
  return { speaker: match[1].trim(), emotion: emotion || null };
}

/** S11: "[Cảnh: …]" is a scene, "**Tên:** …" a dialogue line, the rest narration. */
export function parseStoryStep(line: string): StoryStep | null {
  const text = line.trim();
  if (!text) return null;
  const scene = /^\[\s*c[aả]nh\s*:\s*(.*?)\s*\]$/i.exec(text);
  if (scene) return { kind: "scene", text: scene[1] };
  // "**Tên:** lời" or "**Tên**: lời" (the colon is required, so "**Rầm!** …" stays narration).
  const dialogue = /^\*\*\s*([^*]+?)\s*(?::\s*\*\*|\*\*\s*:)\s*(.*)$/.exec(text);
  if (dialogue && dialogue[1].trim()) {
    const { speaker, emotion } = splitSpeakerEmotion(dialogue[1]);
    const line = { kind: "line" as const, speaker, text: dialogue[2].trim() };
    return emotion ? { ...line, emotion } : line;
  }
  // A whole line wrapped in *…* or _…_ is still narration, without the marks.
  const wrapped = /^([*_])(?!\1)(.+)\1$/.exec(text);
  return { kind: "narration", text: wrapped ? wrapped[2].trim() : text };
}

/**
 * S11: "{doi_nha}" (also {doi_nha_cua_ban}, {team}) → the user's team name;
 * "{hlv}" (also {manager}) → the coach's name. logic.md 1.9 OB7: the team's
 * coach name, else the account's name, else the plain word of `language`
 * (resolveManagerName decides; there is no default name).
 */
export function fillStoryPlaceholders(
  text: string,
  values: {
    teamName?: string | null;
    managerName?: string | null;
    userName?: string | null;
    language?: ManagerNameLanguage;
  },
): string {
  const team = values.teamName?.trim();
  const manager = resolveManagerName(values);
  const withTeam = team ? text.replace(/\{\s*(doi_nha|doi_nha_cua_ban|team)\s*\}/gi, () => team) : text;
  return withTeam.replace(/\{\s*(hlv|manager)\s*\}/gi, () => manager);
}

/** "Màn Đầu" → "man_dau": no diacritics, lower case, words joined by "_". */
export function normalizeToken(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, "_");
}

function slugify(value: string): string {
  return normalizeToken(value).replace(/_/g, "-").replace(/[^a-z0-9-]/g, "").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

const KEY_ALIASES: Record<string, string> = {
  ma: "key",
  key: "key",
  doi_thu: "opponent",
  opponent: "opponent",
  ten_doi: "teamName",
  team_name: "teamName",
  quoc_gia: "country",
  country: "country",
  suc_manh: "strength",
  strength: "strength",
  so_do: "formation",
  formation: "formation",
  ngoi_sao: "stars",
  stars: "stars",
  ket_qua: "result",
  muc_tieu: "result",
  result: "result",
  cach_biet: "goalDiff",
  goal_diff: "goalDiff",
  giu_sach_luoi: "cleanSheet",
  clean_sheet: "cleanSheet",
  ghi_ban_toi_thieu: "minGoals",
  min_goals: "minGoals",
  nguoi_ghi_ban: "scorer",
  scorer: "scorer",
  nguoc_dong: "comeback",
  comeback: "comeback",
  thuong: "reward",
  reward: "reward",
  the: "card",
  card: "card",
  cau_thu: "rewardPlayer",
  thuong_cau_thu: "rewardPlayer",
  reward_player: "rewardPlayer",
  nhan_vat: "namedPlayers",
  named_players: "namedPlayers",
  chac_thang: "assuredWin",
  assured_win: "assuredWin",
  can_cau_thu: "requiredPlayer",
  required_player: "requiredPlayer",
  can_nang_chi_so: "requiresUpgrade",
  requires_upgrade: "requiresUpgrade",
};

const SECTION_ALIASES: Record<string, "intro" | "win" | "lose"> = {
  mo_dau: "intro",
  gioi_thieu: "intro",
  intro: "intro",
  thang: "win",
  chien_thang: "win",
  win: "win",
  thua: "lose",
  that_bai: "lose",
  lose: "lose",
};

const YES = new Set(["co", "yes", "true", "1", "x"]);

function resolveCountrySlug(value: string): string | null {
  const token = normalizeToken(value);
  const country = TOUR_COUNTRIES.find(
    (item) => normalizeToken(item.slug) === token || normalizeToken(item.label) === token,
  );
  return country?.slug ?? null;
}

/** "1.500.000", "1,500,000", "1500000", "1.5tr" → 1 500 000. */
export function parseMoney(value: string): number | null {
  const text = normalizeToken(value).replace(/_/g, "");
  const million = /^(\d+(?:[.,]\d+)?)(tr|trieu|m)$/.exec(text);
  if (million) return Math.round(Number(million[1].replace(",", ".")) * 1_000_000);
  const digits = text.replace(/[.,]/g, "");
  return /^\d+$/.test(digits) ? Number(digits) : null;
}

function parseInteger(value: string): number | null {
  const text = value.trim();
  return /^-?\d+$/.test(text) ? Number(text) : null;
}

/** Blank out HTML comments, keeping line numbers. */
function stripComments(text: string): string {
  return text.replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[^\n]/g, ""));
}

type DraftSetting = { key: string; value: string; line: number };

type DraftStage = {
  title: string;
  numberLabel: number | null;
  line: number;
  settings: DraftSetting[];
  hasBlock: boolean;
  /** S10: one entry per ```sao block. */
  stars: Array<{ line: number; settings: DraftSetting[] }>;
  sections: Record<"intro" | "win" | "lose", Array<{ text: string; line: number }>>;
};

type DraftChapter = { key: string; title: string; line: number; stages: DraftStage[] };

export function parseStory(source: string): ParsedStory {
  const lines = stripComments(source.replace(/\r\n?/g, "\n")).split("\n");
  const issues: StoryIssue[] = [];
  const drafts: DraftChapter[] = [];
  let chapter: DraftChapter | null = null;
  let stage: DraftStage | null = null;
  let section: "intro" | "win" | "lose" | null = null;
  let inBlock = false;
  let blockKind: "man" | "sao" = "man";
  let starDraft: { line: number; settings: DraftSetting[] } | null = null;

  lines.forEach((raw, index) => {
    const line = index + 1;
    const text = raw.trimEnd();
    if (inBlock) {
      if (/^```\s*$/.test(text.trim())) {
        inBlock = false;
        if (blockKind === "sao" && starDraft) stage?.stars.push(starDraft);
        starDraft = null;
        return;
      }
      if (!text.trim()) return;
      const match = /^\s*([^:]+):\s*(.*)$/.exec(text);
      if (!match) {
        issues.push({
          level: "error",
          line,
          chapter: chapter?.key ?? null,
          stage: stage?.title ?? null,
          message: `Dòng thiết lập phải có dạng "khoá: giá trị": "${text.trim()}"`,
        });
        return;
      }
      const setting = { key: match[1], value: match[2].trim(), line };
      if (blockKind === "sao") starDraft?.settings.push(setting);
      else stage?.settings.push(setting);
      return;
    }
    const chapterMatch = /^#\s+(.+)$/.exec(text);
    if (chapterMatch) {
      const heading = chapterMatch[1].trim();
      const numbered = /^ch[uư][oơ]ng\s+(\d+)\s*[:.\-–—]?\s*(.*)$/i.exec(heading);
      const key = numbered ? `chuong-${Number(numbered[1])}` : slugify(heading) || `chuong-${drafts.length + 1}`;
      chapter = { key, title: (numbered ? numbered[2] : heading).trim() || heading, line, stages: [] };
      drafts.push(chapter);
      stage = null;
      section = null;
      return;
    }
    const stageMatch = /^##\s+(.+)$/.exec(text);
    if (stageMatch) {
      const heading = stageMatch[1].trim();
      if (!chapter) {
        issues.push({ level: "error", line, chapter: null, stage: heading, message: "Màn nằm ngoài chương (thiếu dòng \"# Chương N: …\" phía trên)" });
        stage = null;
        return;
      }
      const numbered = /^m[aà]n\s+(\d+)\s*[:.\-–—]?\s*(.*)$/i.exec(heading);
      stage = {
        title: (numbered ? numbered[2] : heading).trim() || heading,
        numberLabel: numbered ? Number(numbered[1]) : null,
        line,
        settings: [],
        hasBlock: false,
        stars: [],
        sections: { intro: [], win: [], lose: [] },
      };
      chapter.stages.push(stage);
      section = null;
      return;
    }
    const sectionMatch = /^###\s+(.+)$/.exec(text);
    if (sectionMatch) {
      const name = SECTION_ALIASES[normalizeToken(sectionMatch[1])];
      if (!stage) return;
      if (!name) {
        issues.push({ level: "warning", line, chapter: chapter?.key ?? null, stage: stage.title, message: `Phần "${sectionMatch[1].trim()}" không được dùng (chỉ có Mở đầu, Thắng, Thua)` });
        section = null;
        return;
      }
      section = name;
      return;
    }
    if (/^```\s*(man|stage)\s*$/i.test(text.trim())) {
      blockKind = "man";
      if (!stage) {
        issues.push({ level: "error", line, chapter: chapter?.key ?? null, stage: null, message: "Khối ```man nằm ngoài màn" });
        inBlock = true;
        return;
      }
      stage.hasBlock = true;
      inBlock = true;
      return;
    }
    if (/^```\s*(sao|star)\s*$/i.test(text.trim())) {
      blockKind = "sao";
      inBlock = true;
      starDraft = { line, settings: [] };
      if (!stage) {
        issues.push({ level: "error", line, chapter: chapter?.key ?? null, stage: null, message: "Khối ```sao nằm ngoài màn" });
      }
      return;
    }
    if (stage && section) stage.sections[section].push({ text: raw, line });
  });

  if (inBlock) {
    issues.push({ level: "error", line: lines.length, chapter: chapter?.key ?? null, stage: stage?.title ?? null, message: `Khối \`\`\`${blockKind} chưa đóng` });
  }

  const chapters: StoryChapter[] = [];
  const seenStageKeys = new Set<string>();
  const seenChapterKeys = new Set<string>();
  drafts.forEach((draft) => {
    if (seenChapterKeys.has(draft.key)) {
      issues.push({ level: "error", line: draft.line, chapter: draft.key, stage: null, message: `Chương "${draft.key}" bị trùng, chương sau bị bỏ qua` });
      return;
    }
    seenChapterKeys.add(draft.key);
    const stages: StoryStage[] = [];
    draft.stages.forEach((stageDraft, stageIndex) => {
      const built = buildStage(draft, stageDraft, stageIndex, issues);
      if (!built) return;
      if (seenStageKeys.has(built.key)) {
        issues.push({ level: "error", line: stageDraft.line, chapter: draft.key, stage: stageDraft.title, message: `Mã màn "${built.key}" bị trùng, màn sau bị bỏ qua` });
        return;
      }
      seenStageKeys.add(built.key);
      stages.push({ ...built, index: stages.length });
    });
    if (!stages.length) {
      issues.push({ level: "warning", line: draft.line, chapter: draft.key, stage: null, message: "Chương chưa có màn hợp lệ nên chưa hiện" });
      return;
    }
    chapters.push({ key: draft.key, index: chapters.length, title: draft.title, stages, line: draft.line });
  });

  return { chapters, issues };
}

function buildStage(
  chapter: DraftChapter,
  draft: DraftStage,
  stageIndex: number,
  issues: StoryIssue[],
): StoryStage | null {
  const report = (level: "error" | "warning", line: number, message: string) =>
    issues.push({ level, line, chapter: chapter.key, stage: draft.title, message });
  if (!draft.hasBlock) {
    report("error", draft.line, "Màn thiếu khối ```man (đối thủ, mục tiêu, thưởng)");
    return null;
  }
  const values: Record<string, { value: string; line: number }> = {};
  draft.settings.forEach((setting) => {
    const key = KEY_ALIASES[normalizeToken(setting.key)];
    if (!key) {
      report("warning", setting.line, `Khoá "${setting.key.trim()}" không được dùng`);
      return;
    }
    values[key] = { value: setting.value, line: setting.line };
  });
  let failed = false;
  const fail = (line: number, message: string) => {
    report("error", line, message);
    failed = true;
  };

  let key = `${chapter.key}/man-${draft.numberLabel ?? stageIndex + 1}`;
  if (values.key) {
    const explicit = slugify(values.key.value);
    if (!explicit || explicit.length > 40) fail(values.key.line, "Mã màn chỉ gồm chữ, số, dấu gạch và tối đa 40 ký tự");
    else key = `${chapter.key}/${explicit}`;
  }

  let opponent: StoryOpponent;
  const opponentText = values.opponent ? normalizeToken(values.opponent.value) : "tu_sinh";
  const tour = /^tour_([a-z0-9_]+)_(\d+)$/.exec(opponentText);
  if (tour) {
    const countrySlug = resolveCountrySlug(tour[1]);
    const country = TOUR_COUNTRIES.find((item) => item.slug === countrySlug);
    const teamNumber = Number(tour[2]);
    if (!country) {
      fail(values.opponent.line, `Không có quốc gia du đấu "${tour[1]}" (có: ${TOUR_COUNTRIES.map((item) => item.slug).join(", ")})`);
      opponent = { kind: "tour", countrySlug: "vietnam", teamIndex: 0, customStars: [] };
    } else if (teamNumber < 1 || teamNumber > country.teamCount) {
      fail(values.opponent.line, `${country.label} chỉ có ${country.teamCount} đội (đội 1–${country.teamCount})`);
      opponent = { kind: "tour", countrySlug: country.slug, teamIndex: 0, customStars: [] };
    } else {
      opponent = { kind: "tour", countrySlug: country.slug, teamIndex: teamNumber - 1, customStars: [] };
    }
  } else if (opponentText === "tu_sinh" || opponentText === "generated") {
    let strength: number = STORY_DEFAULTS.strength;
    if (values.strength) {
      const parsed = parseInteger(values.strength.value);
      if (parsed == null || parsed < STORY_DEFAULTS.minStrength || parsed > STORY_DEFAULTS.maxStrength) {
        fail(values.strength.line, `suc_manh phải là số từ ${STORY_DEFAULTS.minStrength} đến ${STORY_DEFAULTS.maxStrength}`);
      } else {
        strength = parsed;
      }
    }
    let countrySlug: string = STORY_DEFAULTS.countrySlug;
    if (values.country) {
      const resolved = resolveCountrySlug(values.country.value);
      if (!resolved) fail(values.country.line, `Không có quốc gia "${values.country.value}" (có: ${TOUR_COUNTRIES.map((item) => item.slug).join(", ")})`);
      else countrySlug = resolved;
    }
    let formation: string | null = null;
    if (values.formation) {
      if (!isFormationLabel(values.formation.value)) fail(values.formation.line, "so_do phải là 4-4-2, 4-3-3, 3-5-2, 3-4-3, 4-5-1 hoặc 5-4-1");
      else formation = values.formation.value.replace(/\s+/g, "");
    }
    const stars = values.stars
      ? values.stars.value.split(",").map((item) => item.trim()).filter(Boolean)
      : [];
    opponent = {
      kind: "generated",
      name: values.teamName?.value.trim() || null,
      countrySlug,
      strength,
      formation,
      stars,
      customStars: [],
      namedPlayers: values.namedPlayers ? parseNamedPlayers(values.namedPlayers, fail) : [],
    };
  } else {
    fail(values.opponent.line, `doi_thu phải là "tu_sinh" hoặc "tour <quốc gia> <số đội>", không phải "${values.opponent.value}"`);
    opponent = { kind: "generated", name: null, countrySlug: STORY_DEFAULTS.countrySlug, strength: STORY_DEFAULTS.strength, formation: null, stars: [], customStars: [], namedPlayers: [] };
  }

  // S10: ```sao blocks, the opponent's own stars.
  const teamStrength =
    opponent.kind === "generated"
      ? opponent.strength
      : (getTourTeamSpecs(opponent.countrySlug)[opponent.teamIndex]?.strength ?? STORY_DEFAULTS.strength);
  draft.stars.forEach((starDraft, starIndex) => {
    if (starIndex >= STORY_DEFAULTS.maxCustomStars) {
      report("warning", starDraft.line, `Mỗi màn tối đa ${STORY_DEFAULTS.maxCustomStars} khối \`\`\`sao, khối này bị bỏ qua`);
      return;
    }
    const star = buildCustomStar(starDraft, teamStrength, report, fail);
    if (star) opponent.customStars.push(star);
  });

  const objective: StoryObjective = {
    result: "win",
    goalDiff: null,
    cleanSheet: false,
    minGoals: null,
    scorer: null,
    comeback: false,
  };
  if (values.result) {
    const result = normalizeToken(values.result.value);
    if (["thang", "win"].includes(result)) objective.result = "win";
    else if (["khong_thua", "not_lose", "hoa"].includes(result)) objective.result = "not_lose";
    else fail(values.result.line, `ket_qua phải là "thang" hoặc "khong_thua"`);
  }
  if (values.goalDiff) {
    const parsed = parseInteger(values.goalDiff.value);
    if (parsed == null || parsed < 1 || parsed > 10) fail(values.goalDiff.line, "cach_biet phải là số từ 1 đến 10");
    else objective.goalDiff = parsed;
  }
  if (values.cleanSheet) objective.cleanSheet = YES.has(normalizeToken(values.cleanSheet.value));
  if (values.minGoals) {
    const parsed = parseInteger(values.minGoals.value);
    if (parsed == null || parsed < 1 || parsed > 15) fail(values.minGoals.line, "ghi_ban_toi_thieu phải là số từ 1 đến 15");
    else objective.minGoals = parsed;
  }
  if (values.scorer) objective.scorer = values.scorer.value.trim() || null;
  if (values.comeback) objective.comeback = YES.has(normalizeToken(values.comeback.value));

  let reward = 0;
  if (values.reward) {
    const parsed = parseMoney(values.reward.value);
    if (parsed == null || parsed < 0 || parsed > STORY_DEFAULTS.maxReward) fail(values.reward.line, "thuong phải là số tiền (vd 1500000 hoặc 1.5tr)");
    else reward = parsed;
  }
  let card: string | null = null;
  if (values.card) {
    const code = values.card.value.trim();
    if (!findShopItem(code)) fail(values.card.line, `the "${code}" không có trong Shop (training_card_s, training_card_m, training_card_l)`);
    else card = code;
  }
  // S13: an empty name only warns; the stage keeps its other rewards.
  let rewardPlayer: string | null = null;
  if (values.rewardPlayer) {
    const name = values.rewardPlayer.value.trim();
    if (!name) report("warning", values.rewardPlayer.line, "cau_thu để trống: màn không thưởng cầu thủ");
    else rewardPlayer = name;
  }

  let assuredWinBy: number | null = null;
  if (values.assuredWin) {
    const by = parseInteger(values.assuredWin.value);
    if (by == null) assuredWinBy = YES.has(normalizeToken(values.assuredWin.value)) ? 1 : null;
    else if (by < 1 || by > STORY_DEFAULTS.maxAssuredWin) fail(values.assuredWin.line, `chac_thang phải là "co" hoặc số bàn từ 1 đến ${STORY_DEFAULTS.maxAssuredWin}`);
    else assuredWinBy = by;
  }

  if (failed) return null;
  const text = (items: Array<{ text: string }>) => items.map((item) => item.text).join("\n").trim();
  const steps = (items: Array<{ text: string; line: number }>) =>
    items.flatMap((item) => {
      const step = parseStoryStep(item.text);
      if (!step) return [];
      if (!step.text) {
        report("warning", item.line, step.kind === "scene" ? "Thẻ [Cảnh: …] để trống" : `Lời thoại của ${step.kind === "line" ? step.speaker : ""} để trống`);
        return [];
      }
      return [step];
    });
  return {
    key,
    chapterKey: chapter.key,
    index: stageIndex,
    title: draft.title,
    intro: text(draft.sections.intro),
    winText: text(draft.sections.win),
    loseText: text(draft.sections.lose),
    introSteps: steps(draft.sections.intro),
    winSteps: steps(draft.sections.win),
    loseSteps: steps(draft.sections.lose),
    opponent,
    objective,
    reward,
    card,
    rewardPlayer,
    assuredWinBy,
    requiredPlayer: values.requiredPlayer?.value.trim() || null,
    requiresUpgrade: values.requiresUpgrade ? YES.has(normalizeToken(values.requiresUpgrade.value)) : false,
    line: draft.line,
  };
}

/** S17: "Leo Baxter (ST), Tiago Marlen (RB)". */
function parseNamedPlayers(
  setting: { value: string; line: number },
  fail: (line: number, message: string) => void,
): StoryNamedPlayer[] {
  return setting.value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .flatMap((item) => {
      const match = /^(.+?)\s*\(\s*([a-z]+)\s*\)$/i.exec(item);
      const raw = match?.[2].toUpperCase() ?? "";
      const position = STAR_POSITION_ALIASES[raw] ?? raw;
      if (!match || !STAR_POSITIONS.has(position)) {
        fail(setting.line, `nhan_vat phải có dạng "Tên (vị trí)", vị trí là một trong ${[...STAR_POSITIONS].join(", ")}: "${item}"`);
        return [];
      }
      return [{ name: match[1].trim(), position }];
    });
}

/** S10: one ```sao block → a star, or null (errors fail the stage, skill problems only warn). */
function buildCustomStar(
  draft: { line: number; settings: DraftSetting[] },
  teamStrength: number,
  report: (level: "error" | "warning", line: number, message: string) => void,
  fail: (line: number, message: string) => void,
): StoryCustomStar | null {
  const values: Partial<Record<"name" | "position" | "strength" | "skill" | "intro", { value: string; line: number }>> = {};
  draft.settings.forEach((setting) => {
    const key = STAR_KEY_ALIASES[normalizeToken(setting.key)];
    if (!key) {
      report("warning", setting.line, `Khoá "${setting.key.trim()}" không dùng trong khối \`\`\`sao (có: ten, vi_tri, suc_manh, skill, gioi_thieu)`);
      return;
    }
    values[key] = { value: setting.value, line: setting.line };
  });

  const name = values.name?.value.trim() ?? "";
  if (!name) {
    fail(draft.line, "Khối ```sao thiếu ten");
    return null;
  }
  const rawPosition = (values.position?.value ?? "").trim().toUpperCase();
  const position = STAR_POSITION_ALIASES[rawPosition] ?? rawPosition;
  if (!STAR_POSITIONS.has(position)) {
    fail(values.position?.line ?? draft.line, `vi_tri của ${name} phải là một trong ${[...STAR_POSITIONS].join(", ")}`);
    return null;
  }
  let strength = Math.min(STORY_DEFAULTS.maxStrength, teamStrength + STORY_DEFAULTS.starStrengthLift);
  if (values.strength) {
    const parsed = parseInteger(values.strength.value);
    if (parsed == null || parsed < STORY_DEFAULTS.minStrength || parsed > STORY_DEFAULTS.maxStrength) {
      fail(values.strength.line, `suc_manh của ${name} phải là số từ ${STORY_DEFAULTS.minStrength} đến ${STORY_DEFAULTS.maxStrength}`);
      return null;
    }
    strength = parsed;
  }
  let skill: EPlayerSkill | null = null;
  if (values.skill?.value.trim()) {
    skill = resolveSkillSlug(values.skill.value);
    if (skill == null) {
      report("warning", values.skill.line, `Không có skill "${values.skill.value.trim()}"; ${name} đá không có skill`);
    } else if (!isSkillAllowedForRole(skill, position)) {
      report("warning", values.skill.line, `Skill ${getPlayerSkillSlug(skill)} không dùng được ở vị trí ${position}; ${name} đá không có skill`);
      skill = null;
    }
  }
  return {
    name,
    position,
    strength,
    skill,
    skillSlug: skill == null ? null : getPlayerSkillSlug(skill),
    intro: values.intro?.value.trim() ?? "",
  };
}
