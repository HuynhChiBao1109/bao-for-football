/**
 * logic.md 1.7: the friendly tour. Countries in order (T1), opponent strength
 * (T4) and rewards (T6). Names are invented combinations of common given and
 * family names; they are not meant to be any real player. Cities and names are
 * written in international spelling without diacritics (logic.md 29 EN8).
 */

export type TourCountryConfig = {
  /** countries.slug */
  slug: string;
  /** Vietnamese label shown when the countries row has no translation. */
  label: string;
  /** English country name, used in team names ("Vietnam All-Stars", logic.md 29 EN8). */
  englishName: string;
  teamCount: number;
  cities: string[];
  givenNames: string[];
  familyNames: string[];
  /** East Asian name order (family name first). */
  familyFirst?: boolean;
};

export const TOUR_COUNTRIES: readonly TourCountryConfig[] = Object.freeze([
  {
    slug: "vietnam",
    label: "Việt Nam",
    englishName: "Vietnam",
    teamCount: 5,
    cities: ["Hanoi", "Haiphong", "Da Nang", "Hue", "Nha Trang", "Can Tho", "Quy Nhon", "Da Lat"],
    givenNames: [
      "Minh Khoa", "Gia Bao", "Duc Thinh", "Hai Dang", "Bao Long", "Nhat Minh", "Trung Kien",
      "Khanh Duy", "Phuc An", "Thien Nhan", "Quoc Bao", "Tuan Kiet", "Hoang Phuc", "Anh Khoi",
    ],
    familyNames: ["Nguyen", "Tran", "Le", "Pham", "Hoang", "Phan", "Vu", "Dang", "Bui", "Do", "Ngo"],
    familyFirst: true,
  },
  {
    slug: "thailand",
    label: "Thái Lan",
    englishName: "Thailand",
    teamCount: 6,
    cities: ["Bangkok", "Chiang Mai", "Phuket", "Khon Kaen", "Pattaya", "Udon Thani", "Hat Yai"],
    givenNames: [
      "Anan", "Krit", "Narong", "Pakorn", "Thanawat", "Wirat", "Chayut", "Phuwanat", "Sarawut",
      "Kittipong", "Nattapong", "Somsak",
    ],
    familyNames: ["Srisuk", "Wongsakul", "Thongchai", "Saelim", "Boonmee", "Rattanakorn", "Chaiyasit"],
  },
  {
    slug: "japan",
    label: "Nhật Bản",
    englishName: "Japan",
    teamCount: 6,
    cities: ["Osaka", "Nagoya", "Sapporo", "Fukuoka", "Sendai", "Kobe", "Hiroshima", "Niigata"],
    givenNames: [
      "Haruto", "Sota", "Yuto", "Riku", "Kaito", "Ren", "Hinata", "Sora", "Daiki", "Kenta",
      "Takumi", "Shun",
    ],
    familyNames: [
      "Sato", "Suzuki", "Takahashi", "Tanaka", "Watanabe", "Ito", "Yamamoto", "Nakamura",
      "Kobayashi", "Kato",
    ],
  },
  {
    slug: "south-korea",
    label: "Hàn Quốc",
    englishName: "South Korea",
    teamCount: 7,
    cities: ["Busan", "Incheon", "Daegu", "Gwangju", "Daejeon", "Ulsan", "Suwon", "Jeonju"],
    givenNames: [
      "Min-jun", "Seo-jun", "Do-yun", "Ha-joon", "Ji-ho", "Joon-woo", "Hyun-woo", "Ye-jun",
      "Si-woo", "Eun-ho", "Tae-yang",
    ],
    familyNames: ["Kim", "Lee", "Park", "Choi", "Jung", "Kang", "Cho", "Yoon", "Jang", "Lim"],
    familyFirst: true,
  },
  {
    slug: "netherlands",
    label: "Hà Lan",
    englishName: "Netherlands",
    teamCount: 8,
    cities: ["Utrecht", "Groningen", "Breda", "Leiden", "Zwolle", "Arnhem", "Tilburg", "Haarlem"],
    givenNames: [
      "Daan", "Sem", "Lucas", "Levi", "Finn", "Milan", "Jesse", "Thijs", "Bram", "Ruben", "Stijn",
    ],
    familyNames: ["de Vries", "Bakker", "Visser", "Smit", "Meijer", "Mulder", "Bos", "Vos", "Peters"],
  },
  {
    slug: "portugal",
    label: "Bồ Đào Nha",
    englishName: "Portugal",
    teamCount: 8,
    cities: ["Braga", "Coimbra", "Faro", "Aveiro", "Leiria", "Evora", "Viseu", "Setubal"],
    givenNames: [
      "Tiago", "Diogo", "Rodrigo", "Afonso", "Duarte", "Martim", "Goncalo", "Rafael", "Tomas",
      "Henrique", "Simao",
    ],
    familyNames: [
      "Santos", "Ferreira", "Pereira", "Oliveira", "Costa", "Rodrigues", "Martins", "Sousa", "Gomes",
    ],
  },
  {
    slug: "germany",
    label: "Đức",
    englishName: "Germany",
    teamCount: 9,
    cities: ["Hamburg", "Cologne", "Leipzig", "Bremen", "Hanover", "Nuremberg", "Freiburg", "Mainz", "Kiel"],
    givenNames: [
      "Lukas", "Leon", "Jonas", "Elias", "Paul", "Felix", "Noah", "Moritz", "Jannik", "Tobias",
      "Florian",
    ],
    familyNames: [
      "Schmidt", "Schneider", "Fischer", "Weber", "Meyer", "Wagner", "Becker", "Hoffmann", "Koch",
    ],
  },
  {
    slug: "brazil",
    label: "Brazil",
    englishName: "Brazil",
    teamCount: 10,
    cities: [
      "Recife", "Fortaleza", "Curitiba", "Salvador", "Manaus", "Belem", "Goiania", "Natal",
      "Campinas", "Florianopolis",
    ],
    givenNames: [
      "Gabriel", "Arthur", "Davi", "Matheus", "Pedro", "Lucas", "Rafael", "Vinicius", "Bruno",
      "Thiago", "Enzo", "Murilo",
    ],
    familyNames: [
      "Souza", "Oliveira", "Lima", "Pereira", "Carvalho", "Ribeiro", "Almeida", "Barbosa", "Rocha",
    ],
  },
]);

