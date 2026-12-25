/**
 * logic.md 1.7 (friendly tour by country) and 1.8 (story). Both reuse the
 * campaign tables: one `campains` row per country / chapter of a team, one
 * `campain_matches` row per opponent / stage, and the campaign match flow of
 * MatchService to play them.
 */
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { AuthUser } from "../auth/types";
import { EMatchStatus } from "../match/enums";
import { CampainRepository } from "./campain.respository";
import type { CampainEntity } from "./entities/campain.entity";
import type { CampainMatchEntity } from "./entities/campain-match.entity";
import type { GeneratedTeamSpec } from "./entities/generated-team.entity";
import { pickGeneratedCoachStyle } from "./generated-team.util";
import {
  TOUR_COUNTRIES,
  getTourCountryBonus,
  getTourCountryCard,
  getTourTeamSpecs,
  hashSeed,
  type TourTeamSpec,
} from "./tour.config";
import { loadStoryCatalogue, toStoryStageKey } from "./story.catalogue";
import { fillStoryPlaceholders } from "./story.parser";
import type { StoryChapter, StoryIssue, StoryStage, StoryStep } from "./story.parser";
import { describeObjective } from "./story.objective";
import { computeOvr } from "../player/player-progress.util";
import { getPlayerSkillSlug } from "../player/enum/player-skill.enum";
import type { PlayerEntity } from "../player/entities/player-admin.entity";
import { getTemplatePlayStyleFields } from "../player/player-template-style";
import type { PlayerStyleKey } from "../player/player-style.util";

export type StageStatus = "locked" | "open" | "retry" | "cleared";

export type StageMatchView = {
  id: number;
  status: string;
  homeScore: number | null;
  awayScore: number | null;
} | null;

export type TourTeamView = {
  campaignMatchId: number | null;
  stageKey: string;
  index: number;
  name: string;
  strength: number;
  isBoss: boolean;
  reward: number;
  status: StageStatus;
  match: StageMatchView;
};

export type TourCountryView = {
  countryId: number | null;
  slug: string;
  name: string;
  imgUrl: string | null;
  index: number;
  teamCount: number;
  unlocked: boolean;
  started: boolean;
  finished: boolean;
  clearedCount: number;
  bonus: number;
  card: string;
  teams: TourTeamView[];
};

/** logic.md 1.8 S12: what the kickoff star card shows. */
export type StoryStarCard = {
  name: string;
  position: string | null;
  rating: number | null;
  skill: number | null;
  skillSlug: string | null;
  intro: string;
  /** "story" = a ```sao star of story.md, "player" = a template player (ngoi_sao). */
  source: "story" | "player";
};

/** logic.md 1.8 S13: the special player a stage gives on its first clear. */
export type StoryRewardPlayerView = {
  name: string;
  position: string | null;
  rating: number | null;
  skill: number | null;
  skillSlug: string | null;
  /** logic.md 5.10 ST8: his player style (null = No style or unknown player). */
  playStyle: PlayerStyleKey | null;
  playStyleName: string | null;
  /** False when no template player has this name (the stage still plays). */
  available: boolean;
};

export type StoryStageView = {
  stageKey: string;
  index: number;
  title: string;
  intro: string;
  winText: string;
  loseText: string;
  /** S11: the texts as dialogue steps, {doi_nha} filled. */
  introSteps: StoryStep[];
  winSteps: StoryStep[];
  loseSteps: StoryStep[];
  objective: string[];
  /** S18: a stat point must be spent before this stage is played. */
  requiresUpgrade: boolean;
  reward: number;
  card: string | null;
  rewardPlayer: StoryRewardPlayerView | null;
  opponent: {
    name: string;
    strength: number;
    source: "tour" | "generated";
    stars: string[];
    starCards: StoryStarCard[];
  };
  campaignMatchId: number | null;
  status: StageStatus;
  match: StageMatchView;
};

