import { Injectable } from "@nestjs/common";
import { PlayerEntity } from "./entities/player-admin.entity";
import { DEFAULT_PLAYER_AI_PROFILE, PlayerAiProfile } from "./player-ai.types";

const ISAGI_AI_PROFILE: PlayerAiProfile = {
  code: "isagi",
  label: "Isagi space infiltrator",
  tendencies: {
    defensiveWorkRate: 0.72,
    stayForwardBias: 0.58,
    passBias: 1.04,
    shootBias: 1.34,
    dribbleBias: 0.92,
    flairBias: 0.42,
    riskTaking: 0.82,
    offBallRunBias: 1.68,
    boxInfiltrationBias: 0.94,
    shootSkillChargeMultiplier: 1.28,
    dribbleSkillChargeMultiplier: 0.9,
  },
};

const PLAYER_AI_BY_KEY: Record<string, PlayerAiProfile> = {
  loki: {
    code: "loki",
    label: "Loki creative finisher",
    tendencies: {
      defensiveWorkRate: 0.18,
      stayForwardBias: 0.88,
      passBias: 0.54,
      shootBias: 1.42,
      dribbleBias: 1.46,
      flairBias: 0.84,
      riskTaking: 0.86,
      offBallRunBias: 1.18,
      boxInfiltrationBias: 0.34,
      shootSkillChargeMultiplier: 1.24,
      dribbleSkillChargeMultiplier: 1.28,
      // logic.md 25.26 L4: shoots and combines, rarely sets others up to shoot.
      comboBias: 1.5,
      assistBias: 0.6,
    },
  },
  isagi: ISAGI_AI_PROFILE,
  "isagi-yoichi": ISAGI_AI_PROFILE,
  // logic.md 8.5: the four special players added on 2026-12-17.
  "oren-kastell": {
    code: "oren-kastell",
    label: "Oren Kastell shot-stopper",
    tendencies: {
      ...DEFAULT_PLAYER_AI_PROFILE.tendencies,
      defensiveWorkRate: 1.1,
      riskTaking: 0.35,
    },
  },
  "dario-brask": {
    code: "dario-brask",
    label: "Dario Brask ball-winning tank",
    tendencies: {
      ...DEFAULT_PLAYER_AI_PROFILE.tendencies,
      defensiveWorkRate: 1.35,
      stayForwardBias: 0,
      passBias: 1.1,
      dribbleBias: 0.8,
      riskTaking: 0.55,
      offBallRunBias: 0.8,
    },
  },
  "tiago-marlen": {
    code: "tiago-marlen",
    label: "Tiago Marlen overlapping crosser",
    tendencies: {
      ...DEFAULT_PLAYER_AI_PROFILE.tendencies,
      defensiveWorkRate: 1.05,
      passBias: 1.15,
      dribbleBias: 1.05,
      riskTaking: 0.6,
      offBallRunBias: 1.7,
      boxInfiltrationBias: 0.05,
      // logic.md 8.5 AC2b: crosses early and often.
      crossBias: 1.9,
    },
  },
  "caio-venturim": {
    code: "caio-venturim",
    label: "Caio Venturim inside-cutting curler",
    tendencies: {
      ...DEFAULT_PLAYER_AI_PROFILE.tendencies,
      defensiveWorkRate: 0.55,
      stayForwardBias: 0.6,
      passBias: 0.85,
      shootBias: 1.8,
      dribbleBias: 1.3,
      flairBias: 0.6,
      riskTaking: 0.72,
      offBallRunBias: 1.1,
      boxInfiltrationBias: 0.15,
      // logic.md 8.5 TV2: his curler is ready about every 40 s.
      shootSkillChargeMultiplier: 2,
      cutInsideBias: 1.7,
    },
  },
};

@Injectable()
export class PlayerAiService {
  getProfileForPlayer(player: Pick<PlayerEntity, "name" | "slug">): PlayerAiProfile {
    const keys = [
      normalizePlayerAiKey(player.slug),
      normalizePlayerAiKey(player.name),
      normalizePlayerAiKey(player.name).split("-")[0],
    ].filter(Boolean);

    for (const key of keys) {
      const profile = PLAYER_AI_BY_KEY[key];
      if (profile) return profile;
    }

    return DEFAULT_PLAYER_AI_PROFILE;
  }
}

function normalizePlayerAiKey(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
