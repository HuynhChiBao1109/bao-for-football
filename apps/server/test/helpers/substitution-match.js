/**
 * logic.md 7.9: plays a sim match frame by frame the way MatchService.getNextTick
 * does (a command queue, commands checked again when they are applied), for the
 * substitution tests. Nothing is kept but what the caller asks for: a match is
 * about 600 snapshots of ~100 KB, so the timeline is never stored.
 *
 * `load(file)` reads a module of src/ (the test registers ts-node first).
 */
module.exports = function createSubstitutionMatch(load) {
  const commands = load("modules/match/match-commands.util.ts");
  const sub = load("modules/match/match-substitution.util.ts");
  const { generateNextMatchTick } = load("modules/match/match-simulation.util.ts");
  const { appendMatchHistory, buildEngineHistory } = load("modules/match/match-history.util.ts");
  const { createBatchMatchup } = load("modules/match/simulation-lab/sim-batch.ts");
  const { createSimReplay, hashMatchSnapshot } = load("modules/match/simulation-lab/sim-runner.ts");
  const { EMatchEvent } = load("modules/match/enums");

  const SEED = 20261216;

  /** Two sim teams of one batch matchup; `bench: false` gives the teams of the plain batch. */
  function createMatch(index = 0, options = {}) {
    const { home, away, simulationSeed } = createBatchMatchup(
      { matches: 1, seed: SEED, ...(options.bench === false ? {} : { subs: true }) },
      index,
    );
    options.prepare?.(home, away);
    const replay = createSimReplay({
      home,
      away,
      simulationSeed,
      autoSubstitutions: options.auto,
    });
    return { home, away, replay };
  }

  /**
   * Plays `replay` until full time (or `stopAfterFrame`).
   *
   * - `coach({ frameId, latest, lineups, queue })`: called before each frame;
   *   returns the substitution orders the coach sends now, `{ side, payload }`.
   * - `tamper(lineups, frameId)`: may return other lineups for the frame (a forced card).
   * - `onFrame(snapshot, previous, info)`: every generated frame; returning false stops the match.
   */
  function play(replay, options = {}) {
    let queue = commands.createMatchCommandQueue();
    let lineups = {
      homeLineup: replay.homeLineup,
      awayLineup: replay.awayLineup,
      substitutions: replay.substitutions ?? null,
    };
    let latest = null;
    let history = [];
    let nextId = 1;
    const hashes = [];
    const accepted = [];
    const refused = [];
    const applied = [];
    const dropped = [];
    let finished = false;

    for (let frameId = 0; frameId < 4000; frameId += 1) {
      const orders = options.coach?.({ frameId, latest, lineups, queue }) ?? [];
      for (const order of orders) {
        const side = order.side ?? "home";
        const refusal = commands.checkSubstitutionCommand({
          queue,
          lineups,
          latestSnapshot: latest,
          side,
          payload: order.payload,
        });
        if (refusal) {
          refused.push({ frameId, side, payload: order.payload, rejection: refusal });
          continue;
        }
        const result = commands.enqueueMatchCommand(
          queue,
          { id: `c${nextId}`, type: "substitution", side, payload: order.payload },
          frameId,
        );
        nextId += 1;
        if (!result.ok) {
          refused.push({ frameId, side, payload: order.payload, rejection: result.rejection });
          continue;
        }
        queue = result.queue;
        accepted.push({ frameId, id: result.queued.id, replacedIds: result.replacedIds ?? [] });
      }

      const due = commands.takeDueMatchCommands(queue, latest, frameId);
      queue = due.queue;
      for (const command of due.commands) {
        const result = commands.applyMatchCommandWithResult(lineups, command);
        if (result.rejection) {
          dropped.push({ command, rejection: result.rejection });
        } else {
          lineups = result.lineups;
          applied.push(command);
        }
      }
      lineups = options.tamper?.(lineups, frameId) ?? lineups;

      const result = generateNextMatchTick({
        previousTicks: buildEngineHistory(history, latest),
        homeLineup: lineups.homeLineup,
        awayLineup: lineups.awayLineup,
        homeTeamId: replay.homeTeamId,
        simulationSeed: replay.simulationSeed,
        substitutions: lineups.substitutions ?? null,
      });
      if (!result) break;
      const previous = latest;
      latest = result.snapshot;
      history = appendMatchHistory(history, latest);
      hashes.push(hashMatchSnapshot(latest));
      const goOn = options.onFrame?.(latest, previous, { frameId, event: result.event });
      lineups = {
        homeLineup: latest.homePlayers,
        awayLineup: latest.awayPlayers,
        substitutions: latest.substitutions ?? null,
      };
      if (result.event.event === EMatchEvent.MATCH_END) {
        finished = true;
        break;
      }
      if (goOn === false) break;
      if (options.stopAfterFrame != null && frameId >= options.stopAfterFrame) break;
    }
    return { hashes, accepted, refused, applied, dropped, queue, last: latest, finished };
  }

  /** The bench player of `side` who fits the slot of `off` best, among those who may take it (RV4). */
  function pickFromBench(state, off, taken = new Set()) {
    return (
      state.bench
        .filter(
          (player) =>
            !taken.has(player.userPlayerId) &&
            sub.canTakeSlot(state.bench, player, off.role) === "ok",
        )
        .map((player) => ({ player, fit: sub.getSlotFit(player, off.role) }))
        .sort((left, right) => right.fit - left.fit || left.player.userPlayerId - right.player.userPlayerId)[0]
        ?.player ?? null
    );
  }

  return { SEED, createMatch, play, pickFromBench };
};
