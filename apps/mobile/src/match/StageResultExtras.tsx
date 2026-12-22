/**
 * Extra lines of the match result for the tour (country bonus, card) and the
 * story (stage text, objective checks, card, the new player): logic.md 1.7 T6,
 * 1.8 S5 to S8. Same conditions and texts as the web client.
 */
import { StyleSheet, View } from 'react-native';
import { PlayerStyleBadge } from '@/components/PlayerStyleBadge';
import { StoryTranscript } from '@/components/StoryDialogue';
import { skillName } from '@/enums/skill';
import { trainingCardName } from '@/hooks/useGameModes';
import { useManagerName } from '@/hooks/useTeam';
import { formatMoney, useT } from '@/i18n';
import { BRAND_MARK_SOURCE } from '@/lib/referenceImage';
import { fillStoryText, storyPositionLabel } from '@/lib/story';
import { color, space } from '@/theme';
import type { CampaignCompletion } from '@/types';
import { Button, GameImage, Icon, Txt } from '@/ui';
import { skillIcon } from './skills';

export function StageResultExtras({
  completion,
  teamName,
  onReplayStory,
}: {
  completion?: CampaignCompletion | null;
  /** Fills {doi_nha} in the story steps and text (S11). */
  teamName?: string | null;
  /** Plays the "Thắng" / "Thua" dialogue again. */
  onReplayStory?: () => void;
}) {
  const t = useT();
  // logic.md 1.9 OB7: the result texts arrive from the server with {hlv} still in them.
  const managerName = useManagerName();
  if (!completion) return null;
  const checks = completion.objectiveChecks ?? [];
  const bonus = Number(completion.bonusGranted ?? 0);
  const item = completion.itemGranted ?? null;
  const player = completion.playerGranted ?? null;
  const storySteps = completion.storySteps ?? [];
  if (!checks.length && !completion.storyText && !storySteps.length && !bonus && !item && !player) return null;

  const playerSkill = player?.skills?.[0] ?? null;
  const playerPosition = player?.position ? storyPositionLabel(player.position) : '';

  return (
    <View style={styles.extras}>
      {storySteps.length ? (
        <View style={styles.story}>
          {completion.stageTitle ? <Txt variant="title">{completion.stageTitle}</Txt> : null}
          <View style={styles.transcript}>
            <StoryTranscript steps={storySteps} teamName={teamName} label={completion.stageTitle ?? undefined} />
          </View>
          {onReplayStory ? (
            <Button
              variant="quiet"
              size="md"
              icon="book-open-variant"
              label={t('match.result.viewDialogueAgain')}
              onPress={onReplayStory}
            />
          ) : null}
        </View>
      ) : completion.storyText ? (
        <View style={styles.story}>
          {completion.stageTitle ? <Txt variant="title">{completion.stageTitle}</Txt> : null}
          {fillStoryText(completion.storyText, teamName, managerName).split(/\n{2,}/).map((paragraph, index) => (
            <Txt key={index} variant="body" tone="ash">
              {paragraph}
            </Txt>
          ))}
        </View>
      ) : null}

      {checks.length ? (
        <View accessibilityLabel={t('match.result.objectivesA11y')}>
          {checks.map((check) => (
            <View
              key={check.code}
              accessible
              accessibilityLabel={
                check.met
                  ? t('match.result.objectiveMetA11y', { objective: check.label })
                  : t('match.result.objectiveNotMetA11y', { objective: check.label })
              }
              style={styles.row}
            >
              <Icon name={check.met ? 'check' : 'close'} size={18} tone={check.met ? 'ok' : 'danger'} />
              <Txt variant="body" style={styles.fill}>
                {check.label}
              </Txt>
              <Txt variant="smallStrong" tone={check.met ? 'ok' : 'danger'}>
                {check.met ? t('match.result.objectiveMet') : t('match.result.objectiveNotMet')}
              </Txt>
            </View>
          ))}
        </View>
      ) : null}

      {bonus > 0 ? (
        <View style={styles.row}>
          <Txt variant="body" style={styles.fill}>
            {t('match.result.countryReward')}
          </Txt>
          <Txt variant="figure" tone="goldInk">
            +{formatMoney(bonus)}
          </Txt>
        </View>
      ) : null}

      {item ? (
        <View style={styles.row}>
          <Txt variant="body" style={styles.fill}>
            {t('match.result.itemGranted')}
          </Txt>
          <Txt variant="bodyStrong" tone="goldInk" numberOfLines={1} style={styles.itemName}>
            {trainingCardName(item)}
          </Txt>
        </View>
      ) : null}

      {player ? (
        <View style={styles.player}>
          <View style={styles.playerHead}>
            <GameImage
              source={skillIcon(playerSkill, player.skillSlugs?.[0])}
              fallback={BRAND_MARK_SOURCE}
              size={28}
              label={skillName(playerSkill) ?? undefined}
            />
            <Txt variant="h3" tone="goldInk" numberOfLines={1} style={styles.playerName}>
              {player.name}
            </Txt>
            {playerPosition ? (
              <Txt variant="figureSm" tone="ash">
                {playerPosition}
              </Txt>
            ) : null}
          </View>
          <Txt variant="small" tone="ash">
            {t('match.result.playerJoined')}
          </Txt>
          <PlayerStyleBadge style={player.playStyle} />
          {player.duplicate ? (
            <Txt variant="small" tone="ash">
              {t('match.result.playerDuplicate', { name: player.name })}
            </Txt>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  extras: { gap: space.md },
  story: { gap: space.md, alignItems: 'flex-start' },
  // The story block hugs its button to the left; the transcript takes the full width.
  transcript: { alignSelf: 'stretch' },
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  itemName: { flexShrink: 1, textAlign: 'right' },
  player: {
    gap: space.sm,
    alignItems: 'flex-start',
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  playerHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, alignSelf: 'stretch' },
  playerName: { flexShrink: 1 },
});
