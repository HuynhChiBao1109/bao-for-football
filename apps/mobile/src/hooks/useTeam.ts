import { useLanguage } from '../i18n';
import { ownManagerName, resolveManagerName } from '../lib/story';
import { useSession } from './useSession';

/**
 * logic.md 1.9 OB7: the coach's name to show and to fill {hlv} with: the coach
 * name of the team, else the account's name, else the plain word of the current
 * language (lib/story.ts resolveManagerName). Screens read the name here, not
 * from the session, so no screen has a fallback of its own.
 */
export function useManagerName(): string {
  const { data } = useSession();
  // The last resort is a word of the dictionary: read it again when the language changes.
  useLanguage();
  return resolveManagerName(data?.team?.managerName, data?.user?.userName);
}

/** The signed-in manager's club, flattened for screens. */
export function useTeam() {
  const session = useSession();
  const team = session.data?.team ?? null;
  const userName = session.data?.user?.userName ?? '';
  const managerName = useManagerName();
  return {
    isLoading: session.isPending,
    userId: session.data?.user?.id ?? 0,
    userName,
    /** Numeric id; 0 while loading. */
    teamId: team?.id ?? 0,
    /** The id the tactics API uses ("team-12"). */
    tacticsTeamId: team?.id ? `team-${team.id}` : '',
    teamName: team?.teamName ?? '',
    /** The coach's name to show (see useManagerName): never empty. */
    managerName,
    /** False when the account has no name at all: `managerName` is then the plain word "HLV" / "Coach". */
    hasManagerName: ownManagerName(team?.managerName, userName) !== null,
    imgUrl: team?.imgUrl ?? null,
    rankPoint: team?.rankPoint ?? 0,
    budget: team?.budget ?? 0,
    refetch: session.refetch,
  };
}
