/**
 * logic.md 1.8 S3: reads story.md. Pure (no file system), so it is easy to test.
 *
 *   # Chương 1: Tên chương
 *   ## Màn 1: Tên màn
 *   ```man
 *   doi_thu: tu_sinh            (or: tour vietnam 3)
 *   ten_doi: Học viện Sao Đỏ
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
 *   ```
 *   ### Mở đầu / ### Thắng / ### Thua   (free text)
 *
 * HTML comments (<!-- … -->) are ignored, so the guide can live in the file.
 */
import { findShopItem } from "../shop/shop.catalogue";
import { isFormationLabel } from "./generated-team.util";
import { TOUR_COUNTRIES } from "./tour.config";

export type StoryObjective = {
  result: "win" | "not_lose";
  goalDiff: number | null;
  cleanSheet: boolean;
  minGoals: number | null;
  scorer: string | null;
  comeback: boolean;
};

export type StoryOpponent =
  | { kind: "tour"; countrySlug: string; teamIndex: number }
  | {
      kind: "generated";
      name: string | null;
      countrySlug: string;
      strength: number;
      formation: string | null;
      stars: string[];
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
  opponent: StoryOpponent;
  objective: StoryObjective;
  reward: number;
  card: string | null;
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
});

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

type DraftStage = {
  title: string;
  numberLabel: number | null;
  line: number;
  settings: Array<{ key: string; value: string; line: number }>;
  hasBlock: boolean;
  sections: Record<"intro" | "win" | "lose", string[]>;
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

  lines.forEach((raw, index) => {
    const line = index + 1;
    const text = raw.trimEnd();
    if (inBlock) {
      if (/^```\s*$/.test(text.trim())) {
        inBlock = false;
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
      stage?.settings.push({ key: match[1], value: match[2].trim(), line });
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
      if (!stage) {
        issues.push({ level: "error", line, chapter: chapter?.key ?? null, stage: null, message: "Khối ```man nằm ngoài màn" });
        inBlock = true;
        return;
      }
      stage.hasBlock = true;
      inBlock = true;
      return;
    }
    if (stage && section) stage.sections[section].push(raw);
  });

  if (inBlock) {
    issues.push({ level: "error", line: lines.length, chapter: chapter?.key ?? null, stage: stage?.title ?? null, message: "Khối ```man chưa đóng" });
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
      opponent = { kind: "tour", countrySlug: "vietnam", teamIndex: 0 };
    } else if (teamNumber < 1 || teamNumber > country.teamCount) {
      fail(values.opponent.line, `${country.label} chỉ có ${country.teamCount} đội (đội 1–${country.teamCount})`);
      opponent = { kind: "tour", countrySlug: country.slug, teamIndex: 0 };
    } else {
      opponent = { kind: "tour", countrySlug: country.slug, teamIndex: teamNumber - 1 };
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
    };
  } else {
    fail(values.opponent.line, `doi_thu phải là "tu_sinh" hoặc "tour <quốc gia> <số đội>", không phải "${values.opponent.value}"`);
    opponent = { kind: "generated", name: null, countrySlug: STORY_DEFAULTS.countrySlug, strength: STORY_DEFAULTS.strength, formation: null, stars: [] };
  }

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

  if (failed) return null;
  const text = (items: string[]) => items.join("\n").trim();
  return {
    key,
    chapterKey: chapter.key,
    index: stageIndex,
    title: draft.title,
    intro: text(draft.sections.intro),
    winText: text(draft.sections.win),
    loseText: text(draft.sections.lose),
    opponent,
    objective,
    reward,
    card,
    line: draft.line,
  };
}
