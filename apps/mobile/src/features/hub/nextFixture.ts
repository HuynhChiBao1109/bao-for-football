import type { StoryView, TourCountryView } from '@/types';

/** The match the hub offers first: the next story stage, else the next tour team. */
export type NextFixture =
  | {
      mode: 'story';
      context: string;
      title: string;
      opponent: string | null;
      strength: number | null;
      retry: boolean;
      action: string;
    }
  | {
      mode: 'tour';
      context: string;
      title: string;
      opponent: string | null;
      strength: number | null;
      retry: boolean;
      action: string;
    }
  | null;

export function nextStoryFixture(story: StoryView | undefined): NextFixture {
  if (!story) return null;
  const chapters = [...story.chapters].sort((a, b) => a.index - b.index);
  const chapter = chapters.find((item) => item.unlocked && !item.finished);
  if (!chapter) return null;
  const context = `Story, chương ${chapter.index}`;
  const stage = [...chapter.stages]
    .sort((a, b) => a.index - b.index)
    .find((item) => item.status === 'open' || item.status === 'retry');
  if (!stage) {
    return {
      mode: 'story',
      context,
      title: chapter.title,
      opponent: null,
      strength: null,
      retry: false,
      action: chapter.started ? 'Mở Story' : 'Bắt đầu chương',
    };
  }
  return {
    mode: 'story',
    context: `${context}, màn ${stage.index}`,
    title: stage.title,
    opponent: stage.opponent?.name ?? null,
    strength: stage.opponent?.strength ?? null,
    retry: stage.status === 'retry',
    action: stage.status === 'retry' ? 'Đá lại' : 'Vào trận',
  };
}

export function nextTourFixture(countries: TourCountryView[] | undefined): NextFixture {
  if (!countries?.length) return null;
  const country = [...countries].sort((a, b) => a.index - b.index).find((item) => item.unlocked && !item.finished);
  if (!country) return null;
  const team = [...country.teams]
    .sort((a, b) => a.index - b.index)
    .find((item) => item.status === 'open' || item.status === 'retry');
  if (!team) {
    return {
      mode: 'tour',
      context: 'Du đấu',
      title: country.name,
      opponent: null,
      strength: null,
      retry: false,
      action: country.started ? 'Mở Du đấu' : 'Bắt đầu du đấu',
    };
  }
  return {
    mode: 'tour',
    context: `Du đấu, ${country.name}`,
    title: team.name,
    opponent: null,
    strength: team.strength,
    retry: team.status === 'retry',
    action: team.status === 'retry' ? 'Đá lại' : 'Vào trận',
  };
}

export function storyProgressLabel(story: StoryView | undefined) {
  if (!story) return '';
  const chapters = [...story.chapters].sort((a, b) => a.index - b.index);
  const current = chapters.find((item) => item.unlocked && !item.finished) ?? chapters[chapters.length - 1];
  if (!current) return 'Chưa có chương nào';
  if (chapters.every((item) => item.finished)) return 'Đã qua hết các chương';
  const total = current.stages.length;
  return total > 0 ? `Chương ${current.index}, ${current.clearedCount}/${total} màn` : `Chương ${current.index}`;
}

export function tourProgressLabel(countries: TourCountryView[] | undefined) {
  if (!countries) return '';
  if (!countries.length) return 'Chưa có nước nào';
  const done = countries.filter((item) => item.finished).length;
  const current = [...countries].sort((a, b) => a.index - b.index).find((item) => item.unlocked && !item.finished);
  if (!current) return `Đã thắng ${done}/${countries.length} nước`;
  return current.started ? `${current.name}, ${current.clearedCount}/${current.teamCount} đội` : `${current.name}, chưa đá`;
}
