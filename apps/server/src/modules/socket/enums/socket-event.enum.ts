enum ESocketEvent {
  MATCH_JOIN = "match:join",
  MATCH_LEAVE = "match:leave",
  MATCH_SNAPSHOT = "match:snapshot",
  MATCH_EVENT = "match:event",
  MATCH_COMPLETED = "match:completed",
  /** logic.md 21.4 TD5, to the match room: {matchId, speed}, the match is played at x1 or x2 from now on. */
  MATCH_PLAYBACK = "match:playback",
  /** plan.md 2.1: a coach sends {matchId, type, payload}; the ack carries the result. */
  MATCH_COMMAND = "match:command",
  /** To the coach (room user:<id>): the command is queued. */
  MATCH_COMMAND_ACCEPTED = "match:command_accepted",
  /** To the coach (room user:<id>): the command was refused, with a reason. */
  MATCH_COMMAND_REJECTED = "match:command_rejected",
  /** To the match room: the command is in effect from this frame. */
  MATCH_COMMAND_APPLIED = "match:command_applied",
  /** logic.md 7.9 LA3, to the coach (room user:<id>): a queued substitution was taken back. */
  MATCH_COMMAND_CANCELLED = "match:command_cancelled",
  /** logic.md 7.9 TH5, to the match room, before the frame's snapshot: one player off, one on. */
  MATCH_SUBSTITUTION = "match:substitution",
  /**
   * logic.md 7.10 YD5, to the coach (room user:<id>), before the frame's
   * snapshot and only when something in it changed: his team's idea, his shout,
   * his formation and what his last change did.
   */
  MATCH_COACH = "match:coach",
}

export { ESocketEvent };
