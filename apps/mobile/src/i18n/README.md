# i18n: Vietnamese and English

The app speaks two languages, `vi` and `en` (logic.md 29.2). Every text the player sees is read
from a dictionary in `locales/`, where each entry holds both languages side by side. The player
chooses the language in Settings; the choice is kept on the device under `b4f.settings.language`.
Until a choice is made the app follows the phone: a Vietnamese phone starts in Vietnamese, any
other phone in English.

Words to use are in [GLOSSARY.md](./GLOSSARY.md). Read it before translating anything.

## The API

Everything is imported from `@/i18n`.

| Name | Use |
| --- | --- |
| `useT()` | In a component: `const t = useT()`. The component renders again when the language changes |
| `t(key, params?)` | Outside components: helpers, hooks, API errors |
| `tryT(key, params?)` | A key built from server data: the text, or `undefined` when there is no such key |
| `lazyTexts(keys)`, `withTexts(base, keys)` | A catalogue exported as plain strings (see below) |
| `useLanguage()`, `getLanguage()` | The current language, `'vi'` or `'en'` |
| `setLanguage(language)` | Applies and saves at once |
| `subscribeLanguage(listener)` | Runs after each change, outside React |
| `LANGUAGES` | `[{ code, name }]`, each language under its own name |
| `formatNumber`, `formatMoney`, `formatDate`, `formatDateTime` | Numbers and dates in the current language |
| `TKey` | The type of every existing key |

```tsx
import { useT } from '@/i18n';

function Empty({ onReload }: { onReload: () => void }) {
  const t = useT();
  return <EmptyState title={t('squad.loadFailed')} actionLabel={t('common.reload')} onAction={onReload} />;
}
```

## Add a text

1. Open the dictionary of the folder you work in (table at the end). Do not add to another one.
2. Add one entry with both languages:

   ```ts
   export const squad = defineLocale({
     saveLineup: { vi: 'Lưu đội hình', en: 'Save lineup' },
   });
   ```

3. Use it: `t('squad.saveLineup')`. The key is the file name, a dot, then the name of the entry.

TypeScript refuses an entry without `vi` or without `en`, and refuses `t('squad.typo')`.

## Name a key

- Say what the text is for, not what it says: `saveLineup`, `errorNoGoalkeeper`, `emptyTitle`,
  `emptyHint`. A key survives a rewording of the text.
- camelCase. Start with the thing, end with the part: `lineupSaved`, `benchEmpty`, `stageRewardLabel`.
- A label only a screen reader says ends with `A11y`: `slotA11y`.
- Group a family with a dot: `'daily.title'`, `'daily.claim'`. A dotted key is quoted in the file.
- A catalogue keyed by a code keeps the code as written: `'mentality.park_the_bus'`,
  `'event.B9'`, `'status.cleared'`. Then `t(`tactics.mentality.${value}`)` type-checks when
  `value` has a union type, and `tryT` serves when it is a plain string from the server.
- Letters, digits, `_` and dots only.

## Parameters

A mark in braces is filled from the second argument, in both languages:

```ts
against: { vi: 'Gặp {team}, sức mạnh {strength}', en: 'Against {team}, strength {strength}' },

t('modes.against', { team: stage.opponent.name, strength: stage.opponent.strength })
```

- Write a whole sentence as one entry and pass the moving parts as parameters. Do not glue
  translated halves together: the word order differs between the two languages.
- Both languages must use the same marks; `check-i18n` fails otherwise.
- Numbers are inserted as they are. Format amounts first: `{ amount: formatMoney(reward) }`.
- Called without a second argument, `t` returns the text as written, marks included. The story
  and tutorial tokens `{hlv}` and `{doi_nha}` pass through this way and are filled by their own code.
- In development, a mark that got no value is reported once in the console.

## Plurals

Vietnamese has no plural form; English does. Where the English noun changes, give English two
forms and pass `count`:

```ts
cardsOwned: { vi: 'Có {count} thẻ', en: { one: '{count} card', other: '{count} cards' } },

t('market.cardsOwned', { count: item.owned })   // "1 card", "3 cards", "Có 3 thẻ"
```

`count === 1` takes `one`, every other number takes `other`. Either language may use the two
forms; use them only where the text really changes.

## Convert a screen

Before:

```tsx
const TABS = [
  { value: 'lineup', label: 'Đội hình' },
  { value: 'tactics', label: 'Chiến thuật' },
];

export function SquadScreen() {
  const count = starters.length;
  return (
    <Screen header={<ScreenHeader title="Đội hình" />}>
      <Segmented options={TABS} value={tab} onChange={setTab} />
      <Txt>Đang có {count}/11 cầu thủ đá chính. Xếp đủ 11 để lưu.</Txt>
      <Button label={saving ? 'Đang lưu…' : 'Lưu đội hình'} onPress={save} />
    </Screen>
  );
}
```