/** Team-name endings; the boss is "<country> All-Stars". */
export const TOUR_TEAM_SUFFIXES = Object.freeze([
  "Tigers", "Falcons", "Storm", "Rovers", "Comets", "Lions", "Wolves", "Titans", "Sparks", "Ravens",
]);

/**
 * Team-name endings of the Vietnamese leg, in English since logic.md 29 EN8
 * (same order as the old Vietnamese list: Sao Đỏ, Rồng Vàng, Hổ Biển, Đại Bàng,
 * Sấm Sét, Chiến Mã, Thần Phong, Lửa Thiêng).
 */
export const TOUR_TEAM_SUFFIXES_VI = Object.freeze([
  "Red Stars", "Golden Dragons", "Sea Tigers", "Eagles", "Thunder", "Stallions", "Whirlwinds",
  "Sacred Flames",
]);

export const TOUR_BALANCE = Object.freeze({
  /** T4: country k has base strength baseStrength + strengthPerCountry × k. */
  baseStrength: 56,
  strengthPerCountry: 4.5,
  /** Ordinary teams rise from base to base + this. */
  ordinarySpread: 6,
  /** The last team (boss) is base + this. */
  bossLift: 9,
  maxStrength: 95,
  /** T6: win reward = (rewardBase + rewardPerCountry × k) million × (1 + rewardPerTeam × j). */
  rewardBase: 0.8,
  rewardPerCountry: 0.45,
  rewardPerTeam: 0.12,
  bossRewardFactor: 2,
  /** T6: country bonus = (bonusBase + bonusPerCountry × k) million. */
  bonusBase: 2,
  bonusPerCountry: 1.5,
  /** Reserved userPlayerId range for generated players (no clash with real ones). */
  generatedPlayerIdBase: 800_000_000,
  generatedPlayerIdStride: 100,
});

