import { useMemo, useState } from 'react';
import { Banner } from '../feedback';
import { CheckIcon, LockIcon, TrophyIcon } from '../icons';
import {
  STATUS_LABEL,
  formatMoney,
  trainingCardName,
  useStartTourCountry,
  useTour,
} from '../../hooks/useGameModes';
import { TacticsPopup } from '../../pages/TacticsPage';
import { Flag, ModeStat } from './ModeParts';
import type { StageStatus, TourCountryView, TourTeamView } from '../../types';
import './modes.css';

/**
 * logic.md 1.7: friendly tour by country. Countries on the left (they open one
 * after another), the opponents of the chosen country on the right.
 */
export function TourPopup({ teamId }: { teamId: number }) {
  const { data, isLoading, error } = useTour(teamId);
  const startCountry = useStartTourCountry(teamId);
  const [pickedSlug, setPickedSlug] = useState<string | null>(null);
  const [campaignMatchId, setCampaignMatchId] = useState('');
  const [startError, setStartError] = useState('');

  const countries = useMemo(() => data?.countries ?? [], [data]);
  const current =
    countries.find((country) => country.slug === pickedSlug) ??
    countries.find((country) => country.unlocked && !country.finished) ??
    [...countries].reverse().find((country) => country.unlocked) ??
    countries[0] ??
    null;

  const totals = useMemo(() => {
    const teams = countries.flatMap((country) => country.teams);
    const cleared = teams.filter((team) => team.status === 'cleared');
    const earned =
      cleared.reduce((sum, team) => sum + team.reward, 0) +
      countries.filter((country) => country.finished).reduce((sum, country) => sum + country.bonus, 0);
    return {
      countriesDone: countries.filter((country) => country.finished).length,
      teamsCleared: cleared.length,
      teamsTotal: teams.length,
      earned,
    };
  }, [countries]);

  async function play(country: TourCountryView, team: TourTeamView) {
    setStartError('');
    if (team.campaignMatchId) {
      setCampaignMatchId(String(team.campaignMatchId));
      return;
    }
    if (country.countryId === null) {
      setStartError(`Chưa có quốc gia "${country.name}" trong dữ liệu. Hãy báo quản trị viên.`);
      return;
    }
    try {
      // The first match of a country also creates its opponents (logic.md 1.7 T7).
      const next = await startCountry.mutateAsync({ countryId: country.countryId });
      const stage = next.countries
        .find((item) => item.slug === country.slug)
        ?.teams.find((item) => item.stageKey === team.stageKey);
      if (stage?.campaignMatchId) setCampaignMatchId(String(stage.campaignMatchId));
    } catch (cause) {
      setStartError((cause as Error).message);
    }
  }

  return (
    <div className="club-popup mode-popup">
      <div className="club-popup__stats">
        <ModeStat label="Quốc gia đã xong" value={`${totals.countriesDone}/${countries.length || 8}`} />
        <ModeStat label="Đội đã thắng" value={`${totals.teamsCleared}/${totals.teamsTotal || 59}`} />
        <ModeStat label="Thưởng đã nhận" value={formatMoney(totals.earned)} tone="gold" />
      </div>

      {error ? <Banner text={(error as Error).message} tone="error" /> : null}
      {startError ? <Banner text={startError} tone="error" /> : null}

      {isLoading ? (
        <div className="club-popup__loading" role="status">Đang tải chuyến du đấu...</div>
      ) : (
        <div className="mode-layout">
          <nav className="mode-rail" aria-label="Các quốc gia">
            {countries.map((country) => (
              <button
                key={country.slug}
                type="button"
                className="mode-rail__item"
                data-active={country.slug === current?.slug}
                data-locked={!country.unlocked}
                data-done={country.finished}
                aria-pressed={country.slug === current?.slug}
                onClick={() => setPickedSlug(country.slug)}
              >
                <Flag slug={country.slug} name={country.name} />
                <span className="mode-rail__text">
                  <strong>{country.name}</strong>
                  <small>
                    {country.finished
                      ? 'Đã xong'
                      : country.unlocked
                        ? `${country.clearedCount}/${country.teamCount} đội`
                        : 'Chưa mở'}
                  </small>
                </span>
                {country.finished ? (
                  <CheckIcon size={16} className="mode-rail__mark" />
                ) : !country.unlocked ? (
                  <LockIcon size={16} className="mode-rail__mark" />
                ) : null}
              </button>
            ))}
          </nav>

          {current ? (
            <section className="mode-detail" aria-label={`Du đấu ${current.name}`}>
              <header className="mode-detail__head">
                <Flag slug={current.slug} name={current.name} large />
                <div>
                  <p className="mode-detail__kicker">Chặng {current.index + 1}</p>
                  <h3>{current.name}</h3>
                  <p className="mode-detail__copy">
                    {current.unlocked
                      ? `${current.teamCount} đội, đá lần lượt. Thắng để mở đội kế tiếp, hoà hoặc thua thì đá lại.`
                      : `Thắng hết các đội của ${countries[current.index - 1]?.name ?? 'quốc gia trước'} để mở.`}
                  </p>
                </div>
                <div className="mode-bonus" data-done={current.finished}>
                  <TrophyIcon size={18} />
                  <span>
                    {current.finished ? 'Đã nhận thưởng xong nước' : 'Thưởng xong nước'}
                    <strong>+{formatMoney(current.bonus)}</strong>
                    <small>{trainingCardName(current.card)}</small>
                  </span>
                </div>
              </header>

              <div className="mode-stage-grid">
                {current.teams.map((team) => (
                  <TourTeamCard
                    key={team.stageKey}
                    team={team}
                    status={current.unlocked ? team.status : 'locked'}
                    isStarting={startCountry.isPending}
                    onPlay={() => void play(current, team)}
                  />
                ))}
              </div>
            </section>
          ) : (
            <div className="club-popup__loading">Chưa có quốc gia nào trong chuyến du đấu.</div>
          )}
        </div>
      )}

      {campaignMatchId ? (
        <TacticsPopup campaignMatchId={campaignMatchId} onClose={() => setCampaignMatchId('')} />
      ) : null}
    </div>
  );
}