After:

```tsx
import { useT } from '@/i18n';

export function SquadScreen() {
  const t = useT();
  const count = starters.length;
  const tabs = useMemo(
    () => [
      { value: 'lineup' as const, label: t('squad.tabLineup') },
      { value: 'tactics' as const, label: t('squad.tabTactics') },
    ],
    [t],
  );
  return (
    <Screen header={<ScreenHeader title={t('squad.title')} />}>
      <Segmented options={tabs} value={tab} onChange={setTab} />
      <Txt>{t('squad.startersCount', { count })}</Txt>
      <Button label={saving ? t('squad.savingLineup') : t('squad.saveLineup')} onPress={save} />
    </Screen>
  );
}
```

```ts
// locales/squad.ts
tabLineup: { vi: 'Đội hình', en: 'Lineup' },
tabTactics: { vi: 'Chiến thuật', en: 'Tactics' },
title: { vi: 'Đội hình', en: 'Lineup' },
startersCount: {
  vi: 'Đang có {count}/11 cầu thủ đá chính. Xếp đủ 11 để lưu.',
  en: '{count}/11 starters. Pick all 11 to save.',
},
savingLineup: { vi: 'Đang lưu đội hình…', en: 'Saving lineup…' },
saveLineup: { vi: 'Lưu đội hình', en: 'Save lineup' },
```

Steps for a file:

1. `node scripts/check-i18n.js --list src/features/squad` lists every string still to move, with
   its line. Add `--plain` to see text without Vietnamese letters ("HLV", "Story") too.
2. Move each string to the dictionary. Keep the Vietnamese exactly as it was; write the English
   with the glossary.
3. In components call `useT()`; in plain functions import `t`.
4. Run `npx tsc --noEmit`, `npx expo lint` and `node scripts/check-i18n.js <folder>` until the
   folder counts zero.

## Four traps

**A text read while a module loads is frozen.** A top-level `const LABELS = { open: t('…') }` keeps
the language of the moment the app started. Read the text when it is shown: build the list inside
the component (`useMemo(..., [t])`), keep keys in the constant and call `t` at render, or use the
lazy helpers below.

**A catalogue that other files read as strings.** When an exported record or list is used outside
your folder, keep its shape so nobody else has to change:

```ts
// before
export const STATUS_LABEL: Record<StageStatus, string> = {
  locked: 'Chưa mở',
  open: 'Đang mở',
  retry: 'Cần đá lại',
  cleared: 'Đã qua',
};
export const MENTALITY_OPTIONS = [{ value: 'balanced', label: 'Trung bình' }];

// after: same types, the text is read from the dictionary on each access
export const STATUS_LABEL: Readonly<Record<StageStatus, string>> = lazyTexts({
  locked: 'modes.status.locked',
  open: 'modes.status.open',
  retry: 'modes.status.retry',
  cleared: 'modes.status.cleared',
});
export const MENTALITY_OPTIONS = [withTexts({ value: 'balanced' as const }, { label: 'tactics.mentality.balanced' })];
```

Copying such an object (`{ ...option }`, `Object.values` kept in a constant) copies the text of
that moment; copy inside a render or pass the object itself.

**A memoised value or component.** `useMemo`, `useCallback` and `React.memo` hide a change of
language. List `t` (from `useT`) in the dependencies; a memoised component that shows text calls
`useT()` itself.

**Text kept in state.** `setError(t('…'))` stores the sentence, not the key: it stays in the old
language after a switch. For a short-lived notice that is fine; on a screen where the language
can change (sign-in, Settings) clear it, or keep the key in state and call `t` at render.

## What is not translated

Proper nouns stay as they are in both languages: names of players, clubs, characters, countries
and cities, the product name, position codes (the attacking midfielder is CAM), skill names and
the English names of styles. They come from the server or from data files and are passed as
parameters: `t('hub.coachLine', { name: team.managerName })`. Never put a name inside a dictionary
text, and never run a name through `t`.

The names of the two languages are not in a dictionary either: `LANGUAGES` shows each one in its
own language.

## Texts from the server

Every request carries `Accept-Language: vi|en` (`lib/apiClient.ts`) and the socket handshake
carries `auth.language` (`hooks/useSocketSession.tsx`). When the language changes, every query is
invalidated (`lib/queryClient.ts`) and the socket reconnects, so texts written by the server come
back in the new language. Show a server text as it arrives; do not translate it again in the app.

## Numbers and dates

