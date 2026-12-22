This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

# REDLOCK mobile: how this app is built

The mobile app is a second client of the same game server as `apps/web`. The web app is the
source of truth for features, API calls and game rules; the look is the mobile app's own.

## Code layout

- `src/app/` routes only (expo-router). Keep route files thin: they render a screen from `src/features/`.
- `src/features/<area>/` screens and their private parts.
- `src/components/` parts shared by more than one feature.
- `src/match/` the live pitch, scoreboard and match overlays.
- `src/ui/` the UI kit. Import from `@/ui`. `src/theme/` the tokens. Import from `@/theme`.
- `src/hooks/`, `src/lib/`, `src/types/`, `src/enums/`, `src/onboarding/*.ts`, `src/tutorial/tutorial*.ts`
  are copies of the web files (same names, same exports). Do not reformat them and do not change
  their behaviour; when web changes, copy again. The mobile-specific ones are `lib/apiClient.ts`,
  `lib/config.ts`, `lib/storage.ts`, `lib/referenceImage.ts`, `lib/socketWire.ts`,
  `hooks/useAuth.tsx`, `hooks/useSocketSession.tsx`, `hooks/useTeam.ts`.
- Images from `apps/web/public` are bundled by `npm run sync-assets` into `assets/game` and
  `src/lib/assetRegistry.ts`. Show them with `<GameImage>` and the resolvers in `lib/referenceImage.ts`
  (`resolveClubImage`, `resolveCountryImage`, `resolveAnyImage`, `resolvePlayerImage`, `crestSource`,
  `skillIconSource`). Never build an image URL by hand.

## Routes

| Path | What |
| --- | --- |
| `/login`, `/team-setup`, `/admin` | outside the game |
| `/home`, `/squad`, `/players`, `/market` | the four dock tabs (`market?tab=gacha` or `shop`) |
| `/story`, `/tour`, `/pvp` | game modes, pushed over the tabs |
| `/pre-match?campaignMatchId=` | review the saved lineup, then start the match |
| `/match/[id]` | the live match |
| `/player/[id]` | one player card (`id` = `userPlayerId`) |

Leaving a match: `router.dismissTo('/story')`, `router.dismissTo('/tour')` or `router.dismissTo('/home')`.
Starting one from pre-match: `router.replace('/match/<id>')`.

## Design: the red card

Red and black, and red is a surface, not an outline. Emphasis is one solid red plane with black
type on it, cut at the 9 degree lean of the club mark (`<Slab>`, `<Button>`). Everything else is
black, flat and quiet. One red plane per screen is the target; two is the limit.

- Colours only from `color` in `@/theme`: black, coal, slate, line, red, redDown, redDeep, redInk,
  chalk, ash, smoke, gold, ok, grass, grassDark. Gold is for money, rewards and rarity only.
  Green is for the pitch only. Small red text on black uses `redInk`.
- Type only through `<Txt variant>`: `hero`, `h1`, `h2`, `h3` (Barlow Condensed italic, for names,
  scores and titles), `figure`, `figureSm` (upright condensed numbers), `title`, `body`,
  `bodyStrong`, `small`, `smallStrong`, `micro` (Be Vietnam Pro).
- Sentence case everywhere. No all-caps labels, no small label above a heading, no middle dots
  between facts, no arrows on buttons, no emoji, no gradients, no drop shadows, no glass.
- Left aligned. Lists are rows divided by a hairline (`color.line`), not a grid of rounded cards.
  Corner radius is `radius.sm` or `radius.md`; nothing is a pill.
- Home side is red with black figures, away side is chalk with black figures.
- Motion: one moment per screen at most, and only where it means something (a goal, a gacha
  reveal, a sheet opening). Use React Native `Animated` (not reanimated), `useNativeDriver` off on
  web. Haptics through `hapticTap`, `hapticImpact`, `hapticSuccess`, `hapticWarning`.
- Sheets and dialogs: `<Sheet>` and `<Confirm>` from `@/ui`. Never the native `Modal` (it would
  cover the guided tour). Content inside a sheet has no navigation context: `useRouter()` works,
  `useLocalSearchParams()` and `useIsFocused()` do not.
- Every screen starts with `<Screen>`; tab screens pass `dock`; pushed screens use
  `<ScreenHeader title>`.
- Copy is Vietnamese, plain and active. A button says what it does and the result uses the same
  word. Errors say what went wrong and what to do. The attacking midfielder is written CAM (a
  stored `AM` is shown as CAM).
- Touch targets are at least 44 points. Give every pressable an `accessibilityLabel` when its
  meaning is not its text.

## Guided tour targets

The tour (`src/tutorial/`) finds things by name. Wrap an element in `<Tut id="name">` to make it
highlightable, and call `useTutMark('name')` to state a fact while a component is on screen. The
names are the `data-tutorial` values of the web app; keep them.