export type StoryChapterView = {
  key: string;
  index: number;
  title: string;
  unlocked: boolean;
  started: boolean;
  finished: boolean;
  clearedCount: number;
  stages: StoryStageView[];
};

export type StoryView = {
  sample: boolean;
  chapters: StoryChapterView[];
  issues: StoryIssue[];
};

@Injectable()
export class GameModesService {
  constructor(private readonly repository: CampainRepository) {}

  // --- tour (1.7) ---------------------------------------------------------

  async getTour(teamId: number, user: AuthUser): Promise<{ countries: TourCountryView[] }> {
    await this.assertOwnTeam(teamId, user);
    const [campains, countries] = await Promise.all([
      this.repository.getModeCampains(teamId, "tour"),
      this.repository.findCountriesBySlugs(TOUR_COUNTRIES.map((item) => item.slug)),
    ]);
    const countryBySlug = new Map(countries.map((item) => [String(item.slug), item]));
    const views: TourCountryView[] = [];
    TOUR_COUNTRIES.forEach((config, index) => {
      const country = countryBySlug.get(config.slug) ?? null;
      const campain = country
        ? campains.find((item) => Number(item.countryId) === Number(country.id)) ?? null
        : null;
      // T2: the first country is open; the next opens when the previous is finished.
      const unlocked = index === 0 || Boolean(views[index - 1]?.finished);
      const specs = getTourTeamSpecs(config.slug);
      const teams = specs.map((spec) => {
        const stage = campain?.campainMatches?.find((item) => item.stageKey === spec.key) ?? null;
        return {
          campaignMatchId: stage ? Number(stage.id) : null,
          stageKey: spec.key,
          index: spec.teamIndex,
          name: spec.name,
          strength: spec.strength,
          isBoss: spec.isBoss,
          reward: spec.reward,
          status: unlocked ? getStageStatus(campain, spec.teamIndex, stage) : "locked",
          match: toMatchView(stage),
        } satisfies TourTeamView;
      });
      const clearedCount = teams.filter((team) => team.status === "cleared").length;
      views.push({
        countryId: country ? Number(country.id) : null,
        slug: config.slug,
        name: config.label,
        imgUrl: country?.img_url ?? null,
        index,
        teamCount: config.teamCount,
        unlocked,
        started: Boolean(campain),
        finished: Boolean(campain) && clearedCount >= config.teamCount,
        clearedCount,
        bonus: getTourCountryBonus(index),
        card: getTourCountryCard(index),
        teams,
      });
    });
    return { countries: views };
  }

  /** Opens a tour country for a team: its opponents and stages (idempotent). */
  async startTourCountry(teamId: number, countryId: number, user: AuthUser) {
    await this.assertOwnTeam(teamId, user);
    const { countries } = await this.getTour(teamId, user);
    const view = countries.find((item) => item.countryId === Number(countryId));
    if (!view) throw new NotFoundException("Quốc gia này không có trong chuyến du đấu");
    if (!view.unlocked) throw new BadRequestException("Thắng hết các đội của quốc gia trước để mở");

    const specs = getTourTeamSpecs(view.slug);
    const generated = await Promise.all(specs.map((spec) => this.ensureTourTeam(spec, view.countryId, view.imgUrl)));
    await this.repository.ensureModeCampain({
      teamId,
      mode: "tour",
      countryId: view.countryId,
      chapterKey: null,
      stages: specs.map((spec, index) => ({
        level: spec.teamIndex + 1,
        competitorId: Number(generated[index].teamId),
        reward: spec.reward,
        stageKey: spec.key,
      })),
    });
    return this.getTour(teamId, user);
  }

  private ensureTourTeam(spec: TourTeamSpec, countryId: number | null, imgUrl: string | null) {
    return this.repository.ensureGeneratedTeam({
      key: spec.key,
      kind: "tour",
      name: spec.name,
      countryId,
      imgUrl,
      seed: spec.seed,
      spec: {
        strength: spec.strength,
        countrySlug: spec.countrySlug,
        formation: null,
        stars: [],
        // logic.md 1.7 T8: the opponent coach's play style; the boss leans to the strong ones.
        coachStyle: pickGeneratedCoachStyle(spec.seed, spec.isBoss),
      },
    });
  }

