import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Typography, IconButton, Slider } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import ZoomInRoundedIcon from '@mui/icons-material/ZoomInRounded';
import MusicNoteRoundedIcon from '@mui/icons-material/MusicNoteRounded';
import { formatTime, visibleAt } from './fEditRender';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const MIN_LEN = 0.3;
const OP_COLORS = { text: '#0A84FF', emoji: '#FF9F0A', hide: '#BF5AF2' };

// Таймлайн как в видеоредакторах: дорожки видео, звука видео, музыки и по строке на каждый текст/эмодзи/скрытие.
// Любой элемент можно двигать и растягивать — он показывается ровно в своём отрезке.
export default function Timeline({ duration, trim, onTrim, time, onSeek, ops, selected, onSelect, onOpChange, peaks, music, onMusicChange, onMusicRemove, maxSeconds }) {
  const wrapRef = useRef(null);
  const innerRef = useRef(null);
  const dragRef = useRef(null);
  const [width, setWidth] = useState(320);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el); setWidth(el.getBoundingClientRect().width || 320);
    return () => ro.disconnect();
  }, []);

  const pps = Math.max(8, ((width - 24) / Math.max(duration, 1)) * zoom);
  const total = duration * pps;
  const timed = ops.filter((o) => o.t0 != null);
  const step = pps > 90 ? 1 : pps > 40 ? 2 : pps > 18 ? 5 : 10;
  const ticks = useMemo(() => Array.from({ length: Math.floor(duration / step) + 1 }, (_, i) => i * step), [duration, step]);

  const tAt = (clientX) => (clientX - innerRef.current.getBoundingClientRect().left) / pps;
  const begin = (e, kind, id, orig) => {
    e.stopPropagation();
    dragRef.current = { kind, id, orig, t: tAt(e.clientX) };
    wrapRef.current.setPointerCapture?.(e.pointerId);
  };
  const scrubStart = (e) => { dragRef.current = { kind: 'seek' }; wrapRef.current.setPointerCapture?.(e.pointerId); onSeek(clamp(tAt(e.clientX), 0, duration)); };

  function move(e) {
    const d = dragRef.current; if (!d) return;
    const t = tAt(e.clientX);
    if (d.kind === 'seek') { onSeek(clamp(t, 0, duration)); return; }
    const dt = t - d.t;
    if (d.kind === 'trim-a') {
      let a = clamp(t, 0, trim[1] - MIN_LEN);
      if (maxSeconds && trim[1] - a > maxSeconds) a = trim[1] - maxSeconds;
      onTrim([a, trim[1]], 'a');
    } else if (d.kind === 'trim-b') {
      let b = clamp(t, trim[0] + MIN_LEN, duration);
      if (maxSeconds && b - trim[0] > maxSeconds) b = trim[0] + maxSeconds;
      onTrim([trim[0], b], 'b');
    } else if (d.kind === 'op-move') {
      const len = d.orig.t1 - d.orig.t0; const t0 = clamp(d.orig.t0 + dt, 0, duration - len);
      onOpChange(d.id, { t0, t1: t0 + len });
    } else if (d.kind === 'op-l') onOpChange(d.id, { t0: clamp(d.orig.t0 + dt, 0, d.orig.t1 - MIN_LEN) });
    else if (d.kind === 'op-r') onOpChange(d.id, { t1: clamp(d.orig.t1 + dt, d.orig.t0 + MIN_LEN, duration) });
    else if (d.kind === 'music') onMusicChange({ at: clamp(d.orig.at + dt, 0, duration) });
  }
  const up = () => { dragRef.current = null; };

  const wave = peaks ? `M0 0${peaks.map((p, i) => `M${i} ${12 - p * 11}V${12 + p * 11}`).join('')}` : null;
  const labelOf = (o) => (o.type === 'emoji' ? o.char : o.type === 'text' ? o.text || 'Текст' : 'Скрыть');
  const handle = { position: 'absolute', top: 0, bottom: 0, width: 12, cursor: 'ew-resize', touchAction: 'none', zIndex: 2 };

  return (
    <Box data-testid="timeline" sx={{ px: 1, pb: 0.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 0.5 }}>
        <Typography sx={{ fontSize: 11.5, opacity: 0.7, flex: 1 }}>{formatTime(trim[0])} — {formatTime(trim[1])} · итог {formatTime(trim[1] - trim[0])}{maxSeconds ? ` (макс. ${maxSeconds} с)` : ''}</Typography>
        <ZoomInRoundedIcon sx={{ fontSize: 16, opacity: 0.6 }} />
        <Slider size="small" min={1} max={8} step={0.5} value={zoom} onChange={(_, v) => setZoom(v)} aria-label="Масштаб таймлайна" sx={{ width: 90, color: '#fff' }} />
      </Box>
      <Box ref={wrapRef} onPointerMove={move} onPointerUp={up} onPointerCancel={up} sx={{ overflowX: 'auto', overflowY: 'hidden', touchAction: 'pan-x', maxHeight: 190, borderRadius: '10px', bgcolor: 'rgba(255,255,255,0.05)' }}>
        <Box ref={innerRef} sx={{ position: 'relative', width: total + 24, minWidth: '100%', pb: 0.5, pl: '12px' }}>
          <Box sx={{ position: 'relative', width: total }}>
            {/* линейка */}
            <Box onPointerDown={scrubStart} sx={{ position: 'relative', height: 18, cursor: 'pointer', touchAction: 'none' }}>
              {ticks.map((t) => <Typography key={t} sx={{ position: 'absolute', left: t * pps, fontSize: 9.5, opacity: 0.55, transform: 'translateX(-50%)', top: 2, userSelect: 'none' }}>{formatTime(t)}</Typography>)}
            </Box>
            {/* видео */}
            <Box onPointerDown={scrubStart} data-testid="track-video" sx={{ position: 'relative', height: 30, borderRadius: '6px', bgcolor: 'rgba(255,255,255,0.08)', touchAction: 'none' }}>
              <Box sx={{ position: 'absolute', left: trim[0] * pps, width: (trim[1] - trim[0]) * pps, top: 0, bottom: 0, bgcolor: 'rgba(10,132,255,0.55)', border: '2px solid #fff', borderRadius: '6px' }}>
                <Typography sx={{ fontSize: 10.5, px: 1, lineHeight: '26px', userSelect: 'none' }} noWrap>Видео</Typography>
                <Box data-testid="trim-a" onPointerDown={(e) => begin(e, 'trim-a')} sx={{ ...handle, left: -10, bgcolor: '#fff', borderRadius: '6px 0 0 6px' }} />
                <Box data-testid="trim-b" onPointerDown={(e) => begin(e, 'trim-b')} sx={{ ...handle, right: -10, bgcolor: '#fff', borderRadius: '0 6px 6px 0' }} />
              </Box>
            </Box>
            {/* звук видео */}
            <Box onPointerDown={scrubStart} data-testid="track-audio" sx={{ position: 'relative', height: 24, mt: 0.5, borderRadius: '6px', bgcolor: 'rgba(48,209,88,0.12)', touchAction: 'none', overflow: 'hidden' }}>
              {wave ? (
                <svg viewBox={`0 0 ${peaks.length} 24`} preserveAspectRatio="none" width={total} height="24" style={{ display: 'block' }}>
                  <path d={wave} stroke="#30D158" strokeWidth="0.7" fill="none" />
                </svg>
              ) : <Box sx={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 2, bgcolor: '#30D158', opacity: 0.6 }} />}
              <Typography sx={{ position: 'absolute', left: 6, top: 3, fontSize: 10, opacity: 0.75, userSelect: 'none' }}>Звук видео</Typography>
            </Box>
            {/* музыка */}
            {music && (
              <Box data-testid="track-music" sx={{ position: 'relative', height: 24, mt: 0.5 }}>
                <Box onPointerDown={(e) => begin(e, 'music', null, { at: music.at })} sx={{ position: 'absolute', left: music.at * pps, width: Math.min(music.duration, duration - music.at) * pps, top: 0, bottom: 0, borderRadius: '6px', bgcolor: 'rgba(255,159,10,0.5)', border: '1px solid #FF9F0A', display: 'flex', alignItems: 'center', gap: 0.5, px: 0.75, cursor: 'grab', touchAction: 'none' }}>
                  <MusicNoteRoundedIcon sx={{ fontSize: 14 }} /><Typography noWrap sx={{ fontSize: 10.5, flex: 1 }}>{music.name}</Typography>
                  <IconButton size="small" aria-label="Убрать музыку" onPointerDown={(e) => e.stopPropagation()} onClick={onMusicRemove} sx={{ color: '#fff', p: 0.25 }}><CloseRoundedIcon sx={{ fontSize: 14 }} /></IconButton>
                </Box>
              </Box>
            )}
            {/* текст, эмодзи, скрытие — каждый в своей строке и на своём отрезке */}
            {timed.map((o) => (
              <Box key={o.id} sx={{ position: 'relative', height: 24, mt: 0.5 }}>
                <Box
                  data-testid="op-bar" aria-pressed={selected === o.id}
                  onPointerDown={(e) => { onSelect(o.id); begin(e, 'op-move', o.id, { t0: o.t0, t1: o.t1 }); }}
                  sx={{ position: 'absolute', left: o.t0 * pps, width: Math.max(14, (o.t1 - o.t0) * pps), top: 0, bottom: 0, borderRadius: '6px', bgcolor: OP_COLORS[o.type], opacity: visibleAt(o, time) ? 1 : 0.7, border: selected === o.id ? '2px solid #fff' : '1px solid rgba(255,255,255,0.3)', display: 'flex', alignItems: 'center', px: 1.25, cursor: 'grab', touchAction: 'none' }}
                >
                  <Typography noWrap sx={{ fontSize: 11, fontWeight: 600, userSelect: 'none' }}>{labelOf(o)}</Typography>
                  <Box onPointerDown={(e) => { onSelect(o.id); begin(e, 'op-l', o.id, { t0: o.t0, t1: o.t1 }); }} sx={{ ...handle, left: 0, width: 9 }} data-testid="op-left" />
                  <Box onPointerDown={(e) => { onSelect(o.id); begin(e, 'op-r', o.id, { t0: o.t0, t1: o.t1 }); }} sx={{ ...handle, right: 0, width: 9 }} data-testid="op-right" />
                </Box>
              </Box>
            ))}
            {/* указатель времени */}
            <Box sx={{ position: 'absolute', left: clamp(time, 0, duration) * pps - 1, top: 14, bottom: 0, width: 2, bgcolor: '#fff', pointerEvents: 'none', boxShadow: '0 0 6px rgba(0,0,0,0.6)' }} />
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
