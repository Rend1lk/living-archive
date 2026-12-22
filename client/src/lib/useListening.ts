import { useEffect, useRef, useState } from 'react';

import { speechEnd } from './speechEnd';
import { setMicMode, useRecording } from './useRecording';

const TICK = 100;
const MAX_PHRASE = 40; // секунд
const RESTART = 20_000; // мс тишины: начинаем запись заново, чтобы не слать её на распознавание

/** Слушает, пока on. Каждую законченную фразу отдаёт в onPhrase, кнопку нажимать не нужно. */
export function useListening(on: boolean, onPhrase: (uri: string) => void, onDenied: () => void) {
  const { recording, start, stop, cancel, status } = useRecording(MAX_PHRASE, onPhrase, true);
  const [hearing, setHearing] = useState(false);
  const [round, setRound] = useState(0);
  // Микрофон включается не мгновенно, поэтому команды идут строго по очереди.
  const queue = useRef(Promise.resolve());
  const latest = useRef({ start, stop, cancel, status, onDenied });
  useEffect(() => {
    latest.current = { start, stop, cancel, status, onDenied };
  });

  // Режим записи держим весь звонок: переключение на каждой реплике дёргает звук и видео на iPhone.
  useEffect(() => {
    const mode = (value: boolean) => {
      queue.current = queue.current.then(() => setMicMode(value)).catch(() => {});
    };
    mode(true);
    return () => mode(false);
  }, []);

  useEffect(() => {
    if (!on) return;
    let wanted = true;
    const next = (run: () => Promise<void>) => {
      queue.current = queue.current.then(run);
    };
    next(async () => {
      if (wanted && !(await latest.current.start()) && wanted) latest.current.onDenied();
    });
    return () => {
      wanted = false;
      next(() => latest.current.cancel());
    };
  }, [on, round]);

  useEffect(() => {
    if (!recording) return;
    const listen = speechEnd();
    const began = Date.now();
    let last = began;
    const timer = setInterval(() => {
      const now = Date.now();
      const heard = listen(latest.current.status().metering ?? -160, now - last);
      last = now;
      setHearing(heard === 'speech');
      if (heard === 'end') {
        clearInterval(timer);
        latest.current.stop();
      } else if (heard === 'silence' && now - began > RESTART) {
        clearInterval(timer);
        setRound((n) => n + 1);
      }
    }, TICK);
    return () => {
      clearInterval(timer);
      setHearing(false);
    };
  }, [recording]);

  return { hearing };
}
