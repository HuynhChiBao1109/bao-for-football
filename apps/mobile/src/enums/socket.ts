export const ESocketEvent = {
    MATCH_JOIN: 'match:join',
    MATCH_LEAVE: 'match:leave',
    MATCH_SNAPSHOT: 'match:snapshot',
    MATCH_EVENT: 'match:event',
    MATCH_COMPLETED: 'match:completed',
    // logic.md 7.9 LA3 / LA7 / TH5: what becomes of a coach's command, and each substitution made.
    MATCH_COMMAND_ACCEPTED: 'match:command_accepted',
    MATCH_COMMAND_REJECTED: 'match:command_rejected',
    MATCH_COMMAND_APPLIED: 'match:command_applied',
    MATCH_COMMAND_CANCELLED: 'match:command_cancelled',
    MATCH_SUBSTITUTION: 'match:substitution',
} as const;
    
export type ESocketEvent = (typeof ESocketEvent)[keyof typeof ESocketEvent];