  // --- story (1.8) ----------------------------------------------------------

  async getStory(teamId: number, user: AuthUser): Promise<StoryView> {
    const team = await this.assertOwnTeam(teamId, user);
    const catalogue = loadStoryCatalogue();
    const allStages = catalogue.chapters.flatMap((chapter) => chapter.stages);
    const templateNames = [
      ...new Set([
        ...allStages.flatMap((stage) => (stage.opponent.kind === "generated" ? stage.opponent.stars : [])),
        // S13: the reward players are template players too.
        ...allStages.flatMap((stage) => (stage.rewardPlayer ? [stage.rewardPlayer] : [])),
      ]),
    ];
    const [campains, templatePlayers] = await Promise.all([
      this.repository.getModeCampains(teamId, "story"),
      this.repository.findPlayersByNames(templateNames),
    ]);
    const playerByName = new Map(templatePlayers.map((player) => [player.name, player]));
    const issues = [...catalogue.issues, ...findMissingRewardPlayers(catalogue.chapters, playerByName)];
    // logic.md 1.9 OB7: {hlv} is the coach's name; a team without one (made before
    // the set-up asked for it) uses the account's name. The team is the user's own.
    const fill = (text: string) =>
      fillStoryPlaceholders(text, {
        teamName: team.teamName,
        managerName: team.managerName,
        userName: user.userName,
      });
    const chapters: StoryChapterView[] = [];
    catalogue.chapters.forEach((chapter, index) => {
      const campain = campains.find((item) => item.chapterKey === chapter.key) ?? null;
      // S6: the first chapter is open; the next opens when the previous is finished.
      const unlocked = index === 0 || Boolean(chapters[index - 1]?.finished);
      const stages = chapter.stages
        .map((stage) => this.toStageView(stage, campain, playerByName, fill))
        .map((stage) => (unlocked ? stage : { ...stage, status: "locked" as const }));
      const clearedCount = stages.filter((stage) => stage.status === "cleared").length;
      chapters.push({
        key: chapter.key,
        index,
        title: chapter.title,
        unlocked,
        started: Boolean(campain),
        finished: Boolean(campain) && clearedCount >= stages.length,
        clearedCount,
        stages,
      });
    });
    return { sample: catalogue.sample, chapters, issues };
  }

  /** Opens a story chapter for a team (idempotent; new stages in story.md are added). */
  async startStoryChapter(teamId: number, chapterKey: string, user: AuthUser) {
    await this.assertOwnTeam(teamId, user);
    const story = await this.getStory(teamId, user);
    const view = story.chapters.find((item) => item.key === chapterKey);
    const chapter = loadStoryCatalogue().chapters.find((item) => item.key === chapterKey);
    if (!view || !chapter) throw new NotFoundException("Không có chương này trong story.md");
    if (!view.unlocked) throw new BadRequestException("Hoàn thành chương trước để mở");

    const countries = await this.repository.findCountriesBySlugs(TOUR_COUNTRIES.map((item) => item.slug));
    const countryBySlug = new Map(countries.map((item) => [String(item.slug), item]));
    const competitors = await Promise.all(
      chapter.stages.map((stage, index) =>
        // logic.md 1.8: the chapter's last stage is its boss (coach style, 1.7 T8).
        this.ensureStoryOpponent(stage, countryBySlug, index === chapter.stages.length - 1),
      ),
    );
    await this.repository.ensureModeCampain({
      teamId,
      mode: "story",
      countryId: null,
      chapterKey: chapter.key,
      stages: chapter.stages.map((stage, index) => ({
        level: stage.index + 1,
        competitorId: competitors[index],
        reward: stage.reward,
        stageKey: toStoryStageKey(stage.key),
      })),
    });
    return this.getStory(teamId, user);
  }

