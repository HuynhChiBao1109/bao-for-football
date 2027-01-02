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

# B4F mobile: how this app is built

The mobile app is the client of the game server in `apps/server`. It started as a second client
next to a web app that is no longer in this repository; the types, hooks and API calls come from it.

## Code layout

- `src/app/` routes only (expo-router). Keep route files thin: they render a screen from `src/features/`.
- `src/features/<area>/` screens and their private parts.
- `src/components/` parts shared by more than one feature.
- `src/match/` the live pitch, scoreboard and match overlays.
- `src/ui/` the UI kit. Import from `@/ui`. `src/theme/` the tokens. Import from `@/theme`.
- `src/hooks/`, `src/lib/`, `src/types/`, `src/enums/`, `src/onboarding/*.ts`, `src/tutorial/tutorial*.ts`
  came from the web app (same names, same exports) and mirror the server contract. Do not reformat
  them. The ones written for mobile are `lib/apiClient.ts`,
  `lib/config.ts`, `lib/storage.ts`, `lib/referenceImage.ts`, `lib/socketWire.ts`,
  `hooks/useAuth.tsx`, `hooks/useSocketSession.tsx`, `hooks/useTeam.ts`.
- Game images live in `assets/game`; `npm run sync-assets` writes their require() table,
  `src/lib/assetRegistry.ts`. Show them with `<GameImage>` and the resolvers in `lib/referenceImage.ts`
  (`resolveClubImage`, `resolveCountryImage`, `resolveAnyImage`, `resolvePlayerImage`, `crestSource`,
  `skillIconSource`). Never build an image URL by hand.

## Routes

| Path | What |
| --- | --- |
| `/login`, `/team-setup`, `/admin` | outside the game |
| `/home`, `/squad`, `/players`, `/market` | the four dock tabs (`market?tab=gacha` or `shop`) |
| `/story`, `/tour`, `/pvp` | game modes, pushed over the tabs |
| `/league` | the football league (logic.md 1.11): the next match, the table, the fixtures, the best players; opened from the hub |
| `/kit` | the club's home and away shirts (logic.md 6.6), opened from the hub |
| `/leaderboard` | the ten clubs with the best starting XI (logic.md 1.10), opened from the hub |
| `/settings` | settings, built from a list of items (logic.md 29.3): language, match sound, app version; opened from the hub |
| `/pre-match?campaignMatchId=` or `?leagueFixtureId=` | review the saved lineup, then start the match |
| `/match/[id]` | the live match |
| `/player/[id]` | one player card (`id` = `userPlayerId`) |

Leaving a match: `router.dismissTo('/story')`, `router.dismissTo('/tour')`, `router.dismissTo('/league')` or
`router.dismissTo('/home')`. A league match left before its end also goes to `/league`, where it is resumed.
Starting one from pre-match: `router.replace('/match/<id>')`.

## Design: the anime night match

An anime football RPG: electric blue, neon cyan, gold for what is rare. The hub is a poster in
daylight (stadium, stars, tilted mode cards); every other screen is the night match: a cobalt
ground, quiet rows and one blue plane. The whole system, screen by screen, is in
[ui.md](../../ui.md) at the root of the repo. Update it when you change the look.

- Colours only from `color`, `cardTint` and `glow` in `@/theme`. Pick by what the thing is, not by how it looks:

  | Token | Use it for |
  | --- | --- |
  | `paper` | the page |
  | `mist`, `fog` | a surface one step up (sheets, panels); a raised one (inputs, chips, pressed rows, quiet buttons) |
  | `line` | hairlines and empty tracks |
  | `blue`, `blueDown` | a filled plane and its pressed state. Figures on it are `white` or `ink`, never `ash` or `smoke` |
  | `blueWash` | a dim blue plane behind content that belongs to a blue thing |
  | `cyan`, `cyanDown` | neon: lit edges, markers, meters, skill effects; the same switched low. Figures on it are `deep` |
  | `cyanInk` | neon as small text or an icon |
  | `ink`, `ash`, `smoke` | primary, secondary, tertiary and disabled text |
  | `deep`, `deepDown` | the darkest plane (reveal stage, wells behind artwork, the away side) and its pressed state; figures on cyan, gold and white |
  | `white`, `frost` | primary and secondary figures on a deep plane, on the pitch or over artwork |
  | `gold`, `goldInk` | money, rewards and rarity only: `gold` as a filled shape (deep figures on it), `goldInk` as text or an icon |
  | `ok`, `danger` | gains and success; errors and losses, as text or a line |
  | `red`, `alert` | the referee's red card; the mark on a button where something is waiting |
  | `grass`, `grassDark` | the pitch, nowhere else |
  | `panel`, `dock`, `scrim` | small panels on the hub picture; the dock; the veil behind a sheet |

