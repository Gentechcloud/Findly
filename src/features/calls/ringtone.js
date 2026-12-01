// Рингтон: сначала ищем свой файл public/ringtone.mp3 (или ringtone.ogg), если его нет — стандартный ringtone.wav.
// Сигнал «вызываем» у звонящего — public/ringback.wav.
const BASE = import.meta.env.BASE_URL || '/';
let current = null;

function playLoop(candidates, volume) {
  stopRingtone();
  let i = 0;
  const a = new Audio();
  a.loop = true; a.volume = volume;
  const tryNext = () => {
    if (i >= candidates.length) return;
    a.src = BASE + candidates[i++];
    a.play().catch(() => {});
  };
  a.onerror = tryNext;
  current = a;
  tryNext();
}

export const startRingtone = () => {
  playLoop(['ringtone.mp3', 'ringtone.ogg', 'ringtone.wav'], 1);
  try { navigator.vibrate?.([500, 400, 500, 1200]); } catch { /* нет вибрации */ }
};
export const startRingback = () => playLoop(['ringback.wav'], 0.6);
export function stopRingtone() {
  if (current) { current.pause(); current.removeAttribute('src'); current.load(); current = null; }
  try { navigator.vibrate?.(0); } catch { /* нет вибрации */ }
}
