/** logic.md 1.11 LG2: the fixtures of a season, all drawn when it starts. */

export type ScheduledFixture = { round: number; home: number; away: number };

/**
 * A double round robin for an even number of clubs (circle method). The clubs
 * take the places in the order given, so a shuffled list gives another season.
 * The last place stays put while the others turn around it; venues alternate
 * so nobody plays more than two matches in a row at home or away in a leg.
 * The second leg repeats the first with the venues swapped.
 */
export function buildDoubleRoundRobin(clubs: readonly number[]): ScheduledFixture[] {
  const turning = clubs.length - 1;
  if (clubs.length < 2 || clubs.length % 2) throw new Error("A round robin needs an even number of clubs");
  const firstLeg: ScheduledFixture[] = [];
  for (let round = 0; round < turning; round += 1) {
    const place = (index: number) => clubs[((index % turning) + turning) % turning];
    const pairs: Array<[number, number]> = [
      round % 2 === 0 ? [place(round), clubs[turning]] : [clubs[turning], place(round)],
    ];
    for (let gap = 1; gap < clubs.length / 2; gap += 1) {
      const [first, second] = [place(round + gap), place(round - gap)];
      pairs.push(gap % 2 ? [second, first] : [first, second]);
    }
    pairs.forEach(([home, away]) => firstLeg.push({ round: round + 1, home, away }));
  }
  return [
    ...firstLeg,
    ...firstLeg.map(({ round, home, away }) => ({ round: round + turning, home: away, away: home })),
  ];
}

/** Fisher–Yates with a seeded random source. */
export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}