- Light is a signal. `glow` goes on the one main action, the chosen tab or banner, and the doors of
  the hub. Gold light only on a special card or a reward. At most two lit things per screen, the
  dock not counted; the hub is the exception.
- Shapes: `<Slab>` for an emphasis plane (`glow`, `speed` for speed lines, `art` for a picture),
  `<TiltCard>` for a door to a game mode (hub only), `<Burst>` for the moment a card turns,
  `<Ground>` is the page background and comes with `<Screen>`. Nothing is a pill.
- Artwork of the interface has slots in `src/lib/uiArt.ts`. A slot without a picture shows a
  drawing, so never assume the picture is there, and always put a veil between a picture and text.
  The prompts are in `story/art/prompts/ui.md`.
- Type only through `<Txt variant>`: `hero`, `h1`, `h2`, `h3` (Barlow Condensed italic, for names,
  scores and titles), `figure`, `figureSm` (upright condensed numbers), `title`, `body`,
  `bodyStrong`, `small`, `smallStrong`, `micro` (Be Vietnam Pro). The default tone is `ink`.
- The name is drawn by `<Wordmark>` and `<BrandMark>` from `@/components/Brand`; as text it is
  `BRAND_NAME` and `BRAND_FULL_NAME` from `@/lib/brand`. The logo files are in `assets/brand` (SVG)
  and `assets/images` (the PNG exports of them).
- Sentence case everywhere. No all-caps labels, no small label above a heading, no middle dots
  between facts, no emoji, no grey drop shadows, no glass, no blur.
- Left aligned. Lists are rows divided by a hairline (`color.line`), not a grid of rounded cards.
  Corner radius is `radius.sm` or `radius.md`.
- Home side is blue, away side is deep, both with white figures.
- A shirt is the exception: on the pitch and wherever a kit is shown
  (`<KitShirt>`, the kit editor, the scoreboard's two small shirts) a team wears its own kit
  colours (logic.md 6.6). Kit colours are team data, like a crest: they come from the server or
  from the palette in `@/lib/kit`, and they never colour anything but a shirt.
- Buttons: `primary` (lit blue) is the one main action; `dark` (lit, deep) is the main action when
  it sits on a blue plane; `light` (white) only on a blue or deep plane or on the pitch; `quiet` is
  everything else.
- Text needs a contrast of 4.5 to 1 with what is under it: no white on cyan or gold, no `ash` or
  `smoke` on blue.
- Motion: one moment per screen at most, and only where it means something (a goal, a gacha
  reveal, a sheet opening). Use React Native `Animated` (not reanimated), `useNativeDriver` off on
  web. Haptics through `hapticTap`, `hapticImpact`, `hapticSuccess`, `hapticWarning`.
- Sheets and dialogs: `<Sheet>` and `<Confirm>` from `@/ui`. Never the native `Modal` (it would
  cover the guided tour). Content inside a sheet has no navigation context: `useRouter()` works,
  `useLocalSearchParams()` and `useIsFocused()` do not.
- Every screen starts with `<Screen>`; tab screens pass `dock`; pushed screens use
  `<ScreenHeader title>`.
- Copy is in two languages, Vietnamese and English (logic.md 29.2). No text is written in a
  screen: every text is an entry of a dictionary in `src/i18n/locales/` with both languages, read
  with `useT()` / `t()` from `@/i18n`. Read `src/i18n/README.md` and `src/i18n/GLOSSARY.md` first;
  `npm run check-i18n` checks the dictionaries and lists texts still written in the code.
  Copy is plain and active. A button says what it does and the result uses the same
  word. Errors say what went wrong and what to do. The attacking midfielder is written CAM (a
  stored `AM` is shown as CAM).
- Touch targets are at least 44 points. Give every pressable an `accessibilityLabel` when its
  meaning is not its text.

## Guided tour targets

The tour (`src/tutorial/`) finds things by name. Wrap an element in `<Tut id="name">` to make it
highlightable, and call `useTutMark('name')` to state a fact while a component is on screen. The
names are the ones `src/tutorial/tutorialSteps.ts` refers to; keep them.
