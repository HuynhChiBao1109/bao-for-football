const path = require("node:path");
process.env.NODE_PATH = path.resolve(__dirname, "..");
require("node:module").Module._initPaths();
require("ts-node/register");

const fs = require("node:fs");
const test = require("node:test");
const assert = require("node:assert/strict");
const { createBatchMatchup } = require("../src/modules/match/simulation-lab/sim-batch.ts");
const { createSimReplay, replayMatch } = require("../src/modules/match/simulation-lab/sim-runner.ts");
const { toClientMatchSnapshot } = require("../src/modules/match/match-client-snapshot.util.ts");
const { loadMobileModule, mobileSrc } = require("./helpers/mobile-module");

// logic.md 21.4: what the app makes of the frames it is sent: speed, replay, cues, labels, notices, sounds.

const timing = loadMobileModule("match/frameTiming.ts");
const replay = loadMobileModule("match/replayFrames.ts");
const cues = loadMobileModule("match/playCues.ts");
const labels = loadMobileModule("match/playLabels.ts");
const notices = loadMobileModule("match/noticePlace.ts");
const sounds = loadMobileModule("match/matchSounds.ts");
const jumps = loadMobileModule("match/aerialJump.ts");
const { normalizeSnapshot } = loadMobileModule("lib/normalizeMatchSnapshot.ts");

const [GOAL, FREE_KICK, PASS, SHOOT, SAVE, INTERCEPTION, SLIDE, GOAL_RESET, CORNER] = [
  7, 8, 35, 36, 38, 40, 43, 48, 51,
];
const MATCHES = 6;

/** Whole matches as the app receives them. */
const played = Array.from({ length: MATCHES }, (_, index) => {
  const matchup = createBatchMatchup({ seed: 20261216, matches: MATCHES, skillRate: 0.15 }, index);
  return replayMatch(
    createSimReplay({ home: matchup.home, away: matchup.away, simulationSeed: matchup.simulationSeed }),
  ).timeline.map((frame) => normalizeSnapshot(JSON.parse(JSON.stringify(toClientMatchSnapshot(frame)))));
});

