/**
 * Texts of Story, Tour and PvP: `src/features/modes`, `src/hooks/useGameModes.ts`,
 * `src/components/StoryDialogue.tsx` and `src/lib/story.ts`. Keys are `modes.<key>`.
 *
 * Chapter and stage titles, dialogue, objectives, names of opponents, countries
 * and cities come from the server and are shown as they arrive: none of them is here.
 */
import { defineLocale } from '../define';

export const modes = defineLocale({
  // The state of a stage or a tour team (hooks/useGameModes.ts STATUS_LABEL).
  'status.locked': { vi: 'Chưa mở', en: 'Locked' },
  'status.open': { vi: 'Đang mở', en: 'Open' },
  'status.retry': { vi: 'Cần đá lại', en: 'Replay needed' },
  'status.cleared': { vi: 'Đã qua', en: 'Cleared' },

  // Training cards paid as a reward, by item code (TRAINING_CARD_NAMES).
  'card.training_card_s': { vi: 'Thẻ huấn luyện Đồng', en: 'Bronze training card' },
  'card.training_card_m': { vi: 'Thẻ huấn luyện Bạc', en: 'Silver training card' },
  'card.training_card_l': { vi: 'Thẻ huấn luyện Vàng', en: 'Gold training card' },

  // The match result panel of a tour match (getStageModeCopy).
  'result.tour.eyebrow': { vi: 'Kết quả Du đấu', en: 'Tour result' },
  'result.tour.continueLabel': { vi: 'Tiếp tục du đấu', en: 'Continue Tour' },
  'result.tour.backLabel': { vi: 'Về Du đấu', en: 'Back to Tour' },
  'result.tour.completed': {
    vi: 'Đã thắng đội cuối. Bạn đã hoàn thành chuyến du đấu ở nước này.',
    en: 'You beat the last team. You have finished the tour of this country.',
  },
  'result.tour.next': { vi: 'Đã thắng. Đội kế tiếp đã được mở khoá.', en: 'You won. The next team is unlocked.' },
  'result.tour.notCleared': {
    vi: 'Bạn cần thắng để gặp đội kế tiếp. Điều chỉnh đội hình rồi đá lại.',
    en: 'You need a win to face the next team. Adjust your lineup and replay.',
  },
  'result.tour.wonTitle': { vi: 'Chiến thắng', en: 'Win' },
  'result.tour.lostTitle': { vi: 'Chưa thắng', en: 'No win yet' },

  // The match result panel of a story stage (getStageModeCopy).
  'result.story.eyebrow': { vi: 'Kết quả Story', en: 'Story result' },
  'result.story.continueLabel': { vi: 'Tiếp tục Story', en: 'Continue Story' },
  'result.story.backLabel': { vi: 'Về Story', en: 'Back to Story' },
  'result.story.completed': {
    vi: 'Đạt mục tiêu. Bạn đã hoàn thành chương này.',
    en: 'Objective met. You have finished this chapter.',
  },
  'result.story.next': {
    vi: 'Đạt mục tiêu. Màn kế tiếp đã được mở khoá.',
    en: 'Objective met. The next stage is unlocked.',
  },
  'result.story.notCleared': {
    vi: 'Chưa đạt mục tiêu của màn. Điều chỉnh đội hình rồi đá lại.',
    en: 'The objective of the stage was not met. Adjust your lineup and replay.',
  },
  'result.story.wonTitle': { vi: 'Đạt mục tiêu', en: 'Objective met' },
  'result.story.lostTitle': { vi: 'Chưa đạt mục tiêu', en: 'Objective not met' },

  // Shared by the Story and Tour screens: both are a run of fixtures.
  startMatch: { vi: 'Bắt đầu trận', en: 'Start match' },
  replay: { vi: 'Đá lại', en: 'Replay' },
  against: { vi: 'Gặp {team}', en: 'Against {team}' },
  againstWithStrength: { vi: 'Gặp {team}, sức mạnh {strength}', en: 'Against {team}, strength {strength}' },
  strength: { vi: 'Sức mạnh {strength}', en: 'Strength {strength}' },
  retryNeeded: { vi: 'Cần đá lại.', en: 'Replay needed.' },
  retryWithScore: { vi: 'Cần đá lại. Trận gần nhất {score}.', en: 'Replay needed. Last match {score}.' },
  summaryRewardsClaimed: { vi: 'Thưởng đã nhận', en: 'Rewards claimed' },
  openStory: { vi: 'Mở Story', en: 'Open Story' },
  openTour: { vi: 'Mở Du đấu', en: 'Open Tour' },

  // Story: the screen. Its title, "Story", is the same word in both languages.
  storyLoading: { vi: 'Đang tải Story…', en: 'Loading Story…' },
  storyLoadFailed: { vi: 'Chưa tải được Story', en: 'Could not load Story' },
  storyEmptyTitle: { vi: 'Chưa có chương nào', en: 'No chapters yet' },
  storyEmptyHint: {
    vi: 'Viết chương đầu tiên vào story.md để bắt đầu. Trong lúc chờ, bạn có thể đá Du đấu.',
    en: 'Write the first chapter in story.md to begin. Meanwhile, you can play the Tour.',
  },
  /** After a failed refresh: what went wrong, then the server's own message. */
  storyRefreshFailed: { vi: 'Chưa cập nhật được Story. {message}', en: 'Could not update Story. {message}' },
  storyStartFailed: {
    vi: 'Chưa tạo được trận cho màn này. Quay lại sảnh, mở lại Story rồi thử lại.',
    en: 'Could not create the match for this stage. Go back to Home, open Story again, then try again.',
  },
  storyRule: {
    vi: 'Đạt mục tiêu của màn để mở màn kế tiếp. Chưa đạt thì đá lại.',
    en: 'Meet the objectives of a stage to unlock the next one. If you do not, replay it.',
  },
  summaryChaptersDone: { vi: 'Chương đã xong', en: 'Chapters finished' },
  summaryStagesCleared: { vi: 'Màn đã qua', en: 'Stages cleared' },

  // Story: chapters.
  chapterFinished: { vi: 'Đã xong', en: 'Finished' },
  chapterLocked: { vi: 'Chưa mở', en: 'Locked' },
  chapterProgress: { vi: '{cleared}/{total} màn', en: '{cleared}/{total} stages' },
  chapterTabA11y: { vi: 'Chương {number}: {title}. {state}', en: 'Chapter {number}: {title}. {state}' },
  chapterLockedNotice: {
    vi: 'Hoàn thành chương trước để mở chương này.',
    en: 'Finish the previous chapter to unlock this one.',
  },
  chapterDoneNextOpen: {
    vi: 'Chương này đã xong. Chương {number} đã mở.',
    en: 'This chapter is finished. Chapter {number} is open.',
  },
  goToChapter: { vi: 'Sang chương {number}', en: 'Go to chapter {number}' },

  // Story: the stages of a chapter (StageRun).
  stageViewDetails: { vi: 'Xem chi tiết màn', en: 'View stage details' },
  objectives: { vi: 'Mục tiêu (đạt tất cả)', en: 'Objectives (meet all)' },
  firstClearReward: { vi: 'Thưởng lần đầu', en: 'First-clear reward' },
  /** Under the first-clear reward: what comes with the money. `card` is a training card. */
  stageGiftCard: { vi: 'Kèm {card}', en: 'Plus a {card}' },
  stageGiftPlayer: { vi: 'Kèm cầu thủ đặc biệt {player}', en: 'Plus special player {player}' },
  stageGiftCardAndPlayer: {
    vi: 'Kèm {card} và cầu thủ đặc biệt {player}',
    en: 'Plus a {card} and special player {player}',
  },
  stageRewardPlayer: { vi: 'Thưởng cầu thủ {player}', en: 'Player reward: {player}' },
  stageRowA11y: {
    vi: 'Màn {number}: {title}. {status}. Mở chi tiết màn.',
    en: 'Stage {number}: {title}. {status}. Opens the stage details.',
  },
  stageRowScoreA11y: {
    vi: 'Màn {number}: {title}. {status}, trận gần nhất {score}. Mở chi tiết màn.',
    en: 'Stage {number}: {title}. {status}, last match {score}. Opens the stage details.',
  },

  // Story: everything about one stage (StageSheet).
  'stageHint.locked': { vi: 'Màn {number}, chưa mở', en: 'Stage {number}, locked' },
  'stageHint.open': { vi: 'Màn {number}, đang mở', en: 'Stage {number}, open' },
  'stageHint.retry': { vi: 'Màn {number}, cần đá lại', en: 'Stage {number}, replay needed' },
  'stageHint.cleared': { vi: 'Màn {number}, đã qua', en: 'Stage {number}, cleared' },
  replayNoReward: { vi: 'Đá lại không nhận thưởng lần nữa.', en: 'A replay does not pay the reward again.' },
  opponent: { vi: 'Đối thủ', en: 'Opponent' },
  starPlayers: {
    vi: 'Ngôi sao: {names}',
    en: { one: 'Star player: {names}', other: 'Star players: {names}' },
  },
  lastMatch: { vi: 'Trận gần nhất', en: 'Last match' },
  rewardPlayerTitle: { vi: 'Phần thưởng: cầu thủ đặc biệt', en: 'Reward: special player' },
  specialPlayer: { vi: 'Cầu thủ đặc biệt', en: 'Special player' },
  rewardPlayerMissing: {
    vi: 'Chưa có cầu thủ này trong dữ liệu game.',
    en: 'This player is not in the game data yet.',
  },
  rewardPlayerJoined: { vi: 'Đã gia nhập đội.', en: 'Has joined your team.' },
  rewardPlayerJoinsOnClear: {
    vi: 'Gia nhập đội khi đạt mục tiêu lần đầu.',
    en: 'Joins your team the first time you meet the objectives.',
  },
  opponentStarsTitle: { vi: 'Ngôi sao của đối thủ', en: "The opponent's star players" },
  afterMatchMet: { vi: 'Sau trận: đạt mục tiêu', en: 'After the match: objective met' },
  afterMatchNotMet: { vi: 'Sau trận: chưa đạt', en: 'After the match: not met' },
  intro: { vi: 'Mở đầu', en: 'Intro' },
  introWithLines: {
    vi: 'Mở đầu, {count} đoạn hội thoại',
    en: { one: 'Intro, {count} line of dialogue', other: 'Intro, {count} lines of dialogue' },
  },
  viewIntro: { vi: 'Xem mở đầu', en: 'View intro' },

  // Story: notes for the writers of story.md (AuthorNotes). Players rarely see them.
  authorSample: {
    vi: 'story.md chưa có chương nào, nên đang hiện chương mẫu trong story.sample.md. Viết chương vào story.md theo hướng dẫn ở đầu file mẫu.',
    en: 'story.md has no chapters yet, so the sample chapters of story.sample.md are showing. Write chapters in story.md, following the guide at the top of the sample file.',
  },
  authorIssues: {
    vi: 'story.md có {errors} lỗi, {warnings} cảnh báo. Màn bị lỗi được bỏ qua; màn chỉ có cảnh báo vẫn chơi được.',
    en: 'story.md has problems (errors: {errors}, warnings: {warnings}). A stage with an error is skipped; a stage with only warnings can still be played.',
  },
  authorViewIssues: { vi: 'Xem từng dòng lỗi', en: 'View each line with a problem' },
  authorSheetTitle: { vi: 'Lỗi trong story.md', en: 'Errors in story.md' },
  authorSheetHint: {
    vi: '{errors} lỗi, {warnings} cảnh báo. Sửa trong story.md rồi mở lại Story.',
    en: 'Errors: {errors}, warnings: {warnings}. Fix them in story.md, then open Story again.',
  },
  authorIssueError: { vi: 'Lỗi, dòng {line}', en: 'Error, line {line}' },
  authorIssueWarning: { vi: 'Cảnh báo, dòng {line}', en: 'Warning, line {line}' },

  // The dialogue layer (components/StoryDialogue.tsx). Continue, Skip and Close are `common.*`.
  dialogueStartMatch: { vi: 'Vào trận', en: 'Start match' },
  dialogueSceneA11y: { vi: 'Cảnh: {text}', en: 'Scene: {text}' },
  dialogueShowAllA11y: { vi: 'Hiện hết đoạn này', en: 'Show the whole line' },
  dialogueProgressA11y: { vi: 'Đoạn {index} trên {total}', en: 'Line {index} of {total}' },
  dialogueSkipA11y: { vi: 'Bỏ qua câu chuyện', en: 'Skip the story' },
  dialogueCloseA11y: { vi: 'Đóng câu chuyện', en: 'Close the story' },

  /**
   * logic.md 1.9 OB7: what the coach is called when the account has no name at all
   * (no coach name on the team and no account name). Read only by `resolveManagerName`
   * in lib/story.ts; never a person's name.
   */
  coachNameFallback: { vi: 'HLV', en: 'Coach' },

  // Tour: the screen.
  tourTitle: { vi: 'Du đấu', en: 'Tour' },
  tourHint: {
    vi: 'Đá giao hữu qua từng nước. Thắng hết một nước để nhận thưởng và mở nước kế tiếp.',
    en: 'Play friendlies country by country. Beat every team of a country to earn its reward and unlock the next one.',
  },
  tourLoading: { vi: 'Đang tải chuyến du đấu…', en: 'Loading the Tour…' },
  tourLoadFailed: { vi: 'Chưa tải được chuyến du đấu', en: 'Could not load the Tour' },
  tourEmptyTitle: { vi: 'Chưa có quốc gia nào trong chuyến du đấu', en: 'No countries in the Tour yet' },
  tourEmptyHint: {
    vi: 'Dữ liệu du đấu chưa sẵn sàng. Tải lại, hoặc đá Story trong lúc chờ.',
    en: 'The Tour data is not ready. Reload, or play Story in the meantime.',
  },
  /** After a failed refresh: what went wrong, then the server's own message. */
  tourRefreshFailed: {
    vi: 'Chưa cập nhật được chuyến du đấu. {message}',
    en: 'Could not update the Tour. {message}',
  },
  tourCountryMissing: {
    vi: 'Chưa có quốc gia "{name}" trong dữ liệu. Hãy báo quản trị viên.',
    en: 'The country "{name}" is not in the game data yet. Tell an administrator.',
  },
  tourStartFailed: {
    vi: 'Chưa tạo được trận với đội này. Quay lại sảnh, mở lại Du đấu rồi thử lại.',
    en: 'Could not create the match against this team. Go back to Home, open the Tour again, then try again.',
  },
  summaryCountriesDone: { vi: 'Quốc gia đã xong', en: 'Countries finished' },
  summaryTeamsBeaten: { vi: 'Đội đã thắng', en: 'Teams beaten' },

  // Tour: one country, a leg of the trip (CountrySection).
  legFinished: { vi: 'Chặng {number}, đã xong', en: 'Leg {number}, finished' },
  legLocked: { vi: 'Chặng {number}, chưa mở', en: 'Leg {number}, locked' },
  legProgress: { vi: 'Chặng {number}, {cleared}/{total} đội', en: 'Leg {number}, {cleared}/{total} teams' },
  /** `leg` is one of the three lines above. */
  countryA11y: {
    vi: '{name}. {leg}. Thưởng xong nước {bonus}.',
    en: '{name}. {leg}. Reward for finishing the country {bonus}.',
  },
  /** Small captions under the reward figure of a country. */
  countryBonusCaption: { vi: 'xong nước', en: 'country reward' },
  countryBonusClaimedCaption: { vi: 'đã nhận', en: 'claimed' },
  countryLockedBy: {
    vi: 'Thắng hết các đội của {country} để mở.',
    en: 'Beat every team of {country} to unlock.',
  },
  countryLockedByPrevious: {
    vi: 'Thắng hết các đội của quốc gia trước để mở.',
    en: 'Beat every team of the previous country to unlock.',
  },
  countryRule: {
    vi: '{count} đội, đá lần lượt. Thắng để mở đội kế tiếp, hoà hoặc thua thì đá lại.',
    en: {
      one: '{count} team, played in order. Win to unlock the next team; after a draw or a defeat, replay.',
      other: '{count} teams, played in order. Win to unlock the next team; after a draw or a defeat, replay.',
    },
  },
  /** `bonus` is drawn in its own style (parts.tsx `aroundSlot`); `card` is a training card. */
  countryBonus: { vi: 'Thưởng xong nước: {bonus}', en: 'Reward for finishing the country: {bonus}' },
  countryBonusWithCard: {
    vi: 'Thưởng xong nước: {bonus} và {card}',
    en: 'Reward for finishing the country: {bonus} and a {card}',
  },
  countryBonusClaimed: {
    vi: 'Đã nhận thưởng xong nước: {bonus}',
    en: 'Claimed for finishing the country: {bonus}',
  },
  countryBonusClaimedWithCard: {
    vi: 'Đã nhận thưởng xong nước: {bonus} và {card}',
    en: 'Claimed for finishing the country: {bonus} and a {card}',
  },

  // Tour: the teams of a country.
  bossTeam: { vi: 'Đội trùm', en: 'Boss team' },
  /** `boss` is `bossTeam`, drawn in its own style in the list. */
  bossStrength: { vi: '{boss}, sức mạnh {strength}', en: '{boss}, strength {strength}' },
  winReward: { vi: 'Thưởng khi thắng', en: 'Reward for a win' },
  teamBeaten: { vi: 'Đã thắng', en: 'Won' },
  teamBeatenScore: { vi: 'Đã thắng {score}', en: 'Won {score}' },
  /** `strength` is `strength` or `bossStrength`; `status` is `teamBeaten` or a `status.*`. */
  teamRowA11y: {
    vi: 'Đội {number}: {name}. {strength}, thưởng {reward}. {status}.',
    en: 'Team {number}: {name}. {strength}, reward {reward}. {status}.',
  },
  teamRowScoreA11y: {
    vi: 'Đội {number}: {name}. {strength}, thưởng {reward}. {status}, trận gần nhất {score}.',
    en: 'Team {number}: {name}. {strength}, reward {reward}. {status}, last match {score}.',
  },

  // PvP is not built yet. Its title, "PvP", is the same word in both languages.
  pvpTitle: { vi: 'Đang cập nhật', en: 'In development' },
  pvpBody: {
    vi: 'PvP là nơi bạn đấu với huấn luyện viên khác. Tính năng này đang được hoàn thiện và chưa chơi được. Trong lúc chờ, hãy đá Story hoặc Du đấu.',
    en: 'PvP is where you play against other coaches. It is still being built and cannot be played yet. Meanwhile, play Story or the Tour.',
  },
});
