import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatMoney, useStartTourCountry, useTour } from '@/hooks/useGameModes';
import { useTeam } from '@/hooks/useTeam';
import { space } from '@/theme';
import type { TourCountryView, TourTeamView } from '@/types';
import { Button, EmptyState, hapticWarning, Loading, Notice, Screen, ScreenHeader } from '@/ui';
import { ScreenMark, SummaryStrip } from './parts';
import { CountrySection, teamToPlay } from './tour/CountrySection';
import { useRunScroll } from './useRunScroll';

/**
 * logic.md 1.7: friendly tour by country. The countries are the legs of the
 * trip, one under the other (they open one after another); the leg you are on
 * is open and shows its teams, with the team to play now as the cyan ticket.
 */
export function TourScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const team = useTeam();
  const { data, isPending, error, refetch, isRefetching } = useTour(team.teamId);
  const startCountry = useStartTourCountry(team.teamId);
  // undefined: the leg the tour is on; null: every country closed; else the picked one.
  const [pickedSlug, setPickedSlug] = useState<string | null | undefined>(undefined);
  const [startError, setStartError] = useState('');
  const firstFocus = useRef(true);

  // A match changes the teams: refresh when coming back from one.
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ['gameModes'] });
    }, [queryClient]),
  );

  const countries = useMemo(() => data?.countries ?? [], [data]);
  const onTour =
    countries.find((country) => country.unlocked && !country.finished) ??
    [...countries].reverse().find((country) => country.unlocked) ??
    countries[0] ??
    null;
  const current =
    pickedSlug === null ? null : ((pickedSlug ? countries.find((country) => country.slug === pickedSlug) : null) ?? onTour);

  const totals = useMemo(() => {
    const teams = countries.flatMap((country) => country.teams);
    const cleared = teams.filter((item) => item.status === 'cleared');
    const earned =
      cleared.reduce((sum, item) => sum + item.reward, 0) +
      countries.filter((country) => country.finished).reduce((sum, country) => sum + country.bonus, 0);
    return {
      countriesDone: countries.filter((country) => country.finished).length,
      teamsCleared: cleared.length,
      teamsTotal: teams.length,
      earned,
    };
  }, [countries]);

  // The open country comes into view by itself, down to its team to play, and again after each win.
  const toPlay = current ? teamToPlay(current) : null;
  const run = useRunScroll(current ? `${current.slug}:${toPlay?.stageKey ?? ''}` : '', {
    section: Boolean(current),
    target: Boolean(toPlay),
  });

  function goToMatch(campaignMatchId: number) {
    router.push({ pathname: '/pre-match', params: { campaignMatchId: String(campaignMatchId) } });
  }

  async function play(country: TourCountryView, item: TourTeamView) {
    setStartError('');
    if (item.campaignMatchId) {
      goToMatch(item.campaignMatchId);
      return;
    }
    if (country.countryId === null) {
      hapticWarning();
      setStartError(`Chưa có quốc gia "${country.name}" trong dữ liệu. Hãy báo quản trị viên.`);
      return;
    }
    try {
      // The first match of a country also creates its opponents (logic.md 1.7 T7).
      const next = await startCountry.mutateAsync({ countryId: country.countryId });
      const stage = next.countries
        .find((entry) => entry.slug === country.slug)
        ?.teams.find((entry) => entry.stageKey === item.stageKey);
      if (stage?.campaignMatchId) {
        goToMatch(stage.campaignMatchId);
        return;
      }
      hapticWarning();
      setStartError('Chưa tạo được trận với đội này. Quay lại sảnh, mở lại Du đấu rồi thử lại.');
    } catch (cause) {
      hapticWarning();
      setStartError((cause as Error).message);
    }
  }

  function toggle(slug: string) {
    setStartError('');
    setPickedSlug(current?.slug === slug ? null : slug);
  }

  return (
    <Screen
      scroll={false}
      bleed
      contentStyle={styles.page}
      header={
        <ScreenHeader
          title="Du đấu"
          hint="Đá giao hữu qua từng nước. Thắng hết một nước để nhận thưởng và mở nước kế tiếp."
          tutBack="club-modal-close"
        />
      }
    >
      <ScreenMark id="club-modal" />

      {isPending ? (
        <Loading label="Đang tải chuyến du đấu…" />
      ) : !countries.length ? (
        <View style={styles.blank}>
          {error ? (
            <EmptyState
              title="Chưa tải được chuyến du đấu"
              hint={error.message}
              actionLabel={isRefetching ? 'Đang tải lại…' : 'Tải lại'}
              onAction={() => void refetch()}
            />
          ) : (
            <EmptyState
              title="Chưa có quốc gia nào trong chuyến du đấu"
              hint="Dữ liệu du đấu chưa sẵn sàng. Tải lại, hoặc đá Story trong lúc chờ."
              actionLabel={isRefetching ? 'Đang tải lại…' : 'Tải lại'}
              onAction={() => void refetch()}
            />
          )}
        </View>
      ) : (
        <ScrollView
          ref={run.scroll}
          onLayout={run.onViewport}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xxl }]}
        >
          {error ? (
            <View style={styles.notices}>
              <Notice tone="error">Chưa cập nhật được chuyến du đấu. {error.message}</Notice>
              <Button label="Tải lại" variant="quiet" loading={isRefetching} onPress={() => void refetch()} />
            </View>
          ) : null}

          <View ref={run.list} collapsable={false} onLayout={run.onList}>
            {countries.map((country) => {
              const open = country.slug === current?.slug;
              return (
                <View
                  key={country.slug}
                  ref={open ? run.section : undefined}
                  collapsable={false}
                  onLayout={open ? run.onSection : undefined}
                >
                  <CountrySection
                    country={country}
                    previousName={countries.find((item) => item.index === country.index - 1)?.name ?? null}
                    open={open}
                    starting={startCountry.isPending}
                    error={open ? startError : ''}
                    onToggle={() => toggle(country.slug)}
                    onPlay={(item) => void play(country, item)}
                    ticketRef={open ? run.target : undefined}
                    onTicketLayout={open ? run.onTarget : undefined}
                  />
                </View>
              );
            })}
          </View>

          <SummaryStrip
            stats={[
              { label: 'Quốc gia đã xong', value: `${totals.countriesDone}/${countries.length || 8}` },
              { label: 'Đội đã thắng', value: `${totals.teamsCleared}/${totals.teamsTotal || 59}` },
              { label: 'Thưởng đã nhận', value: formatMoney(totals.earned), tone: 'gold' },
            ]}
          />
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // The list ends under the home indicator.
  page: { paddingBottom: 0 },
  blank: { paddingHorizontal: space.xl },
  content: { gap: space.lg },
  notices: { paddingHorizontal: space.xl, gap: space.sm },
});
