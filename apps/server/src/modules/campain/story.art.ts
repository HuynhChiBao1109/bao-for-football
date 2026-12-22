/**
 * logic.md 1.8 S14: portraits and backgrounds of the story dialogue.
 *
 * story/art/manifest.json lists the characters (names as written in story.md),
 * the emotions and the scenes (keywords matched on the [Cảnh: …] card). Files:
 *   story/art/characters/<character>/<emotion>.svg
 *   story/art/scenes/<scene>.svg
 * served at /story-art (app.module.ts). A line gets the portrait of its speaker
 * in its emotion (else the default emotion); a scene card gets its background.
 * Anything missing simply stays null: the dialogue then shows the initials badge
 * and the plain dark stage, as before.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";
import type { StoryChapter, StoryIssue, StoryStep } from "./story.parser";
import { STORY_ART_ROUTE } from "./story.paths";

type ManifestEmotion = { id: string; label?: string; aliases?: string[] };
type ManifestCharacter = { id: string; names: string[] };
type ManifestScene = { id: string; keywords: string[] };
type Manifest = {
  defaultEmotion?: string;
  emotions?: ManifestEmotion[];
  characters?: ManifestCharacter[];
  scenes?: ManifestScene[];
};

export type StoryArt = {
  defaultEmotion: string;
  /** Emotion id or alias (normalised) → emotion id. */
  emotions: Map<string, string>;
  /** Speaker name (normalised) → character id. */
  characters: Map<string, string>;
  /** In manifest order; each keyword is a list of words that must all appear. */
  scenes: Array<{ id: string; keywords: string[][] }>;
  /** Relative paths of the files that exist, "characters/thu-ha/vui.svg". */
  files: Set<string>;
};

/** "Ông Đạt", "ông  đạt" → "ong dat": no diacritics, lower case, words split by one space. */
export function normalizeArtKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9{}]+/g, " ")
    .trim();
}

function slugKey(value: string): string {
  return normalizeArtKey(value).replace(/[{}]/g, "").replace(/\s+/g, "-");
}

export function buildStoryArt(manifest: Manifest, files: Iterable<string>): StoryArt {
  const emotions = new Map<string, string>();
  for (const emotion of manifest.emotions ?? []) {
    if (!emotion?.id) continue;
    for (const name of [emotion.id, emotion.label ?? "", ...(emotion.aliases ?? [])]) {
      const key = slugKey(name);
      if (key && !emotions.has(key)) emotions.set(key, emotion.id);
    }
  }
  const characters = new Map<string, string>();
  for (const character of manifest.characters ?? []) {
    if (!character?.id) continue;
    for (const name of character.names ?? []) {
      const key = normalizeArtKey(name);
      if (key && !characters.has(key)) characters.set(key, character.id);
    }
  }
  const scenes = (manifest.scenes ?? [])
    .filter((scene) => scene?.id)
    .map((scene) => ({
      id: scene.id,
      keywords: (scene.keywords ?? [])
        .map((keyword) => keyword.split("+").map(normalizeArtKey).filter(Boolean))
        .filter((parts) => parts.length > 0),
    }));
  const defaultEmotion = manifest.defaultEmotion && emotions.has(slugKey(manifest.defaultEmotion))
    ? emotions.get(slugKey(manifest.defaultEmotion))!
    : (manifest.emotions?.[0]?.id ?? "binh-thuong");
  return { defaultEmotion, emotions, characters, scenes, files: new Set(files) };
}

/** "vui", "Vui", "cười lớn" → the emotion id; unknown → null. */
export function resolveEmotion(art: StoryArt, emotion: string | null | undefined): string | null {
  if (!emotion) return null;
  return art.emotions.get(slugKey(emotion)) ?? null;
}

export function resolveCharacter(art: StoryArt, speaker: string): string | null {
  return art.characters.get(normalizeArtKey(speaker)) ?? null;
}

/** The first scene whose keyword (all of its words, whole words) appears on the card. */
export function resolveScene(art: StoryArt, text: string): string | null {
  const padded = ` ${normalizeArtKey(text)} `;
  for (const scene of art.scenes) {
    if (scene.keywords.some((parts) => parts.every((part) => padded.includes(` ${part} `)))) return scene.id;
  }
  return null;
}

