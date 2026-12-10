// Три быстрых нажатия подряд (за ~1 секунду) — для скрытого архива чатов
export function makeTripleTap(cb, ms = 1000) {
  let times = [];
  return () => {
    const now = Date.now();
    times = times.filter((t) => now - t < ms);
    times.push(now);
    if (times.length >= 3) { times = []; cb(); }
  };
}