`formatMoney(361000000)` gives `361.000.000` in Vietnamese and `361,000,000` in English;
`formatNumber(1.5)` gives `1,5` and `1.5`; `formatDate` and `formatDateTime` give `12/01/2027` and
`12 Jan 2027`. They take the current language by themselves. Do not call `toLocaleString`.

## Checks

```bash
npx tsc --noEmit                              # keys and both languages
node scripts/check-i18n.js                    # dictionaries, then the inventory of hard-coded strings
node scripts/check-i18n.js --strict           # fails while any hard-coded Vietnamese string remains
node scripts/check-i18n.js --list src/match   # every remaining string of a folder, with its line
```

`npm run check-i18n` runs the second line. The dictionary part fails when an entry lacks a
language, a text is empty, an English text is a copy of a Vietnamese one, the marks differ, or a
file in `locales/` is not registered in `locales/index.ts`.

## Dictionary files

A file serves the folders next to it and nothing else. When two people convert the app at the same
time, each edits only the dictionaries of their own folders. Any screen may read `common.*`; only
the owner of `common.ts` adds to it.

| File | Namespace | Serves |
| --- | --- | --- |
| `common.ts` | `common` | `src/ui`, `src/app` (shell, dock, gate, admin), `src/components/BootScreen.tsx`, `src/lib/apiClient.ts` |
| `settings.ts` | `settings` | `src/features/settings` |
| `auth.ts` | `auth` | `src/features/auth` |
| `hub.ts` | `hub` | `src/features/hub` |
| `onboarding.ts` | `onboarding` | `src/features/onboarding`, `src/onboarding`, `src/lib/teamName.ts` |
| `tutorial.ts` | `tutorial` | `src/tutorial` |
| `players.ts` | `players` | `src/features/players`, `src/components/PlayerStyleBadge.tsx`, `src/components/ShirtNumber.tsx` |
| `stats.ts` | `stats` | `src/lib/constants.ts`, `src/lib/playerProgress.ts`, `src/lib/playerFoot.ts`, `src/features/players/playerDisplay.ts` |
| `training.ts` | `training` | `src/components/TrainingCards.tsx` |
| `squad.ts` | `squad` | `src/features/squad`, `src/components/LineupPitch.tsx` |
| `tactics.ts` | `tactics` | `src/lib/tactics.ts`, `src/components/TacticsControls.tsx` |
| `styles.ts` | `styles` | `src/lib/playerStyle.ts` |
| `instructions.ts` | `instructions` | `src/lib/playerInstructions.ts`, `src/components/instructions`, `src/features/squad` (the row of the slot sheet, `MarkingPairs.tsx`), `src/match/MatchInstructions.tsx` |
| `inventory.ts` | `inventory` | `src/features/inventory` |
| `market.ts` | `market` | `src/features/market`, `src/enums/player.ts` |
| `modes.ts` | `modes` | `src/features/modes`, `src/hooks/useGameModes.ts`, `src/components/StoryDialogue.tsx`, `src/lib/story.ts` |
| `match.ts` | `match` | `src/match` |
| `coach.ts` | `coach` | `src/lib/coachReport.ts`, `src/hooks/useMatchCoach.ts`, `src/match/MatchCoach.tsx` |
| `substitutions.ts` | `substitutions` | `src/lib/substitutions.ts`, `src/match/MatchSubstitutions.tsx`, `src/match/SubstitutionLayer.tsx`, the substitution list of `src/match/MatchResult.tsx` |
| `leaderboard.ts` | `leaderboard` | `src/features/leaderboard` |
| `league.ts` | `league` | `src/features/modes/LeagueScreen.tsx`, `src/features/modes/league`, `src/match/LeagueResult.tsx`; the hub and pre-match read `league.title` and `league.division.*` |
| `kit.ts` | `kit` | `src/features/club`, `src/lib/kit.ts`, `src/components/KitShirt.tsx` |

A new feature gets a new file: create `locales/<name>.ts` with `defineLocale({ … })`, import it in
`locales/index.ts` and add it to `dictionaries`. Dictionary files import only `../define`, so the
check script can load them without React Native.

## Files of this folder

| File | What |
| --- | --- |
| `index.ts` | The public API |
| `define.ts` | The languages and the shape of an entry |
| `language.ts` | The current language: saved choice, store, `useLanguage` |
| `deviceLanguage.ts` | The language of the phone, for the first launch |
| `translate.ts` | `t`, `useT`, `tryT`, the lazy helpers |
| `format.ts` | Numbers and dates |
| `locales/` | The dictionaries |
| `serverRefusals.ts` | Not a dictionary: the server's own words for a refused substitution, by which an HTTP refusal is recognised (`src/lib/substitutions.ts` then shows `substitutions.refusal.<code>`) |
| `GLOSSARY.md` | The words to use |
