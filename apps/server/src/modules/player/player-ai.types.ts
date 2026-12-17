export type PlayerAiTendencies = {
  defensiveWorkRate: number;
  stayForwardBias: number;
  passBias: number;
  shootBias: number;
  dribbleBias: number;
  flairBias: number;
  riskTaking: number;
  offBallRunBias: number;
  boxInfiltrationBias: number;
  shootSkillChargeMultiplier: number;
  dribbleSkillChargeMultiplier: number;
  /** logic.md 25.26 L2: taste for one-twos and give-and-go (1 = neutral). */
  comboBias?: number;
  /** L3: weight on passes whose value is a teammate's shot (< 1 = finishes himself). */
  assistBias?: number;
};

export type PlayerAiProfile = {
  code: string;
  label: string;
  tendencies: PlayerAiTendencies;
};

export const DEFAULT_PLAYER_AI_PROFILE: PlayerAiProfile = {
  code: "balanced",
  label: "Balanced AI",
  tendencies: {
    defensiveWorkRate: 1,
    stayForwardBias: 0,
    passBias: 1,
    shootBias: 1,
    dribbleBias: 1,
    flairBias: 0,
    riskTaking: 0.5,
    offBallRunBias: 1,
    boxInfiltrationBias: 0,
    shootSkillChargeMultiplier: 1,
    dribbleSkillChargeMultiplier: 1,
  },
};
