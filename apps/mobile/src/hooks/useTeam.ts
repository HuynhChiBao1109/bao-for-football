import { useSession } from './useSession';

/** The signed-in manager's club, flattened for screens. */
export function useTeam() {
  const session = useSession();
  const team = session.data?.team ?? null;
  return {
    isLoading: session.isPending,
    userId: session.data?.user?.id ?? 0,
    userName: session.data?.user?.userName ?? '',
    /** Numeric id; 0 while loading. */
    teamId: team?.id ?? 0,
    /** The id the tactics API uses ("team-12"). */
    tacticsTeamId: team?.id ? `team-${team.id}` : '',
    teamName: team?.teamName ?? '',
    managerName: team?.managerName ?? null,
    imgUrl: team?.imgUrl ?? null,
    rankPoint: team?.rankPoint ?? 0,
    budget: team?.budget ?? 0,
    refetch: session.refetch,
  };
}