  private async ensureStoryOpponent(
    stage: StoryStage,
    countryBySlug: Map<string, { id: number; img_url?: string | null }>,
    isBoss = false,
  ): Promise<number> {
    const opponent = stage.opponent;
    const key = toStoryStageKey(stage.key);
    if (opponent.kind === "tour") {
      const spec = getTourTeamSpecs(opponent.countrySlug)[opponent.teamIndex];
      const country = countryBySlug.get(opponent.countrySlug);
      if (!opponent.customStars.length) {
        const team = await this.ensureTourTeam(spec, country ? Number(country.id) : null, country?.img_url ?? null);
        return Number(team.teamId);
      }
      // S10: stars must not change the tour team other users meet, so the stage
      // plays its own copy of it (same name, strength and seed) with the stars.
      const copy = await this.repository.ensureGeneratedTeam({
        key,
        kind: "story",
        name: spec.name,
        countryId: country ? Number(country.id) : null,
        imgUrl: country?.img_url ?? null,
        seed: spec.seed,
        spec: {
          strength: spec.strength,
          countrySlug: spec.countrySlug,
          formation: null,
          stars: [],
          customStars: opponent.customStars,
          coachStyle: pickGeneratedCoachStyle(spec.seed, spec.isBoss || isBoss),
        },
      });
      return Number(copy.teamId);
    }
    const country = countryBySlug.get(opponent.countrySlug);
    const seed = hashSeed(key);
    const spec: GeneratedTeamSpec = {
      strength: opponent.strength,
      countrySlug: opponent.countrySlug,
      formation: opponent.formation,
      stars: opponent.stars,
      customStars: opponent.customStars,
      namedPlayers: opponent.namedPlayers,
      coachStyle: pickGeneratedCoachStyle(seed, isBoss),
    };
    const team = await this.repository.ensureGeneratedTeam({
      key,
      kind: "story",
      name: getStoryOpponentName(stage),
      countryId: country ? Number(country.id) : null,
      imgUrl: country?.img_url ?? null,
      seed,
      spec,
    });
    return Number(team.teamId);
  }

  private toStageView(
    stage: StoryStage,
    campain: CampainEntity | null,
    playerByName: Map<string, PlayerEntity> = new Map(),
    fill: (text: string) => string = (text) => text,
  ): StoryStageView {
    const stored = campain?.campainMatches?.find((item) => item.stageKey === toStoryStageKey(stage.key)) ?? null;
    const opponent = stage.opponent;
    const tourSpec = opponent.kind === "tour" ? getTourTeamSpecs(opponent.countrySlug)[opponent.teamIndex] : null;
    // {hlv} also stands in speaker names ("**{hlv}:** …").
    const steps = (items: StoryStep[]) =>
      items.map((step) =>
        step.kind === "line"
          ? { ...step, speaker: fill(step.speaker), text: fill(step.text) }
          : { ...step, text: fill(step.text) },
      );
    const templateNames = opponent.kind === "generated" ? opponent.stars : [];
    const starCards: StoryStarCard[] = [
      ...opponent.customStars.map((star) => ({
        name: star.name,
        position: star.position,
        rating: star.strength,
        skill: star.skill,
        skillSlug: star.skillSlug,
        intro: fill(star.intro),
        source: "story" as const,
      })),
      ...templateNames.map((name) => toTemplateStarCard(name, playerByName.get(name))),
    ];
    return {
      stageKey: stage.key,
      index: stage.index,
      title: stage.title,
      intro: fill(stage.intro),
      winText: fill(stage.winText),
      loseText: fill(stage.loseText),
      introSteps: steps(stage.introSteps),
      winSteps: steps(stage.winSteps),
      loseSteps: steps(stage.loseSteps),
      objective: describeObjective(stage.objective, stage.requiredPlayer, stage.requiresUpgrade),
      requiresUpgrade: stage.requiresUpgrade,
      reward: stage.reward,
      card: stage.card,
      rewardPlayer: stage.rewardPlayer
        ? toRewardPlayerView(stage.rewardPlayer, playerByName.get(stage.rewardPlayer))
        : null,
      opponent: {
        name: tourSpec?.name ?? getStoryOpponentName(stage),
        strength: tourSpec?.strength ?? (opponent.kind === "generated" ? opponent.strength : 0),
        source: opponent.kind,
        stars: [...opponent.customStars.map((star) => star.name), ...templateNames],
        starCards,
      },
      campaignMatchId: stored ? Number(stored.id) : null,
      status: getStageStatus(campain, stage.index, stored),
      match: toMatchView(stored),
    };
  }

