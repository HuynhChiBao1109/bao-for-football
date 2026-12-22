/**
 * logic.md 1.8 S2: where the story lives. Since 2026-12-22 everything is in the
 * story/ folder at the repo root: story/story.md (chapters), story/story.sample.md
 * (sample + format guide), story/art (portraits and backgrounds, S14).
 *
 *   STORY_FILE     overrides the chapters file (tests use it).
 *   STORY_ART_DIR  overrides the art folder (default: "art" next to the chapters file).
 *
 * A story.md left at the repo root (the old place) is still read when the folder has none.
 */
import { existsSync } from "fs";
import { dirname, join, resolve } from "path";

function storyFileCandidates(): string[] {
  return [
    process.env.STORY_FILE,
    // Docker: the story folder is mounted at /app/story (deployments/docker).
    join(process.cwd(), "story", "story.md"),
    // Dev: the server runs in apps/server.
    resolve(process.cwd(), "../../story/story.md"),
    resolve(__dirname, "../../../../../story/story.md"),
    resolve(__dirname, "../../../../../../story/story.md"),
    // The old place, at the repo root.
    join(process.cwd(), "story.md"),
    resolve(process.cwd(), "../../story.md"),
    resolve(__dirname, "../../../../../story.md"),
    resolve(__dirname, "../../../../../../story.md"),
  ].filter((item): item is string => Boolean(item));
}

export function findStoryFile(): string | null {
  return storyFileCandidates().find((path) => existsSync(path)) ?? null;
}

/** story.sample.md sits next to story.md; without story.md, the usual folder. */
export function findSampleFile(storyFile: string | null): string {
  return storyFile
    ? join(dirname(storyFile), "story.sample.md")
    : resolve(process.cwd(), "../../story/story.sample.md");
}

/** S14: the art folder (it may not exist: then no portraits and no backgrounds). */
export function findStoryArtDir(): string {
  if (process.env.STORY_ART_DIR) return process.env.STORY_ART_DIR;
  const storyFile = findStoryFile();
  if (storyFile) return join(dirname(storyFile), "art");
  return join(process.cwd(), "story", "art");
}

/** S14: URL prefix of the art folder (app.module.ts serves it). */
export const STORY_ART_ROUTE = "/story-art";