function TourTeamCard({
  team,
  status,
  isStarting,
  onPlay,
}: {
  team: TourTeamView;
  status: StageStatus;
  isStarting: boolean;
  onPlay: () => void;
}) {
  const playable = status === 'open' || status === 'retry';
  return (
    <article className="mode-stage" data-status={status} data-boss={team.isBoss}>
      <span className="mode-stage__label">
        {team.isBoss ? 'Đội trùm' : `Đội ${team.index + 1}`} · {STATUS_LABEL[status]}
      </span>
      <strong className="mode-stage__name">{team.name}</strong>
      <dl className="mode-stage__facts">
        <div>
          <dt>Sức mạnh</dt>
          <dd>{team.strength}</dd>
        </div>
        <div>
          <dt>Thưởng</dt>
          <dd data-tone="gold">{formatMoney(team.reward)}</dd>
        </div>
      </dl>
      {team.match && team.match.status === 'finished' ? (
        <p className="mode-stage__score">
          Trận gần nhất {team.match.homeScore ?? 0} : {team.match.awayScore ?? 0}
        </p>
      ) : null}
      <button
        type="button"
        className="mode-stage__button"
        disabled={!playable || isStarting}
        onClick={onPlay}
      >
        {status === 'cleared' ? <CheckIcon size={16} /> : status === 'locked' ? <LockIcon size={16} /> : null}
        {status === 'cleared'
          ? 'Đã thắng'
          : status === 'locked'
            ? 'Chưa mở'
            : status === 'retry'
              ? 'Đá lại'
              : 'Bắt đầu trận'}
      </button>
    </article>
  );
}
