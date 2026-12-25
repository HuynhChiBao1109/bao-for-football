/** logic.md 1.11: the words and small sums the league screens and the match result share. */
import type { TFunction } from '@/i18n';
import type { ColorName } from '@/theme';
import type { LeagueClub, LeagueDivision, LeagueFixture, LeagueOutcome, LeagueResult } from '@/types';

export const divisionName = (t: TFunction, division: LeagueDivision) => t(`league.division.${division}`);

/** LG10: where the club plays next: one division up or down, or the same one. */
export function divisionAfter(division: LeagueDivision, outcome: LeagueOutcome): LeagueDivision {
  if (outcome === 'promoted') return Math.max(0, division - 1) as LeagueDivision;
  if (outcome === 'relegated') return Math.min(6, division + 1) as LeagueDivision;
  return division;
}

/** "Lên Hạng 4", "Vô địch Cấp cao": what the season came to. */
export function outcomeTitle(t: TFunction, outcome: LeagueOutcome, division: LeagueDivision, next?: LeagueDivision | null) {
  return t(`league.outcomeTitle.${outcome}`, {
    division: divisionName(t, next ?? divisionAfter(division, outcome)),
  });
}

export const OUTCOME_TONE: Record<LeagueOutcome, ColorName> = {
  promoted: 'ok',
  champion: 'ok',
  relegated: 'danger',
  stayed: 'ash',
};

export const RESULT_TONE: Record<LeagueResult, ColorName> = { win: 'ok', draw: 'ash', loss: 'danger' };

/** The other club of a match of the user's club. */
export const opponentOf = (fixture: LeagueFixture): LeagueClub => (fixture.home.isUser ? fixture.away : fixture.home);

/** "2 : 1", home first; null while the match is not over. */
export function scoreOf(fixture: LeagueFixture): string | null {
  if (fixture.status !== 'finished') return null;
  return `${fixture.homeScore ?? 0} : ${fixture.awayScore ?? 0}`;
}

/** How a finished match went for the user's club, whichever side it was on. */
export function ownResultOf(fixture: LeagueFixture): LeagueResult | null {
  if (fixture.status !== 'finished') return null;
  const margin = Number(fixture.homeScore ?? 0) - Number(fixture.awayScore ?? 0);
  return resultFromMargin(fixture.home.isUser ? margin : -margin);
}

export function resultFromMargin(margin: number): LeagueResult {
  return margin > 0 ? 'win' : margin < 0 ? 'loss' : 'draw';
}

/** "+8", "0", "-3". */
export const signed = (value: number) => (value > 0 ? `+${value}` : String(value));
