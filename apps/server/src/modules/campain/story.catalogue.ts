/**
 * logic.md 1.8 S2: loads story/story.md (STORY_FILE overrides the path) and
 * reloads it when the file changes. While story.md has no valid chapter yet,
 * the sample chapter in story/story.sample.md is served, flagged as a sample.
 * S14: every step gets its portrait / background from story/art (story.art.ts).
 */
import { existsSync, readFileSync, statSync } from "fs";
import { decorateStory, loadStoryArt } from "./story.art";
import { parseStory, type StoryChapter, type StoryIssue, type StoryStage } from "./story.parser";
import type { GeneratedTeamSpec } from "./entities/generated-team.entity";
import { findSampleFile, findStoryArtDir, findStoryFile } from "./story.paths";

export type StoryCatalogue = {
  chapters: StoryChapter[];
  issues: StoryIssue[];
  /** True when the chapters come from story.sample.md. */
  sample: boolean;
  /** The file the chapters were read from (null when none was found). */
  source: string | null;
};

let cache: { key: string; catalogue: StoryCatalogue } | null = null;

function stamp(path: string | null) {
  if (!path || !existsSync(path)) return "-";
  const stat = statSync(path);
  return `${path}:${stat.mtimeMs}:${stat.size}`;
}

export function loadStoryCatalogue(): StoryCatalogue {
  const storyFile = findStoryFile();
  const sampleFile = findSampleFile(storyFile);
  const art = loadStoryArt(findStoryArtDir());
  const key = `${stamp(storyFile)}|${stamp(sampleFile)}|${art.key}`;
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
  const decorated = decorateStory(catalogue.chapters, art.art);
  catalogue = {
    ...catalogue,
    chapters: decorated.chapters,
    issues: [...catalogue.issues, ...art.issues, ...decorated.issues],
  };
  cache = { key, catalogue };
  return catalogue;
}

export function findStoryStage(chapterKey: string | null | undefined, stageKey: string | null | undefined): StoryStage | null {
  if (!chapterKey || !stageKey) return null;
  const catalogue = loadStoryCatalogue();
  const chapter = catalogue.chapters.find((item) => item.key === chapterKey);
  return chapter?.stages.find((stage) => stage.key === stripStoryPrefix(stageKey)) ?? null;
}

/** The stage a generated team was made for: its key is the stored stage key ("story:chuong-1/man-2"). */
export function findStoryStageOfTeam(teamKey: string | null | undefined): StoryStage | null {
  const stageKey = stripStoryPrefix(String(teamKey ?? ""));
  return findStoryStage(stageKey.split("/")[0], stageKey);
}

/** S17: the stored spec with the stars and named players story.md gives the stage now. */
export function withCurrentStoryPlayers(spec: GeneratedTeamSpec, teamKey: string): GeneratedTeamSpec {
  const opponent = findStoryStageOfTeam(teamKey)?.opponent;
  if (!opponent) return spec;
  return {
    ...spec,
    stars: opponent.kind === "generated" ? opponent.stars : [],
    customStars: opponent.customStars,
    namedPlayers: opponent.kind === "generated" ? opponent.namedPlayers : [],
  };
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
