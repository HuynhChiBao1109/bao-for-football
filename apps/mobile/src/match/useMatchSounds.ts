/**
 * Plays the sounds of the live match (logic.md 21.4 TD21–TD25) with expo-audio:
 * one player a sound, so a sound that comes again starts again and never lies
 * over itself. What is heard and when is decided in matchSounds.ts.
 *
 * Sound is never allowed to break the match: every call into the audio module
 * is guarded.
 */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useRef } from 'react';
import type { FrameProgress } from '@/hooks/useMatchMotion';
import { useSoundSetting } from '@/lib/soundSetting';
import type { MatchSnapshot } from '@/types';
import {
  createMatchSoundtrack,
  followCrowdLevel,
  getCrowdLevel,
  MATCH_SOUNDS,
  SOUND_RULES,
  type MatchSoundId,
} from './matchSounds';

const SOURCES: Record<MatchSoundId, number> = {
  kickoff: require('../../assets/sounds/whistle-kickoff.wav'),
  stoppage: require('../../assets/sounds/whistle-stoppage.wav'),
  restart: require('../../assets/sounds/whistle-restart.wav'),
  kickSoft: require('../../assets/sounds/kick-soft.wav'),
  kickFirm: require('../../assets/sounds/kick-firm.wav'),
  kickHard: require('../../assets/sounds/kick-hard.wav'),
  gasp: require('../../assets/sounds/gasp.wav'),
  cheer: require('../../assets/sounds/cheer.wav'),
  skill: require('../../assets/sounds/skill-charge.wav'),
};
const CROWD_SOURCE: number = require('../../assets/sounds/crowd-loop.wav');

/** The crowd's volume is set this often (ms), and not for a smaller change than this: each set is a native call. */
const CROWD_STEP_MS = 120;
const CROWD_STEP_LEVEL = 0.02;

type Players = Partial<Record<MatchSoundId | 'crowd', AudioPlayer>>;

function guarded(call: () => void) {
  try {
    call();
  } catch {
    // No audio on this device or build, or a player already released: the match goes on silently.
  }
}

/**
 * Loads the sounds while the match screen is open. Returns the function to
 * call for every drawn frame of the live match (useMatchMotion's `onProgress`).
 * `playing` is false while the match is stopped or over: the crowd falls silent.
 */
export function useMatchSounds({ playing, ownSide }: { playing: boolean; ownSide: 'home' | 'away' | null }) {
  const enabled = useSoundSetting() === 'on';
  const playersRef = useRef<Players>({});
  const trackRef = useRef<ReturnType<typeof createMatchSoundtrack> | null>(null);
  const crowdRef = useRef({ level: 0, set: 0, at: 0 });
  const stateRef = useRef({ enabled, ownSide });
  useEffect(() => {
    stateRef.current = { enabled, ownSide };
  }, [enabled, ownSide]);

  useEffect(() => {
    const players: Players = {};
    guarded(() => {
      // TD25: a phone on silent stays silent, and the player's own music goes on.
      setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => undefined);
      for (const sound of MATCH_SOUNDS) players[sound] = createAudioPlayer(SOURCES[sound]);
      const crowd = createAudioPlayer(CROWD_SOURCE);
      crowd.loop = true;
      crowd.volume = 0;
      players.crowd = crowd;
    });
    playersRef.current = players;

    return () => {
      playersRef.current = {};
      for (const player of Object.values(players)) guarded(() => player?.remove());
    };
  }, []);

  const crowdOn = enabled && playing;
  useEffect(() => {
    const crowd = playersRef.current.crowd;
    if (!crowd || !crowdOn) return undefined;
    crowdRef.current = { level: 0, set: 0, at: performance.now() };
    guarded(() => {
      crowd.volume = 0;
      crowd.play();
    });
    return () => guarded(() => crowd.pause());
  }, [crowdOn]);

  useEffect(() => {
    if (enabled) return;
    for (const player of Object.values(playersRef.current)) guarded(() => player?.pause());
  }, [enabled]);

  return useCallback((snapshot: MatchSnapshot, progress: FrameProgress) => {
    const now = performance.now();
    trackRef.current ??= createMatchSoundtrack();
    // Followed when the sound is off too: turned on again, the match does not catch up on old sounds.
    const plays = trackRef.current(snapshot, progress, now, stateRef.current.ownSide);
    if (!stateRef.current.enabled) return;
    for (const { sound, volume } of plays) {
      guarded(() => {
        const player = playersRef.current[sound];
        if (!player) return;
        player.volume = volume;
        // Rewind, then play: a player that has finished stays at its end.
        Promise.resolve(player.seekTo(0)).catch(() => undefined);
        player.play();
      });
    }

    const crowd = crowdRef.current;
    if (now - crowd.at < CROWD_STEP_MS) return;
    crowd.level = followCrowdLevel(crowd.level, getCrowdLevel(snapshot, progress.ballAt), now - crowd.at);
    crowd.at = now;
    if (Math.abs(crowd.level - crowd.set) < CROWD_STEP_LEVEL) return;
    crowd.set = crowd.level;
    guarded(() => {
      const player = playersRef.current.crowd;
      if (player) player.volume = Math.min(SOUND_RULES.crowd.box, Math.max(0, crowd.level));
    });
  }, []);
}