/** Hand-made art wins over the generated SVG: the same name in .webp or .png is used first. */
const ART_EXTENSIONS = [".webp", ".png", ".svg"];

function findArtFile(art: StoryArt, base: string): string | null {
  for (const extension of ART_EXTENSIONS) {
    if (art.files.has(base + extension)) return base + extension;
  }
  return null;
}

export function portraitPath(art: StoryArt, speaker: string, emotion: string | null | undefined): string | null {
  const character = resolveCharacter(art, speaker);
  if (!character) return null;
  const wanted = resolveEmotion(art, emotion) ?? art.defaultEmotion;
  for (const id of [wanted, art.defaultEmotion]) {
    const file = findArtFile(art, `characters/${character}/${id}`);
    if (file) return `${STORY_ART_ROUTE}/${file}`;
  }
  return null;
}

export function backgroundPath(art: StoryArt, sceneText: string): string | null {
  const scene = resolveScene(art, sceneText);
  if (!scene) return null;
  const file = findArtFile(art, `scenes/${scene}`);
  return file ? `${STORY_ART_ROUTE}/${file}` : null;
}

/** Adds portrait / background to every step; unknown emotions are reported as warnings. */
export function decorateStory(chapters: StoryChapter[], art: StoryArt | null): { chapters: StoryChapter[]; issues: StoryIssue[] } {
  const issues: StoryIssue[] = [];
  if (!art) return { chapters, issues };
  const seen = new Set<string>();
  const decorate = (steps: StoryStep[], chapter: string, stage: { title: string; line: number }) =>
    steps.map((step): StoryStep => {
      if (step.kind === "scene") return { ...step, background: backgroundPath(art, step.text) };
      if (step.kind !== "line") return step;
      if (step.emotion && !resolveEmotion(art, step.emotion)) {
        const key = `${chapter}|${stage.title}|${step.emotion}`;
        if (!seen.has(key)) {
          seen.add(key);
          issues.push({
            level: "warning",
            line: stage.line,
            chapter,
            stage: stage.title,
            message: `Cảm xúc "${step.emotion}" không có trong story/art/manifest.json; dùng chân dung bình thường`,
          });
        }
      }
      return { ...step, portrait: portraitPath(art, step.speaker, step.emotion) };
    });
  const decorated = chapters.map((chapter) => ({
    ...chapter,
    stages: chapter.stages.map((stage) => ({
      ...stage,
      introSteps: decorate(stage.introSteps, chapter.key, stage),
      winSteps: decorate(stage.winSteps, chapter.key, stage),
      loseSteps: decorate(stage.loseSteps, chapter.key, stage),
    })),
  }));
  return { chapters: decorated, issues };
}

function listFiles(dir: string): string[] {
  try {
    return (readdirSync(dir, { recursive: true }) as string[])
      .map((item) => String(item).replace(/\\/g, "/"))
      .filter((item) => item.endsWith(".svg") || item.endsWith(".png") || item.endsWith(".webp"));
  } catch {
    return [];
  }
}

/**
 * Reads story/art (null when there is no manifest). `key` changes when the
 * manifest or the list of files changes, so the catalogue can cache on it.
 */
export function loadStoryArt(dir: string): { art: StoryArt | null; key: string; issues: StoryIssue[] } {
  const manifestFile = join(dir, "manifest.json");
  if (!existsSync(manifestFile)) return { art: null, key: "-", issues: [] };
  const files = listFiles(dir);
  const key = `${statSync(manifestFile).mtimeMs}:${files.length}:${files.join("|").length}`;
  try {
    const manifest = JSON.parse(readFileSync(manifestFile, "utf8")) as Manifest;
    return { art: buildStoryArt(manifest, files), key, issues: [] };
  } catch (error) {
    return {
      art: null,
      key,
      issues: [{ level: "warning", line: 0, chapter: null, stage: null, message: `story/art/manifest.json đọc không được: ${(error as Error).message}` }],
    };
  }
}
