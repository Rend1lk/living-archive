import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';

import { useArchive } from './archive';
import { notify } from './dialogs';
import { useSpeech } from './queries';

type Value = {
  /** Что сейчас звучит: имя файла, 'speech' или null. */
  playing: string | null;
  playFile: (name: string) => void;
  speak: (text: string) => Promise<void>;
  stop: () => void;
};

const Context = createContext<Value | null>(null);

/** Один плеер на приложение, чтобы ответы и записи не звучали одновременно. */
export function SoundProvider({ children }: { children: ReactNode }) {
  const { api, archive, state } = useArchive();
  const { mutateAsync: synthesize } = useSpeech();
  const player = useAudioPlayer(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const turn = useRef(0);

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => {});
  }, []);

  useEffect(() => {
    const sub = player.addListener('playbackStatusUpdate', (s) => {
      if (s.didJustFinish) setPlaying(null);
    });
    return () => sub.remove();
  }, [player]);

  const stop = useCallback(() => {
    turn.current++;
    Speech.stop();
    player.pause();
    setPlaying(null);
  }, [player]);

  const play = useCallback((name: string, label: string) => {
    player.replace({ uri: api.media(name) });
    player.play();
    setPlaying(label);
  }, [api, player]);

  const playFile = useCallback((name: string) => {
    stop();
    play(name, name);
  }, [play, stop]);

  const speak = useCallback(async (text: string) => {
    stop();
    const id = turn.current;
    const done = () => {
      if (id === turn.current) setPlaying(null);
    };
    const systemVoice = () => {
      setPlaying('speech');
      Speech.speak(text, { language: 'ru-RU', rate: 0.95, onDone: done, onStopped: done, onError: done });
    };
    if (!state?.hasVoice) return systemVoice();
    try {
      const file = await synthesize({ archive, text });
      if (id === turn.current) play(file, 'speech');
    } catch (e) {
      if (id !== turn.current) return;
      notify(`${e instanceof Error ? e.message : ''} Читает голос телефона.`.trim());
      systemVoice();
    }
  }, [archive, play, state?.hasVoice, stop, synthesize]);

  return <Context.Provider value={{ playing, playFile, speak, stop }}>{children}</Context.Provider>;
}

export function useSound() {
  const value = useContext(Context);
  if (!value) throw new Error('Нет SoundProvider');
  return value;
}
