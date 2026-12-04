import { useCallback, useEffect, useRef, useState } from "react";

/**
 * A small local music player: plays audio files picked from the device
 * (USB stick or phone storage on an Android head unit). It registers with the
 * Media Session API so the head unit's own media buttons and lock screen can
 * drive it too.
 *
 * A web page can only control its own sound. It can't pause Spotify, change
 * the head unit's system volume or switch the radio tuner; those stay in the
 * head unit's own apps.
 */

export interface Track {
  name: string;
  url: string;
}

export interface MediaState {
  tracks: Track[];
  index: number;
  playing: boolean;
  /** 0..1, this player's own volume, not the system volume. */
  volume: number;
  muted: boolean;
  position: number;
  duration: number;
}

export function nextIndex(i: number, len: number, step: 1 | -1): number {
  if (len === 0) return 0;
  return (i + step + len) % len;
}

export function stepVolume(v: number, step: number): number {
  return Math.round(Math.min(1, Math.max(0, v + step)) * 100) / 100;
}

export function trackTitle(fileName: string): string {
  return fileName.replace(/\.[a-z0-9]{2,4}$/i, "").replace(/[_]+/g, " ").trim() || fileName;
}

export function useMediaPlayer() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [state, setState] = useState<MediaState>({
    tracks: [],
    index: 0,
    playing: false,
    volume: 0.7,
    muted: false,
    position: 0,
    duration: 0,
  });
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const a = new Audio();
    audio.current = a;
    a.volume = 0.7;
    const sync = () =>
      setState((s) => ({ ...s, playing: !a.paused, position: a.currentTime || 0, duration: Number.isFinite(a.duration) ? a.duration : 0 }));
    const ended = () => {
      const s = stateRef.current;
      if (s.tracks.length > 1) load(nextIndex(s.index, s.tracks.length, 1), true);
      else sync();
    };
    a.addEventListener("timeupdate", sync);
    a.addEventListener("play", sync);
    a.addEventListener("pause", sync);
    a.addEventListener("loadedmetadata", sync);
    a.addEventListener("ended", ended);
    return () => {
      a.pause();
      a.removeAttribute("src");
      a.removeEventListener("timeupdate", sync);
      a.removeEventListener("play", sync);
      a.removeEventListener("pause", sync);
      a.removeEventListener("loadedmetadata", sync);
      a.removeEventListener("ended", ended);
      stateRef.current.tracks.forEach((t) => URL.revokeObjectURL(t.url));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = useCallback((index: number, autoplay: boolean) => {
    const a = audio.current;
    const t = stateRef.current.tracks[index];
    if (!a || !t) return;
    a.src = t.url;
    setState((s) => ({ ...s, index, position: 0, duration: 0 }));
    if ("mediaSession" in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: trackTitle(t.name), artist: "Edge head unit" });
    }
    if (autoplay) a.play().catch(() => {});
  }, []);

  const addFiles = useCallback(
    (files: FileList | File[]) => {
      const list = Array.from(files).filter((f) => f.type.startsWith("audio/") || /\.(mp3|m4a|aac|flac|ogg|wav|opus)$/i.test(f.name));
      if (!list.length) return;
      const added = list.map((f) => ({ name: f.name, url: URL.createObjectURL(f) }));
      const wasEmpty = stateRef.current.tracks.length === 0;
      const tracks = [...stateRef.current.tracks, ...added];
      stateRef.current = { ...stateRef.current, tracks };
      setState((s) => ({ ...s, tracks }));
      if (wasEmpty) load(0, false);
    },
    [load],
  );

  const playPause = useCallback(() => {
    const a = audio.current;
    if (!a || !stateRef.current.tracks.length) return;
    if (a.paused) a.play().catch(() => {});
    else a.pause();
  }, []);

  const skip = useCallback(
    (step: 1 | -1) => {
      const s = stateRef.current;
      if (!s.tracks.length) return;
      // "Previous" restarts the song if we're more than 3 s in, like most players.
      if (step === -1 && audio.current && audio.current.currentTime > 3) {
        audio.current.currentTime = 0;
        return;
      }
      load(nextIndex(s.index, s.tracks.length, step), s.playing);
    },
    [load],
  );

  const setVolume = useCallback((v: number) => {
    if (audio.current) audio.current.volume = v;
    setState((s) => ({ ...s, volume: v }));
  }, []);

  const changeVolume = useCallback((step: number) => setVolume(stepVolume(stateRef.current.volume, step)), [setVolume]);

  const toggleMute = useCallback(() => {
    const muted = !stateRef.current.muted;
    if (audio.current) audio.current.muted = muted;
    setState((s) => ({ ...s, muted }));
  }, []);

  const seek = useCallback((sec: number) => {
    if (audio.current) audio.current.currentTime = sec;
  }, []);

  return { state, addFiles, playPause, skip, setVolume, changeVolume, toggleMute, seek, select: (i: number) => load(i, true) };
}

export type MediaPlayer = ReturnType<typeof useMediaPlayer>;