const near = (actual, expected, tolerance, message) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message ?? ""} ${actual} is not ${expected}`);

// ───────────────────────────────────────────────────────── speed

test("TD4: match time bends where the speed changes and never jumps or runs back", () => {
  const clock = timing.createMotionClock(0, 1);
  const seen = [];
  const changes = { 400: 2, 900: 0, 1500: 0.45, 2100: 6, 2200: 1 };
  for (let wall = 0; wall <= 3000; wall += 10) {
    if (changes[wall] !== undefined) timing.setMotionRate(clock, changes[wall], wall);
    seen.push(timing.readMotionClock(clock, wall));
  }
  const steps = seen.slice(1).map((value, index) => value - seen[index]);
  assert.ok(steps.every((step) => step >= 0 && step <= 60 + 1e-9));
  // 400 at x1, 500 at x2, nothing for 600, 600 at 0.45, 100 at 6, 800 at x1.
  near(seen.at(-1), 400 + 1000 + 0 + 270 + 600 + 800, 1e-6);
  // An animation frame stamped just before the change is no time at all, not time lost.
  timing.setMotionRate(clock, 2, 3000);
  assert.equal(timing.readMotionClock(clock, 2995), timing.readMotionClock(clock, 3000));
});

test("TD6: a screen in step plays at the match's own speed; one that is behind comes back", () => {
  const live = { speed: 1, backlogMs: 0, held: false, replayDone: false };
  assert.equal(timing.getLiveRate(live), 1);
  assert.equal(timing.getLiveRate({ ...live, speed: 2 }), 2);
  assert.equal(timing.getLiveRate({ ...live, backlogMs: timing.CATCH_UP.slackMs }), 1);
  assert.equal(timing.getLiveRate({ ...live, held: true }), 0);
  let before = 1;
  for (let backlog = 0; backlog <= 20_000; backlog += 100) {
    const pace = timing.getCatchUpPace(backlog);
    assert.ok(pace >= before && pace <= 1 + timing.CATCH_UP.maxExtra + 1e-9);
    before = pace;
  }
  near(timing.getCatchUpPace(20_000), 1.3, 1e-9);
  // The newest frame is the one the server plays now: it is no delay.
  assert.equal(timing.getBacklogMs([]), 0);
  assert.equal(timing.getBacklogMs([{ durationMs: 700 }]), 0);
  assert.equal(timing.getBacklogMs([{ durationMs: 700 }, { durationMs: 900 }, { durationMs: 400 }]), 1600);
});

test("TD6: six seconds behind after a replay, the screen is back within slack in about 20 s, at either speed", () => {
  for (const speed of [1, 2]) {
    let backlog = 6000;
    let wall = 0;
    while (backlog > timing.CATCH_UP.slackMs + 300 && wall < 60_000) {
      const rate = timing.getLiveRate({ speed, backlogMs: backlog, held: false, replayDone: false });
      backlog -= (rate - speed) * 100;
      wall += 100;
    }
    assert.ok(wall <= 25_000, `x${speed}: ${wall} ms`);
  }
});

test("TD1: the app takes no other speed from a packet", () => {
  assert.deepEqual([1, 2, 0.5, 3, "2", null, undefined].map(timing.toPlaybackSpeed), [1, 2, null, null, null, null, null]);
});

// ──────────────────────────────────────────────────────── replay

test("TD8: every goal of six matches has a replay: the last seconds before it, in order, from live play", () => {
  let goals = 0;
  const lengths = [];
  for (const frames of played) {
    let history = [];
    for (const [index, frame] of frames.entries()) {
      history = replay.recordFrame(history, frame);
      assert.ok(history.length <= replay.GOAL_REPLAY.historyFrames);
      const shown = replay.getReplayFrames(history);
      if (frame.highlight.event !== GOAL_RESET) {
        assert.equal(shown, null);
        continue;
      }
      goals += 1;
      assert.ok(shown, `the goal before frame ${frame.frameId} has no replay`);
      assert.equal(shown.at(-1).highlight.event, GOAL);
      assert.equal(shown.at(-1).frameId, frames[index - 1].frameId);
      assert.ok(shown.every((item, at) => at === 0 || item.frameId === shown[at - 1].frameId + 1));
      // The opening frame is a position; what follows is play, and announces nothing.
      assert.equal(shown[0].durationMs, 0);
      const footage = shown.slice(1).reduce((sum, item) => sum + item.durationMs, 0);
      lengths.push(footage);
      assert.ok(shown.slice(1, -1).every((item) => ![CORNER, FREE_KICK, GOAL_RESET].includes(item.highlight.event)));
      assert.ok(shown.every((item) => item.substitutions === null && !item.highlight.kickoffWhistle));
    }
  }
  assert.ok(goals >= 6, `${goals} goals`);
  // 4.5 s unless the move itself was shorter; never much longer.
  assert.ok(lengths.every((length) => length > 300 && length < 4500 + 5000), `${lengths}`);
});

test("TD8: no replay without the goal's own frame, across a gap, or from the match before a restart", () => {
  const frames = played.find((match) => match.some((frame) => frame.highlight.event === GOAL));
  const at = frames.findIndex((frame) => frame.highlight.event === GOAL_RESET);
  const build = (list) => list.reduce((history, frame) => replay.recordFrame(history, frame), []);
  assert.ok(replay.getReplayFrames(build(frames.slice(at - 6, at + 1))));
  assert.equal(replay.getReplayFrames(build([frames[at]])), null);
  // The screen came back in the middle of the celebration: the goal was not seen.
  assert.equal(replay.getReplayFrames(build([...frames.slice(at - 6, at - 1), frames[at]])), null);
  const earlierRun = frames.slice(at - 6, at).map((frame) => ({ ...frame, simulationRunId: "before" }));
  assert.equal(replay.getReplayFrames(build([...earlierRun, frames[at]])), null);
  // The same frame twice is one frame.
  assert.equal(build([frames[3], frames[3], frames[4]]).length, 2);
});

test("TD8: the replay is slower than the match at both speeds, slowest at the shot", () => {
  const [build, goal] = [{ highlight: { event: PASS } }, { highlight: { event: GOAL } }];
  for (const speed of [1, 2]) {
    assert.ok(replay.getReplayRate(build, speed) < 1);
    assert.ok(replay.getReplayRate(goal, speed) < replay.getReplayRate(build, speed));
  }
});

test("TD9: the camera closes in on the goal with the ball, and never looks past the pitch", () => {
  for (const top of [true, false]) {
    let before = 1;
    for (let away = 60; away >= 2; away -= 2) {
      const ball = { x: 62, y: top ? away : 100 - away };
      const camera = replay.getReplayCamera(ball, top);
      const half = 50 / camera.scale;
      assert.ok(camera.scale >= before - 1e-9 && camera.scale <= 2);
      before = camera.scale;
      for (const centre of [camera.x, camera.y]) assert.ok(centre - half >= -1e-6 && centre + half <= 100 + 1e-6);
      // The ball, and the goal it goes to, are in the picture.
      for (const point of [ball, { x: 50, y: top ? 4 : 96 }]) {
        assert.ok(Math.abs(point.x - camera.x) <= half && Math.abs(point.y - camera.y) <= half);
      }
    }
    assert.ok(before > 1.4);
  }
  // It follows without a jump and gets there.
  let view = replay.WHOLE_PITCH;
  const wanted = replay.getReplayCamera({ x: 55, y: 8 }, true);
  for (let index = 0; index < 180; index += 1) {
    const next = replay.followCamera(view, wanted, 16);
    assert.ok(Math.abs(next.scale - view.scale) < 0.06);
    view = next;
  }
  near(view.scale, wanted.scale, 0.01);
  assert.deepEqual(replay.cameraOffset(replay.WHOLE_PITCH, 300, 463), { x: 0, y: 0 });
});

// ────────────────────────────────────────────────────────── cues

test("TD11–TD12: a driven shot and a long pass are given away, an ordinary ball is not, and the wait is short", () => {
  let swings = 0;
  let looks = 0;
  for (const frames of played) {
    for (let index = 1; index < frames.length; index += 1) {
      const frame = frames[index];
      const cue = cues.getPlayCue(frame, frames[index - 1].ball);
      const lead = cues.getCueLeadMs(cue, frame.durationMs);
      assert.ok(lead <= 160 && lead <= frame.durationMs * 0.22 + 1e-9);
      if (!cue) {
        assert.equal(lead, 0);
        continue;
      }
      assert.ok(!frame.highlight.runUpMs && !frame.highlight.skill);
      if (cue === "swing") {
        swings += 1;
        assert.ok(["power", "long_range"].includes(frame.highlight.shotStyle));
      } else {
        looks += 1;
        assert.ok(["long", "switch", "lob"].includes(frame.highlight.passStyle));
      }
    }
  }
  assert.ok(swings > 0 && looks > 0, `swings ${swings}, looks ${looks}`);
});

test("TD11: the leg goes back behind him, then through the ball, and is gone after it", () => {
  const swing = (phase) => cues.getCueDrawing({ kind: "swing", phase });
  assert.ok(swing(0.5).along < -0.4);
  assert.ok(swing(0.66).along < swing(0.3).along);
  assert.ok(swing(1).along > 0);
  assert.equal(swing(0).opacity, 0);
  assert.equal(swing(2).opacity, 0);
  const look = (phase) => cues.getCueDrawing({ kind: "look", phase });
  assert.ok(Math.abs(look(0.1).turn) > 30);
  near(look(1).turn, 0, 1e-9);
  // Nothing of it jumps from one drawing to the next.
  for (const draw of [swing, look]) {
    for (let phase = 0; phase < 2; phase += 0.02) {
      assert.ok(Math.abs(draw(phase + 0.02).along - draw(phase).along) < 0.2);
    }
  }
});

test("TD11: only the man who plays the ball carries the cue, and only while it lasts", () => {
  const frames = played.flat();
  const at = frames.findIndex((frame, index) => index > 0 && cues.getPlayCue(frame, frames[index - 1].ball) === "look");
  const [before, frame] = [frames[at - 1], frames[at]];
  const everybody = [...frame.homePlayers, ...frame.awayPlayers];
  const drawn = cues.withPlayCue(everybody, frame, "look", before.ball, 60, 120);
  const marked = drawn.filter((player) => player.cue);
  assert.deepEqual(marked.map((player) => player.id), [String(frame.highlight.actorPlayerId)]);
  near(Math.hypot(marked[0].cue.x, marked[0].cue.y), 1, 1e-9);
  assert.equal(marked[0].cue.phase, 0.5);
  assert.equal(cues.withPlayCue(everybody, frame, "look", before.ball, 120 + cues.PLAY_CUES.afterMs, 120), everybody);
  assert.equal(cues.withPlayCue(everybody, frame, null, before.ball, 10, 0), everybody);
});

test("TD13: he bends before he jumps, and is upright when he leaves the grass", () => {
  const jump = { playerIds: ["4"], peakAt: 2000 };
  const takeOff = 2000 - jumps.JUMP_RISE_MS;
  assert.equal(jumps.getCrouchShare(jump, takeOff - jumps.JUMP_CROUCH_MS), 0);
  near(jumps.getCrouchShare(jump, takeOff - jumps.JUMP_CROUCH_MS / 2), 1, 1e-9);
  assert.equal(jumps.getCrouchShare(jump, takeOff), 0);
  for (let now = 1000; now < 2600; now += 7) {
    const [player, other] = jumps.withAerialJump([{ id: "4" }, { id: "5" }], jump, now);
    assert.ok(!(player.jump > 0 && player.crouch > 0));
    assert.ok(!other.jump && !other.crouch);
  }
});

// ───────────────────────────────────────────────────────── labels

test("TD15–TD16: few labels in a match, each for what really happened, none for an ordinary ball", () => {
  const counts = {};
  let total = 0;
  for (const frames of played) {
    for (const frame of frames) {
      assert.equal(labels.getPlayLabel({ ...frame, frameProgress: 0 }), null);
      const call = labels.getPlayLabel({ ...frame, frameProgress: 0.9 });
      if (!call) continue;
      total += 1;
      counts[call.kind] = (counts[call.kind] ?? 0) + 1;
      const { event, shotStyle, skill, actorPlayerId } = frame.highlight;
      assert.ok(!skill);
      assert.equal(call.playerId, String(actorPlayerId));
      if (call.kind === "curl") assert.equal(shotStyle, "placed");
      if (call.kind === "interception") assert.equal(event, INTERCEPTION);
      if (call.kind === "slide") assert.equal(event, SLIDE);
      if (event === PASS) assert.equal(frame.highlight.passStyle, "one_touch");
    }
  }
  assert.ok(counts.curl && counts.interception, JSON.stringify(counts));
  const perMatch = total / played.length;
  assert.ok(perMatch >= 4 && perMatch <= 20, `${perMatch} a match`);
});

test("TD15: a ball is not called cut out while it is still on its way", () => {
  const frame = {
    highlight: { event: INTERCEPTION, actorPlayerId: "3", contact: { x: 1, y: 1, atMs: 300 } },
    ball: { ownerPlayerId: null },
    frameProgress: 0.4,
  };
  assert.equal(labels.getPlayLabel(frame), null);
  assert.deepEqual(labels.getPlayLabel({ ...frame, ball: { ownerPlayerId: "3" } }), {
    kind: "interception",
    playerId: "3",
  });
});

test("TD16: one at a time: the rarer one wins, a common one waits for the first to be read", () => {
  assert.equal(labels.canReplaceLabel(null, "interception", 0), true);
  assert.equal(labels.canReplaceLabel("interception", "curl", 50), true);
  assert.equal(labels.canReplaceLabel("curl", "interception", 50), false);
  assert.equal(labels.canReplaceLabel("curl", "interception", labels.PLAY_LABEL_TIMING.keepMs), true);
});

test("TD17: a label stands beside its player, whole inside the pitch, on every size", () => {
  for (const [width, height] of [[260, 402], [374, 577], [520, 803]]) {
    for (const text of ["Cứa lòng", "Một chạm", "Cắt bóng", "Sliding tackle", "Interception"]) {
      const labelWidth = labels.playLabelWidth(text);
      for (let x = 20; x < width - 19; x += 24) {
        for (const y of [20, height / 2, height - 20]) {
          for (const side of ["left", "right"]) {
            const at = labels.placePlayLabel({ centre: { x, y }, size: 20, labelWidth, width, height, side });
            assert.ok(at.x >= 0 && at.x + labelWidth <= width && at.y >= 0 && at.y + labels.PLAY_LABEL_HEIGHT <= height);
            // Never over his own shirt.
            assert.ok(at.x + labelWidth <= x - 10 || at.x >= x + 10, `${text} at ${x} of ${width}`);
          }
        }
      }
    }
  }
});

// ──────────────────────────────────────────────────────── notices

/** The top and bottom edge of a notice in the pitch box; null for one in the band over it. */
const edges = (place, size) => (place && place.at === "pitch" ? [place.top, place.top + size] : null);

test("TD18: no board touches a penalty area, from a 360x640 phone to the largest", () => {
  const detail = "Đá phạt cho đội khách, sau pha phạm lỗi của hậu vệ";
  for (const [width, height] of [[250, 386], [260, 402], [344, 531], [374, 577], [414, 639], [520, 803]]) {
    for (const text of ["", "Phạt góc cho đội nhà", detail]) {
      const board = notices.boardHeight(text, width);
      for (const ballInTopHalf of [true, false]) {
        const { board: place } = notices.placeNotices({
          height,
          roomAbove: 30,
          board,
          titleHeight: notices.boardHeight("", width),
          ballInTopHalf,
        });
        const [top, bottom] = edges(place, board);
        assert.ok(top >= height * 0.1972 && bottom <= height * 0.8028, `${width}x${height} ${text}: ${top}-${bottom}`);
        // In the half the ball is not in.
        assert.equal((top + bottom) / 2 < height / 2, !ballInTopHalf);
      }
    }
  }
});

test("TD18: a board too tall for the middle of its half stops at the penalty area", () => {
  for (const height of [386, 577, 803]) {
    const band = notices.freeBand(height);
    assert.ok(band.top >= height * 0.1972 && band.bottom <= height * 0.8028);
    const board = Math.round(height * 0.45);
    const tall = { height, roomAbove: 0, board, titleHeight: 44 };
    assert.ok(notices.placeNotices({ ...tall, ballInTopHalf: false }).board.top >= height * 0.1972);
    assert.ok(notices.placeNotices({ ...tall, ballInTopHalf: true }).board.top + board <= height * 0.8028);
  }
});

test("TD19: with room over the pitch the board leaves the pitch altogether", () => {
  const base = { height: 577, board: 62, titleHeight: 44, ballInTopHalf: true };
  assert.equal(notices.placeNotices({ ...base, roomAbove: 80 }).board.at, "above");
  assert.equal(notices.placeNotices({ ...base, roomAbove: 60 }).board.at, "pitch");
  // The substitution has that band first; the board stands over it when both fit.
  const both = notices.placeNotices({ ...base, roomAbove: 200, substitutionHeight: 110 });
  assert.equal(both.substitution.at, "above");
  assert.ok(both.board.at === "above" && both.board.lift >= 110);
  assert.equal(notices.placeNotices({ ...base, roomAbove: 120, substitutionHeight: 110 }).board.at, "pitch");
});

test("TD20: a board and a substitution at the same stoppage do not lie over each other or over a penalty area", () => {
  for (const [width, height] of [[260, 402], [374, 577]]) {
    // One change (60), one for each side (106), three for one side (104).
    for (const substitutionHeight of [60, 104, 106]) {
      for (const ballInTopHalf of [true, false]) {
        const board = notices.boardHeight("Phạt góc cho đội khách", width);
        const titleHeight = notices.boardHeight("", width);
        const places = notices.placeNotices({ height, roomAbove: 20, board, titleHeight, substitutionHeight, ballInTopHalf });
        const first = edges(places.board, places.board.detail ? board : titleHeight);
        const second = edges(places.substitution, substitutionHeight);
        assert.ok(first[1] <= second[0] || second[1] <= first[0]);
        for (const [top, bottom] of [first, second]) {
          assert.ok(top >= height * 0.1972 && bottom <= height * 0.8028, `${width}x${height}: ${top}-${bottom}`);
        }
      }
    }
  }
});

// ───────────────────────────────────────────────────────── sounds

/** Plays a match through the soundtrack at a speed, drawn every 16 ms, and says what was heard when. */
function listen(frames, speed, ownSide = "home") {
  const play = sounds.createMatchSoundtrack();
  const heard = [];
  let wall = 0;
  for (const frame of frames) {
    const length = Math.max(120, frame.durationMs / speed);
    for (let at = 0; at < length; at += 16) {
      const share = Math.min(1, at / length);
      for (const item of play(frame, { frame: share, ball: share }, wall + at, ownSide)) {
        heard.push({ ...item, at: wall + at, frame });
      }
    }
    wall += length;
  }
  return heard;
}

test("TD21–TD23: a whole match at x1 and x2: every goal cheered, nothing twice, nothing piled up", () => {
  for (const frames of played.slice(0, 3)) {
    const goals = frames.filter((frame) => frame.highlight.event === GOAL).length;
    const counts = [1, 2].map((speed) => {
      const heard = listen(frames, speed);
      const of = (sound) => heard.filter((item) => item.sound === sound);
      assert.equal(of("cheer").length, goals);
      assert.equal(of("kickoff").length, frames.filter((frame) => frame.highlight.kickoffWhistle).length);
      for (const sound of sounds.MATCH_SOUNDS) {
        const times = of(sound).map((item) => item.at);
        const gaps = times.slice(1).map((time, index) => time - times[index]);
        assert.ok(gaps.every((gap) => gap >= sounds.SOUND_RULES.gapMs[sound]), `x${speed} ${sound}: ${Math.min(...gaps)}`);
        // A frame makes a sound once.
        assert.equal(new Set(of(sound).map((item) => item.frame.frameId)).size, times.length);
      }
      const kicks = heard.filter((item) => item.sound.startsWith("kick") && item.sound !== "kickoff").length;
      assert.ok(kicks > 80, `x${speed}: ${kicks} kicks`);
      // No gasp into a cheer.
      for (const gasp of of("gasp")) {
        assert.ok(!of("cheer").some((cheer) => gasp.at >= cheer.at && gasp.at - cheer.at < 3000));
      }
      assert.ok(heard.every((item) => item.volume > 0 && item.volume <= 1));
      return heard.length;
    });
    // At x2 the same match is heard: hardly anything is dropped.
    assert.ok(counts[1] >= counts[0] * 0.95, `${counts}`);
  }
});

test("TD23: one kick at a time, no gasp into a cheer, and the next ball is heard again", () => {
  const mayPlay = sounds.createSoundGate();
  assert.equal(mayPlay("kickSoft", 0), true);
  assert.equal(mayPlay("kickHard", 60), false);
  // The shortest frame at x2 is 200 ms: its kick is not swallowed.
  assert.equal(mayPlay("kickSoft", 200), true);
  assert.equal(mayPlay("cheer", 1000), true);
  assert.equal(mayPlay("cheer", 2500), false);
  assert.equal(mayPlay("gasp", 2500), false);
  assert.equal(mayPlay("gasp", 5000), true);
});

test("TD22: the harder the ball is hit, the heavier the kick", () => {
  const before = { frameId: 1, ball: { x: 50, y: 50 }, highlight: { event: 39 } };
  const kick = (frame) =>
    sounds
      .getFrameSounds({ frameId: 2, ball: { x: 50, y: 50 + (frame.metres ?? 0) / 1.05 }, ...frame }, before, null)
      .find((cue) => cue.sound.startsWith("kick"));
  const pass = (metres, passStyle = "short") => kick({ metres, highlight: { event: PASS, passStyle } });
  const shot = (shotStyle) => kick({ metres: 20, highlight: { event: SHOOT, shotStyle, actorPlayerId: "1" } });
  assert.deepEqual([pass(6), pass(18), pass(40)].map(({ sound, volume }) => [sound, volume]), [
    ["kickSoft", 0.5],
    ["kickSoft", 0.8],
    ["kickFirm", 0.8],
  ]);
  assert.equal(shot("normal").sound, "kickFirm");
  assert.equal(shot("power").sound, "kickHard");
  assert.equal(shot("header").sound, "kickSoft");
  // Taking the ball, or a throw, is no kick; a corner only when it is taken.
  assert.equal(kick({ highlight: { event: 39 } }), undefined);
  assert.equal(kick({ highlight: { event: 50, runUpMs: 300 } }), undefined);
  assert.equal(kick({ highlight: { event: CORNER, restartHoldMs: 900 } }), undefined);
  assert.equal(kick({ highlight: { event: CORNER, runUpMs: 300 } }).sound, "kickFirm");
});

test("TD21: a miss and a save draw a gasp, a goal a cheer, louder for the user's own side", () => {
  const before = { frameId: 1, ball: { x: 50, y: 50 }, highlight: { event: 39 } };
  const crowd = (event, teamSide, ownSide) =>
    sounds
      .getFrameSounds({ frameId: 2, ball: { x: 50, y: 97 }, highlight: { event, teamSide } }, before, ownSide)
      .find((cue) => ["gasp", "cheer"].includes(cue.sound));
  assert.equal(crowd(SHOOT, "home", "home").sound, "gasp");
  assert.ok(crowd(SAVE, "home", "home").volume < crowd(SHOOT, "home", "home").volume);
  assert.equal(crowd(GOAL, "home", "home").volume, 1);
  assert.ok(crowd(GOAL, "away", "home").volume < 1);
  assert.equal(crowd(GOAL, "away", null).volume, 1);
  // Not before the ball is there.
  assert.ok(crowd(GOAL, "home", "home").at >= 0.85 && crowd(GOAL, "home", "home").clock === "ball");
  assert.equal(crowd(PASS, "home", "home"), undefined);
});

test("TD21: the whistles keep their moments: at the touch, at the contact, before the kick", () => {
  const before = { frameId: 1, ball: { x: 50, y: 50 }, highlight: { event: 39 } };
  const whistles = (frame, previous = before) =>
    sounds
      .getFrameSounds({ frameId: 2, ball: { x: 50, y: 50 }, ...frame }, previous, null)
      .filter((cue) => ["kickoff", "stoppage", "restart"].includes(cue.sound))
      .map(({ sound, at }) => [sound, +at.toFixed(3)]);
  const foul = { durationMs: 1000, highlight: { event: 49, whistleAtMs: 600 } };
  assert.deepEqual(whistles(foul), [["stoppage", 0.6]]);
  assert.deepEqual(whistles({ durationMs: 1000, highlight: { event: 47, whistleAtMs: 400 } }), [["stoppage", 0.4]]);
  const setUp = { durationMs: 2800, highlight: { event: FREE_KICK, restartHoldMs: 900 } };
  // Given for a foul: no second whistle at its start; the kick is whistled 700 ms before the end.
  assert.deepEqual(whistles(setUp, { ...before, highlight: { event: 49 } }), [["restart", 0.75]]);
  // The screen opens in the middle of a match: nothing of the past is heard.
  assert.deepEqual(whistles(setUp, null), []);
  assert.deepEqual(whistles({ highlight: { event: PASS, kickoffWhistle: true } }, null), [["kickoff", 0]]);
});

test("TD23: a frame cut short still gets its restart whistle; a jump over frames makes no sound", () => {
  const ball = { x: 50, y: 50 };
  const setUp = { frameId: 2, durationMs: 2800, ball, highlight: { event: CORNER, restartHoldMs: 900 } };
  const kick = { frameId: 3, durationMs: 900, ball: { x: 50, y: 90 }, highlight: { event: CORNER, runUpMs: 300 } };
  const play = sounds.createMatchSoundtrack();
  play({ frameId: 1, ball, highlight: { event: 39 } }, { frame: 1, ball: 1 }, 0);
  play(setUp, { frame: 0.1, ball: 0 }, 1000);
  const heard = play(kick, { frame: 0, ball: 0 }, 2500).map((item) => item.sound);
  assert.ok(heard.includes("restart"));
  // The same frame drawn on: nothing again.
  assert.deepEqual(play(kick, { frame: 0.1, ball: 0 }, 2520), []);
  const far = { frameId: 40, durationMs: 600, ball, highlight: { event: GOAL, teamSide: "home" } };
  assert.deepEqual(play(far, { frame: 1, ball: 1 }, 2600), []);
  // The match is played again from its start: not silent.
  const again = { frameId: 0, simulationRunId: "b", ball, highlight: { event: PASS, kickoffWhistle: true } };
  assert.deepEqual(play(again, { frame: 0, ball: 0 }, 9000), [{ sound: "kickoff", volume: 1 }]);
});

test("TD24: the crowd rises as the ball nears a goal, is at its loudest in the box, and settles slowly", () => {
  const live = { matchStep: "play", highlight: { event: 39 } };
  const level = (y, x = 50) => sounds.getCrowdLevel(live, { x, y });
  assert.equal(level(50), sounds.SOUND_RULES.crowd.quiet);
  assert.ok(level(28) > level(36) && level(28) < level(15));
  assert.equal(level(10), sounds.SOUND_RULES.crowd.box);
  assert.equal(level(90), sounds.SOUND_RULES.crowd.box);
  assert.ok(level(10, 8) < sounds.SOUND_RULES.crowd.box);
  assert.ok(sounds.getCrowdLevel({ matchStep: "half_time", highlight: {} }, { x: 50, y: 10 }) < level(50));
  assert.ok(sounds.followCrowdLevel(0.3, 1, 300) - 0.3 > 1 - sounds.followCrowdLevel(1, 0.3, 300));
  near(sounds.followCrowdLevel(0.3, 1, 10_000), 1, 0.001);
});

// ─────────────────────────────────────────────────────── the files

function readWav(name) {
  const file = fs.readFileSync(path.resolve(mobileSrc, "../assets/sounds", name));
  assert.equal(file.toString("ascii", 0, 4), "RIFF");
  assert.equal(file.readUInt16LE(22), 1, `${name} is mono`);
  const samples = [];
  for (let at = 44; at < file.length; at += 2) samples.push(file.readInt16LE(at) / 32767);
  return { rate: file.readUInt32LE(24), samples, bytes: file.length };
}
const peakOf = (samples) => samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
const rmsOf = (samples) => Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);

test("TD21: the files are small, never clip, and the loudest mix stays under full scale", () => {
  const names = ["kick-soft", "kick-firm", "kick-hard", "gasp", "cheer", "skill-charge", "crowd-loop"];
  const files = Object.fromEntries(names.map((name) => [name, readWav(`${name}.wav`)]));
  const whistle = peakOf(readWav("whistle-kickoff.wav").samples);
  const bytes = Object.values(files).reduce((sum, file) => sum + file.bytes, 0);
  assert.ok(bytes < 500 * 1024, `${bytes} bytes`);
  const peak = Object.fromEntries(names.map((name) => [name, peakOf(files[name].samples)]));
  assert.ok(peak["crowd-loop"] + peak.cheer + whistle <= 1);
  assert.ok(peak["crowd-loop"] + peak["kick-hard"] + peak["skill-charge"] <= 1);
  assert.ok(peak["kick-soft"] < peak["kick-firm"] && peak["kick-firm"] < peak["kick-hard"]);
  // The cheer stands out from the crowd under it.
  assert.ok(rmsOf(files.cheer.samples) > rmsOf(files["crowd-loop"].samples) * 1.5);
  // Everything played once starts and ends in silence: no click.
  for (const name of names.filter((item) => item !== "crowd-loop")) {
    assert.ok(Math.abs(files[name].samples[0]) < 0.01 && Math.abs(files[name].samples.at(-1)) < 0.01, name);
  }
});

test("TD24: the crowd has no seam: its end runs into its start at the same level", () => {
  const { rate, samples } = readWav("crowd-loop.wav");
  const steps = samples.slice(1).map((value, index) => Math.abs(value - samples[index]));
  const usual = rmsOf(steps);
  assert.ok(Math.abs(samples[0] - samples.at(-1)) <= usual * 3);
  const window = rate / 2;
  const levels = [];
  for (let at = 0; at + window <= samples.length; at += window) levels.push(rmsOf(samples.slice(at, at + window)));
  const mean = levels.reduce((sum, value) => sum + value, 0) / levels.length;
  assert.ok(levels.every((value) => value > mean * 0.7 && value < mean * 1.35), `${levels.map((v) => v.toFixed(3))}`);
  near(levels[0] / levels.at(-1), 1, 0.35);
});

test("TD25: the texts of the speed, the replay, the labels and the sound setting exist in both languages", () => {
  const { match } = loadMobileModule("i18n/locales/match.ts");
  const { settings } = loadMobileModule("i18n/locales/settings.ts");
  for (const kind of labels.PLAY_LABELS) {
    assert.ok(match[`playLabel.${kind}`].vi && match[`playLabel.${kind}`].en, kind);
  }
  assert.equal(match["playLabel.curl"].vi, "Cứa lòng");
  assert.ok(match.goalReplay.vi && settings.sound.vi && settings.soundOn.en && settings.soundOff.en);
});
