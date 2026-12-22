type Heard = 'silence' | 'speech' | 'end';

const START = 300; // мс голоса, чтобы не принять за речь стук или кашель
const PAUSE = 1200; // мс тишины после речи: человек договорил, а не вздохнул

/** Следит за громкостью микрофона (дБ, 0 самое громкое) и решает, когда человек договорил. */
export function speechEnd() {
  let floor: number | null = null;
  let voiced = 0;
  let quiet = 0;
  let speaking = false;

  return (db: number, ms: number): Heard => {
    // -160 микрофон отдаёт, пока ещё не готов: это не тишина комнаты.
    if (db > -100) {
      // Шум комнаты: вниз сразу, вверх медленно, чтобы речь не стала шумом.
      floor = floor === null ? Math.min(db, -30) : Math.min(db, floor + ms / 1000);
    }
    const loud = floor !== null && db > Math.min(Math.max(floor + 12, -45), -25);
    if (loud) {
      voiced += ms;
      quiet = 0;
    } else {
      quiet += ms;
      if (!speaking && quiet >= START) voiced = 0;
    }
    if (voiced >= START) speaking = true;
    if (!speaking) return 'silence';
    return quiet >= PAUSE ? 'end' : 'speech';
  };
}
