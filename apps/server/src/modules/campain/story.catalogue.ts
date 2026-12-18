/**
 * logic.md 1.8 S2: loads story.md (STORY_FILE overrides the path) and reloads
 * it when the file changes. While story.md has no valid chapter yet, the
 * sample chapter in story.sample.md is served, flagged as a sample.
 */
import { existsSync, readFileSync, statSync } from "fs";
import { dirname, join, resolve } from "path";
import { parseStory, type StoryChapter, type StoryIssue, type StoryStage } from "./story.parser";

export type StoryCatalogue = {
  chapters: StoryChapter[];
  issues: StoryIssue[];
  /** True when the chapters come from story.sample.md. */
  sample: boolean;
  /** The file the chapters were read from (null when none was found). */
  source: string | null;
};

let cache: { key: string; catalogue: StoryCatalogue } | null = null;

function findStoryFile(): string | null {
  const candidates = [
    process.env.STORY_FILE,
    join(process.cwd(), "story.md"),
    resolve(process.cwd(), "../../story.md"),
    resolve(__dirname, "../../../../../story.md"),
    resolve(__dirname, "../../../../../../story.md"),
  ].filter((item): item is string => Boolean(item));
  return candidates.find((path) => existsSync(path)) ?? null;
}

function stamp(path: string | null) {
  if (!path || !existsSync(path)) return "-";
  const stat = statSync(path);
  return `${path}:${stat.mtimeMs}:${stat.size}`;
}

export function loadStoryCatalogue(): StoryCatalogue {
  const storyFile = findStoryFile();
  const sampleFile = storyFile
    ? join(dirname(storyFile), "story.sample.md")
    : resolve(process.cwd(), "../../story.sample.md");
  const key = `${stamp(storyFile)}|${stamp(sampleFile)}`;
  if (cache?.key === key) return cache.catalogue;

  const own = storyFile ? parseStory(readFileSync(storyFile, "utf8")) : { chapters: [], issues: [] };
  let catalogue: StoryCatalogue;
  if (own.chapters.length || !existsSync(sampleFile)) {
    catalogue = { chapters: own.chapters, issues: own.issues, sample: false, source: storyFile };
  } else {
    const sample = parseStory(readFileSync(sampleFile, "utf8"));
    catalogue = {
      chapters: sample.chapters,
      // The user's own file still reports its problems.
      issues: [...own.issues, ...sample.issues],
      sample: true,
      source: sampleFile,
    };
  }
  cache = { key, catalogue };
  return catalogue;
}

export function findStoryStage(chapterKey: string | null | undefined, stageKey: string | null | undefined): StoryStage | null {
  if (!chapterKey || !stageKey) return null;
  const catalogue = loadStoryCatalogue();
  const chapter = catalogue.chapters.find((item) => item.key === chapterKey);
  return chapter?.stages.find((stage) => stage.key === stripStoryPrefix(stageKey)) ?? null;
}

/** campain_matches.stage_key is "story:<stage key>". */
export function toStoryStageKey(stageKey: string) {
  return `story:${stageKey}`;
}

export function stripStoryPrefix(stageKey: string) {
  return stageKey.startsWith("story:") ? stageKey.slice("story:".length) : stageKey;
}

/** For tests: forget the cached file. */
export function resetStoryCatalogueCache() {
  cache = null;
}
