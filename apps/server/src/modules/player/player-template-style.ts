/**
 * logic.md 5.10 ST4: the style of a template player (`players` row), from the
 * stored `play_style` or, while it is NULL, derived from his stats the same way
 * the seed does.
 */
import { resolveIdentityKey } from "./player-identity.util";
import {
  resolveAttackAwareness,
  resolveDefenseAwareness,
  resolveHeading,
  resolveJumping,
} from "./player-stats.util";
import { resolvePlayerStyle, toPlayerStyleFields, type PlayerStyleKey } from "./player-style.util";

export type TemplateStyleSource = {
  name?: string | null;
  identityKey?: string | null;
  playStyle?: string | null;
  positions?: Array<{ position?: string | null; rating?: number | null }> | null;
  height: number | null | undefined;
  finish: number;
  heading?: number | null;
  jumping?: number | null;
  lowPass: number;
  loftedPass: number;
  vision: number;
  tackle: number;
  balance: number;
  dribbling: number;
  acceleration: number;
  speed: number;
  stamina: number;
  attackAwareness?: number | null;
  defenseAwareness?: number | null;
  gkKeeping?: number | null;
  gkReflex?: number | null;
  gkDiving?: number | null;
  gkReach?: number | null;
};

export function resolveTemplatePlayStyle(player: TemplateStyleSource): PlayerStyleKey | null {
  return resolvePlayerStyle({
    identityKey: resolveIdentityKey(player),
    playStyle: player.playStyle,
    positions: player.positions,
    height: player.height,
    finish: player.finish,
    heading: resolveHeading(player),
    jumping: resolveJumping(player),
    lowPass: player.lowPass,
    loftedPass: player.loftedPass,
    vision: player.vision,
    tackle: player.tackle,
    balance: player.balance,
    dribbling: player.dribbling,
    acceleration: player.acceleration,
    speed: player.speed,
    stamina: player.stamina,
    attackAwareness: resolveAttackAwareness(player),
    defenseAwareness: resolveDefenseAwareness(player),
    gkKeeping: player.gkKeeping,
    gkReflex: player.gkReflex,
    gkDiving: player.gkDiving,
    gkReach: player.gkReach,
  });
}

/** `{ playStyle, playStyleName }` of a template player, for API cards (ST8). */
export function getTemplatePlayStyleFields(player: TemplateStyleSource) {
  return toPlayerStyleFields(resolveTemplatePlayStyle(player));
}
