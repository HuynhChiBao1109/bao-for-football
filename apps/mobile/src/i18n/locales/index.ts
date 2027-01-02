/**
 * Every dictionary of the app, by namespace. A key is `<namespace>.<key>`:
 * `t('auth.signIn')` reads `signIn` from `auth.ts`.
 *
 * Which folder each file serves is listed in `../README.md`. To add a
 * namespace: create the file, import it here and add it to the object.
 */
import { auth } from './auth';
import { coach } from './coach';
import { common } from './common';
import { hub } from './hub';
import { instructions } from './instructions';
import { kit } from './kit';
import { leaderboard } from './leaderboard';
import { league } from './league';
import { inventory } from './inventory';
import { market } from './market';
import { match } from './match';
import { modes } from './modes';
import { onboarding } from './onboarding';
import { players } from './players';
import { settings } from './settings';
import { squad } from './squad';
import { stats } from './stats';
import { styles } from './styles';
import { substitutions } from './substitutions';
import { tactics } from './tactics';
import { training } from './training';
import { tutorial } from './tutorial';

export const dictionaries = {
  auth,
  coach,
  common,
  hub,
  instructions,
  kit,
  leaderboard,
  league,
  inventory,
  market,
  match,
  modes,
  onboarding,
  players,
  settings,
  squad,
  stats,
  styles,
  substitutions,
  tactics,
  training,
  tutorial,
};

export type Dictionaries = typeof dictionaries;

export type Namespace = keyof Dictionaries;

/** Every key that exists, as `namespace.key`. */
export type TKey = {
  [N in Namespace]: `${N}.${Extract<keyof Dictionaries[N], string>}`;
}[Namespace];
