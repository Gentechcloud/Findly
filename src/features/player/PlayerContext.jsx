import { readTrackMeta } from './id3';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

const PlayerCtx = createContext(null);
export const usePlayer = () => useContext(PlayerCtx);
// Список аудиофайлов текущего чата — ChatWindow кладёт его сюда, чтобы плеер играл «следующий трек»
export const ChatAudioCtx = createContext([]);

export const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)$/i;
export const isAudioFile = (m) => m?.message_type === 'file' && AUDIO_EXT.test(m.attachment_name || '');

// «Исполнитель - Название.mp3» → { artist, title }
export function trackFromMessage(m) {
  const base = (m.attachment_name || 'Трек').replace(AUDIO_EXT, '').replace(/_/g, ' ').trim();
  const parts = base.split(/\s[-–—]\s/);
  return parts.length > 1
    ? { id: m.id, url: m.attachment_url, artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() }
    : { id: m.id, url: m.attachment_url, artist: 'Неизвестный исполнитель', title: base };
}

// Цвет обложки из названия — у каждого трека свой градиент
export function coverColor(seed = '') {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 360;
  return h;
}

export function PlayerProvider({ children }) {
  const audioRef = useRef(null);
  if (!audioRef.current && typeof Audio !== 'undefined') { audioRef.current = new Audio(); audioRef.current.preload = 'metadata'; }
  const [queue, setQueue] = useState([]);
  const [index, setIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [view, setView] = useState('mini'); // mini — закреплённый, full — во весь экран, float — плавающий
  const [repeat, setRepeat] = useState(false);
  const [volume, setVolumeState] = useState(1);
  const base = queue[index] || null;
  const [meta, setMeta] = useState({}); // название, исполнитель и обложка из ID3-тегов файла
  const track = base ? { ...base, ...(meta[base.id] || {}) } : null;
  const stateRef = useRef({});
  stateRef.current = { queue, index, repeat };

  const startAt = useCallback((i, list) => {
    const a = audioRef.current; const q = list || stateRef.current.queue;
    if (!a || !q[i]) return;
    setIndex(i);
    a.src = q[i].url;
    a.play().catch(() => setPlaying(false));
  }, []);

  const next = useCallback(() => {
    const { queue: q, index: i } = stateRef.current;
    if (i < q.length - 1) startAt(i + 1);
    else { audioRef.current?.pause(); }
  }, [startAt]);
  const prev = useCallback(() => {
    const a = audioRef.current; const { index: i } = stateRef.current;
    if (a && a.currentTime > 3) { a.currentTime = 0; return; }
    if (i > 0) startAt(i - 1); else if (a) a.currentTime = 0;
  }, [startAt]);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return undefined;
    const on = {
      timeupdate: () => setTime(a.currentTime),
      loadedmetadata: () => setDuration(a.duration || 0),
      durationchange: () => setDuration(a.duration || 0),
      play: () => setPlaying(true),
      pause: () => setPlaying(false),
      ended: () => { if (stateRef.current.repeat) { a.currentTime = 0; a.play(); } else next(); },
    };
    Object.entries(on).forEach(([k, f]) => a.addEventListener(k, f));
    return () => Object.entries(on).forEach(([k, f]) => a.removeEventListener(k, f));
  }, [next]);

  // Нажатие на трек в чате: играем его, очередь — все аудио чата
  const play = useCallback((t, list = [t]) => {
    const a = audioRef.current;
    if (!a) return;
    const q = list.some((x) => x.id === t.id) ? list : [t, ...list];
    const i = q.findIndex((x) => x.id === t.id);
    if (stateRef.current.queue[stateRef.current.index]?.id === t.id) { a.paused ? a.play().catch(() => {}) : a.pause(); return; }
    setQueue(q); setView((v) => (v === 'full' ? v : v === 'float' ? v : 'mini'));
    startAt(i, q);
  }, [startAt]);

  const toggle = useCallback(() => { const a = audioRef.current; if (a?.src) (a.paused ? a.play().catch(() => {}) : a.pause()); }, []);
  const seek = useCallback((t) => { const a = audioRef.current; if (a) { a.currentTime = t; setTime(t); } }, []);
  const setVolume = useCallback((v) => { setVolumeState(v); if (audioRef.current) audioRef.current.volume = v; }, []);
  const close = useCallback(() => {
    const a = audioRef.current;
    if (a) { a.pause(); a.removeAttribute('src'); a.load(); }
    setQueue([]); setIndex(-1); setPlaying(false); setTime(0); setDuration(0); setView('mini');
  }, []);

  useEffect(() => {
    if (!base?.url || base.cover || meta[base.id]) return undefined;
    let dead = false;
    readTrackMeta(base.url).then((m) => {
      if (dead || !m) return;
      const upd = {};
      if (m.title) upd.title = m.title;
      if (m.artist) upd.artist = m.artist;
      if (m.cover) upd.cover = URL.createObjectURL(m.cover);
      setMeta((prev) => ({ ...prev, [base.id]: upd }));
    });
    return () => { dead = true; };
  }, [base?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Управление с экрана блокировки и наушников
  useEffect(() => {
    if (!track || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new window.MediaMetadata({ title: track.title, artist: track.artist, album: 'Findly', artwork: track.cover ? [{ src: track.cover, sizes: '512x512' }] : [] });
      navigator.mediaSession.setActionHandler('play', () => audioRef.current?.play());
      navigator.mediaSession.setActionHandler('pause', () => audioRef.current?.pause());
      navigator.mediaSession.setActionHandler('previoustrack', prev);
      navigator.mediaSession.setActionHandler('nexttrack', next);
      navigator.mediaSession.setActionHandler('seekto', (d) => seek(d.seekTime));
    } catch { /* не все браузеры умеют */ }
  }, [track, prev, next, seek]);

  const value = useMemo(() => ({
    track, queue, index, playing, time, duration, view, setView, repeat, setRepeat, volume, setVolume,
    play, toggle, next, prev, seek, close, playIndex: (i) => startAt(i),
  }), [track, queue, index, playing, time, duration, view, repeat, volume, setVolume, play, toggle, next, prev, seek, close, startAt]);

  return <PlayerCtx.Provider value={value}>{children}</PlayerCtx.Provider>;
}