const MILLION = 1_000_000;
const roundTo100k = (value: number) => Math.round(value / 100_000) * 100_000;

/** T4 */
export function getTourTeamStrength(countryIndex: number, teamIndex: number, teamCount: number) {
  const balance = TOUR_BALANCE;
  const base = balance.baseStrength + balance.strengthPerCountry * countryIndex;
  const isBoss = teamIndex >= teamCount - 1;
  const value = isBoss
    ? base + balance.bossLift
    : base + (balance.ordinarySpread * teamIndex) / Math.max(1, teamCount - 2);
  return Math.min(balance.maxStrength, Math.round(value));
}

/** T6: reward for the first win against this team. */
export function getTourTeamReward(countryIndex: number, teamIndex: number, teamCount: number) {
  const balance = TOUR_BALANCE;
  const unit = (balance.rewardBase + balance.rewardPerCountry * countryIndex) * MILLION;
  const isBoss = teamIndex >= teamCount - 1;
  const reward = unit * (1 + balance.rewardPerTeam * teamIndex) * (isBoss ? balance.bossRewardFactor : 1);
  return roundTo100k(reward);
}

/** T6: extra budget for finishing a country. */
export function getTourCountryBonus(countryIndex: number) {
  return roundTo100k((TOUR_BALANCE.bonusBase + TOUR_BALANCE.bonusPerCountry * countryIndex) * MILLION);
}

/** T6: training card for finishing a country (shop item codes, logic.md 5.9). */
export function getTourCountryCard(countryIndex: number) {
  return countryIndex < 3 ? "training_card_s" : countryIndex < 6 ? "training_card_m" : "training_card_l";
}

export function getTourCountryIndex(slug: string | null | undefined) {
  return TOUR_COUNTRIES.findIndex((country) => country.slug === slug);
}

/** The stable key of a tour team (also its generated_teams.key). */
export function getTourTeamKey(slug: string, teamIndex: number) {
  return `tour:${slug}:${teamIndex + 1}`;
}

/** 32-bit FNV-1a, so seeds stay the same across runs and machines. */
export function hashSeed(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export type TourTeamSpec = {
  key: string;
  countrySlug: string;
  countryIndex: number;
  teamIndex: number;
  name: string;
  strength: number;
  reward: number;
  isBoss: boolean;
  seed: number;
};

/** T1, T4–T6: the teams of one country, the same for every user. */
export function getTourTeamSpecs(slug: string): TourTeamSpec[] {
  const countryIndex = getTourCountryIndex(slug);
  if (countryIndex < 0) return [];
  const country = TOUR_COUNTRIES[countryIndex];
  const suffixes = country.slug === "vietnam" ? TOUR_TEAM_SUFFIXES_VI : TOUR_TEAM_SUFFIXES;
  return Array.from({ length: country.teamCount }, (_, teamIndex) => {
    const isBoss = teamIndex === country.teamCount - 1;
    const seed = hashSeed(getTourTeamKey(slug, teamIndex));
    const city = country.cities[teamIndex % country.cities.length];
    const suffix = suffixes[seed % suffixes.length];
    return {
      key: getTourTeamKey(slug, teamIndex),
      countrySlug: slug,
      countryIndex,
      teamIndex,
      name: isBoss ? `${country.englishName} All-Stars` : `${city} ${suffix}`,
      strength: getTourTeamStrength(countryIndex, teamIndex, country.teamCount),
      reward: getTourTeamReward(countryIndex, teamIndex, country.teamCount),
      isBoss,
      seed,
    };
  });
}