  private async assertOwnTeam(teamId: number, user: AuthUser) {
    const team = await this.repository.findTeamById(Number(teamId));
    if (!team) throw new NotFoundException("Không tìm thấy đội");
    if (String(team.userId ?? "") !== String(user.id)) throw new ForbiddenException("Đây không phải đội của bạn");
    return team;
  }
}

/** S12: the star card of a template player named by `ngoi_sao`. */
export function toTemplateStarCard(name: string, player: PlayerEntity | undefined): StoryStarCard {
  const position = player?.positions?.[0]?.position ? String(player.positions[0].position) : null;
  const skill = player?.skills?.[0]?.skill != null ? Number(player.skills[0].skill) : null;
  return {
    name: player?.name ?? name,
    position,
    rating: player ? Math.round(computeOvr(player, position)) : null,
    skill,
    skillSlug: skill == null ? null : (player?.skills?.[0]?.slug ?? getPlayerSkillSlug(skill)),
    intro: "",
    source: "player",
  };
}

/** S13: the reward card of a stage (position, rating and skill of the template). */
export function toRewardPlayerView(name: string, player: PlayerEntity | undefined): StoryRewardPlayerView {
  const card = toTemplateStarCard(name, player);
  return {
    name: card.name,
    position: card.position,
    rating: card.rating,
    skill: card.skill,
    skillSlug: card.skillSlug,
    ...(player ? getTemplatePlayStyleFields(player) : { playStyle: null, playStyleName: null }),
    available: Boolean(player),
  };
}

/**
 * S13: `cau_thu` names that match no template player. Reported as warnings:
 * the stage still plays and pays its other rewards, only the player is missing.
 */
export function findMissingRewardPlayers(
  chapters: StoryChapter[],
  playerByName: Map<string, unknown>,
): StoryIssue[] {
  return chapters.flatMap((chapter) =>
    chapter.stages
      .filter((stage) => stage.rewardPlayer && !playerByName.has(stage.rewardPlayer))
      .map((stage) => ({
        level: "warning" as const,
        line: stage.line,
        chapter: chapter.key,
        stage: stage.title,
        message: `cau_thu: không có cầu thủ "${stage.rewardPlayer}" trong dữ liệu. Màn vẫn chơi được nhưng chưa thưởng cầu thủ`,
      })),
  );
}

export function getStoryOpponentName(stage: StoryStage) {
  return stage.opponent.kind === "generated" && stage.opponent.name
    ? stage.opponent.name
    : `Đối thủ: ${stage.title}`;
}

/**
 * Stage `index` (0-based) of a campaign whose `level` is the first stage not
 * cleared yet (the completion flow raises it only when the stage is cleared).
 */
export function getStageStatus(
  campain: Pick<CampainEntity, "level"> | null,
  index: number,
  stage: Pick<CampainMatchEntity, "match"> | null,
): StageStatus {
  const level = Number(campain?.level ?? 1);
  if (index + 1 < level) return "cleared";
  if (index + 1 > level) return "locked";
  return stage?.match?.status === EMatchStatus.FINISHED ? "retry" : "open";
}

function toMatchView(stage: CampainMatchEntity | null): StageMatchView {
  const match = stage?.match;
  if (!match) return null;
  return {
    id: Number(match.id),
    status: String(match.status),
    homeScore: match.homeScore ?? null,
    awayScore: match.awayScore ?? null,
  };
}

export type { StoryChapter };
