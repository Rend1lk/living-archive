import {
  RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState,
} from 'expo-audio';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { notifyError } from './dialogs';
import { useSound } from './sound';

// Речи хватает моно: файл вдвое меньше.
const OPTIONS = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 96000, isMeteringEnabled: true };

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export const setMicMode = (on: boolean) => setAudioModeAsync({ playsInSilentMode: true, allowsRecording: on });

/** Запись до maxSeconds. Уход с экрана отменяет её. ownMode: режим звука переключает тот, кто вызвал. */
export function useRecording(maxSeconds: number, onDone: (uri: string) => void, ownMode = false) {
  const recorder = useAudioRecorder(OPTIONS);
  const { durationMillis } = useAudioRecorderState(recorder, 500);
  const { stop: stopSound } = useSound();
  const [recording, setRecording] = useState(false);
  const active = useRef(false);
  const wanted = useRef(false);

  const finish = useCallback(async (keep: boolean) => {
    wanted.current = false;
    if (!active.current) return;
    active.current = false;
    setRecording(false);
    try {
      try {
        await recorder.stop();
      } finally {
        // Иначе iPhone продолжит играть звук в разговорный динамик.
        if (!ownMode) await setMicMode(false);
      }
      if (keep && recorder.uri) onDone(recorder.uri);
    } catch (e) {
      if (keep) notifyError(e);
    }
  }, [onDone, ownMode, recorder]);

  /** false, если микрофон не включился. Причину человек уже увидел. */
  const start = useCallback(async () => {
    if (wanted.current) return true;
    wanted.current = true;
    stopSound();
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted) throw new Error('Нет доступа к микрофону. Разрешите его в настройках или напишите текстом.');
      if (!ownMode) await setMicMode(true);
      await recorder.prepareToRecordAsync();
      if (!wanted.current) return true; // пока спрашивали разрешение, ушли с экрана
      recorder.record();
      active.current = true;
      setRecording(true);
      return true;
    } catch (e) {
      wanted.current = false;
      notifyError(e);
      return false;
    }
  }, [ownMode, recorder, stopSound]);

  const finishRef = useRef(finish);
  useEffect(() => {
    finishRef.current = finish;
  }, [finish]);
  useFocusEffect(useCallback(() => () => void finishRef.current(false), []));

  const seconds = recording ? Math.floor(durationMillis / 1000) : 0;
  useEffect(() => {
    if (seconds >= maxSeconds) finishRef.current(true);
  }, [maxSeconds, seconds]);

  return { recording, seconds, start, stop: () => finish(true), cancel: () => finish(false), status: () => recorder.getStatus() };
}
