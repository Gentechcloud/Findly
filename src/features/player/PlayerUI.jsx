import { useEffect, useRef, useState } from 'react';
import { Box, Typography, IconButton, ButtonBase, Slider, Dialog, useMediaQuery } from '@mui/material';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import PauseRoundedIcon from '@mui/icons-material/PauseRounded';
import SkipNextRoundedIcon from '@mui/icons-material/SkipNextRounded';
import SkipPreviousRoundedIcon from '@mui/icons-material/SkipPreviousRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded';
import PictureInPictureAltRoundedIcon from '@mui/icons-material/PictureInPictureAltRounded';
import RepeatRoundedIcon from '@mui/icons-material/RepeatRounded';
import QueueMusicRoundedIcon from '@mui/icons-material/QueueMusicRounded';
import MusicNoteRoundedIcon from '@mui/icons-material/MusicNoteRounded';
import VolumeUpRoundedIcon from '@mui/icons-material/VolumeUpRounded';
import PushPinRoundedIcon from '@mui/icons-material/PushPinRounded';
import OpenInFullRoundedIcon from '@mui/icons-material/OpenInFullRounded';
import { useBackHandler } from '../../native';
import { usePlayer, coverColor } from './PlayerContext';

const fmt = (s) => { const t = Math.max(0, Math.floor(s || 0)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

function Cover({ track, size, radius = 12, playing, sx }) {
  const h = coverColor(track?.title || '');
  return (
    <Box
      data-has-cover={track?.cover ? 'yes' : 'no'}
      sx={{
        width: size, height: size, flexShrink: 0, borderRadius: `${radius}px`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.92)',
        background: track?.cover ? `center / cover no-repeat url("${track.cover}")` : `linear-gradient(135deg, hsl(${h} 75% 62%), hsl(${(h + 50) % 360} 70% 42%))`,
        boxShadow: size > 100 ? `0 24px 50px hsl(${h} 70% 40% / 0.55)` : 'none',
        transition: 'transform .45s cubic-bezier(.2,.8,.2,1), box-shadow .45s', transform: size > 100 ? `scale(${playing ? 1 : 0.86})` : 'none', ...sx,
      }}
    >
      {!track?.cover && <MusicNoteRoundedIcon sx={{ fontSize: size * 0.45 }} />}
    </Box>
  );
}

// Закреплённый мини-плеер: виден на всех вкладках, как в Telegram
export function PlayerBar() {
  const p = usePlayer();
  if (!p?.track || p.view !== 'mini') return null;
  const pct = p.duration ? (p.time / p.duration) * 100 : 0;
  return (
    <Box
      data-testid="mini-player"
      sx={(t) => ({ position: 'relative', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 1, px: 1.25, height: 54, bgcolor: t.m3.glass?.bar || t.m3.surface2, backdropFilter: t.m3.glass?.blur, WebkitBackdropFilter: t.m3.glass?.blur, borderBottom: '1px solid', borderColor: 'divider', pt: 0 })}
    >
      <ButtonBase onClick={() => p.setView('full')} aria-label="Открыть плеер" sx={{ flex: 1, minWidth: 0, justifyContent: 'flex-start', gap: 1.25, textAlign: 'left', borderRadius: '12px' }}>
        <Cover track={p.track} size={38} radius={9} />
        <Box sx={{ minWidth: 0 }}>
          <Typography noWrap sx={{ fontSize: 14.5, fontWeight: 600, lineHeight: 1.2 }}>{p.track.title}</Typography>
          <Typography noWrap sx={{ fontSize: 12.5, color: 'text.secondary', lineHeight: 1.2 }}>{p.track.artist}</Typography>
        </Box>
      </ButtonBase>
      <IconButton aria-label={p.playing ? 'Пауза' : 'Играть'} onClick={p.toggle}>{p.playing ? <PauseRoundedIcon /> : <PlayArrowRoundedIcon />}</IconButton>
      <IconButton aria-label="Следующий трек" onClick={p.next} sx={{ display: { xs: 'none', sm: 'inline-flex' } }}><SkipNextRoundedIcon /></IconButton>
      <IconButton aria-label="Плавающий плеер" onClick={() => p.setView('float')} size="small"><PictureInPictureAltRoundedIcon fontSize="small" /></IconButton>
      <IconButton aria-label="Закрыть плеер" onClick={p.close} size="small"><CloseRoundedIcon fontSize="small" /></IconButton>
      <Box sx={{ position: 'absolute', left: 0, bottom: 0, height: 2, width: `${pct}%`, bgcolor: 'primary.main', transition: 'width .25s linear' }} />
    </Box>
  );
}

// Плавающий плеер: маленькая карточка, которую можно таскать по экрану (как «картинка в картинке»)
export function FloatPlayer() {
  const p = usePlayer();
  const [pos, setPos] = useState(null); // { x, y } — левый верхний угол
  const drag = useRef(null);
  const boxRef = useRef(null);
  const W = 252; const H = 72;

  useEffect(() => { if (p?.view === 'float' && !pos) setPos({ x: window.innerWidth - W - 12, y: window.innerHeight - H - 96 }); }, [p?.view, pos]);
  if (!p?.track || p.view !== 'float' || !pos) return null;

  const clamp = (x, y) => ({ x: Math.min(window.innerWidth - W - 6, Math.max(6, x)), y: Math.min(window.innerHeight - H - 6, Math.max(6, y)) });
  const down = (e) => { drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y }; e.currentTarget.setPointerCapture?.(e.pointerId); };
  const move = (e) => { if (drag.current) setPos(clamp(e.clientX - drag.current.dx, e.clientY - drag.current.dy)); };
  const up = () => {
    drag.current = null;
    // прилипаем к ближайшему краю по горизонтали
    setPos((q) => clamp(q.x + W / 2 < window.innerWidth / 2 ? 12 : window.innerWidth - W - 12, q.y));
  };
  const pct = p.duration ? (p.time / p.duration) * 100 : 0;

  return (
    <Box
      ref={boxRef} data-testid="float-player"
      sx={(t) => ({
        position: 'fixed', left: pos.x, top: pos.y, width: W, height: H, zIndex: 1500, borderRadius: '22px', overflow: 'hidden',
        bgcolor: t.m3.glass?.strong || t.m3.surface3, backdropFilter: 'blur(24px) saturate(180%)', WebkitBackdropFilter: 'blur(24px) saturate(180%)',
        border: '1px solid', borderColor: t.m3.glass?.border || 'divider', boxShadow: '0 12px 36px rgba(0,0,0,0.35)', transition: drag.current ? 'none' : 'left .25s ease',
      })}
    >
      <Box onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} sx={{ display: 'flex', alignItems: 'center', gap: 1, p: 1, height: '100%', touchAction: 'none', cursor: 'grab', userSelect: 'none' }}>
        <Cover track={p.track} size={48} radius={14} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography noWrap sx={{ fontSize: 13.5, fontWeight: 600, lineHeight: 1.2 }}>{p.track.title}</Typography>
          <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary' }}>{p.track.artist}</Typography>
        </Box>
        <IconButton size="small" aria-label={p.playing ? 'Пауза' : 'Играть'} onPointerDown={(e) => e.stopPropagation()} onClick={p.toggle}>{p.playing ? <PauseRoundedIcon /> : <PlayArrowRoundedIcon />}</IconButton>
      </Box>
      <Box sx={{ position: 'absolute', top: 2, right: 4, display: 'flex' }} onPointerDown={(e) => e.stopPropagation()}>
        <IconButton size="small" aria-label="Развернуть" onClick={() => p.setView('full')} sx={{ p: 0.25 }}><OpenInFullRoundedIcon sx={{ fontSize: 14 }} /></IconButton>
        <IconButton size="small" aria-label="Закрепить" onClick={() => p.setView('mini')} sx={{ p: 0.25 }}><PushPinRoundedIcon sx={{ fontSize: 14 }} /></IconButton>
        <IconButton size="small" aria-label="Закрыть плеер" onClick={p.close} sx={{ p: 0.25 }}><CloseRoundedIcon sx={{ fontSize: 14 }} /></IconButton>
      </Box>
      <Box sx={{ position: 'absolute', left: 0, bottom: 0, height: 2.5, width: `${pct}%`, bgcolor: 'primary.main' }} />
    </Box>
  );
}

// Полноэкранный плеер в духе Apple Music
export function FullPlayer() {
  const p = usePlayer();
  const isDesktop = useMediaQuery('(min-width:900px)');
  const [showQueue, setShowQueue] = useState(false);
  const open = !!p?.track && p.view === 'full';
  useBackHandler(open, () => p.setView('mini'));
  if (!p?.track) return null;
  const h = coverColor(p.track.title);

  return (
    <Dialog
      open={open} onClose={() => p.setView('mini')} fullScreen={!isDesktop} fullWidth maxWidth="xs"
      slotProps={{ paper: { sx: { backgroundImage: `linear-gradient(180deg, hsl(${h} 60% 32%), hsl(${(h + 40) % 360} 55% 12%))`, color: '#fff', borderRadius: isDesktop ? '28px' : 0, backdropFilter: 'none', border: 'none', height: isDesktop ? 720 : '100%' } } }}
      aria-label="Плеер"
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', px: 3, pt: 'calc(env(safe-area-inset-top, 0px) + 8px)', pb: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}>
        <Box sx={{ display: 'flex', alignItems: 'center' }}>
          <IconButton aria-label="Свернуть" onClick={() => p.setView('mini')} sx={{ color: '#fff' }}><KeyboardArrowDownRoundedIcon fontSize="large" /></IconButton>
          <Box sx={{ flex: 1 }} />
          <IconButton aria-label="Плавающий плеер" onClick={() => p.setView('float')} sx={{ color: '#fff' }}><PictureInPictureAltRoundedIcon /></IconButton>
          <IconButton aria-label="Закрыть плеер" onClick={p.close} sx={{ color: '#fff' }}><CloseRoundedIcon /></IconButton>
        </Box>

        {showQueue ? (
          <Box sx={{ flex: 1, overflowY: 'auto', mt: 1 }}>
            <Typography sx={{ fontWeight: 700, mb: 1 }}>Далее</Typography>
            {p.queue.map((t, i) => (
              <ButtonBase key={t.id} onClick={() => p.playIndex(i)} sx={{ display: 'flex', width: '100%', justifyContent: 'flex-start', gap: 1.5, p: 1, borderRadius: '12px', textAlign: 'left', bgcolor: i === p.index ? 'rgba(255,255,255,0.14)' : 'transparent' }}>
                <Cover track={t} size={42} radius={10} />
                <Box sx={{ minWidth: 0 }}><Typography noWrap sx={{ fontWeight: 600 }}>{t.title}</Typography><Typography noWrap sx={{ fontSize: 13, opacity: 0.7 }}>{t.artist}</Typography></Box>
              </ButtonBase>
            ))}
          </Box>
        ) : (
          <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 0 }}>
            <Cover track={p.track} size={Math.min(320, isDesktop ? 300 : 280)} radius={26} playing={p.playing} />
          </Box>
        )}

        <Box sx={{ mt: 2 }}>
          <Typography noWrap sx={{ fontSize: 22, fontWeight: 700 }}>{p.track.title}</Typography>
          <Typography noWrap sx={{ fontSize: 17, opacity: 0.75 }}>{p.track.artist}</Typography>
          <Slider
            size="small" min={0} max={p.duration || 1} step={0.5} value={Math.min(p.time, p.duration || 1)} onChange={(_, v) => p.seek(v)} aria-label="Перемотка"
            sx={{ color: '#fff', mt: 1.5, '& .MuiSlider-thumb': { width: 10, height: 10 }, '& .MuiSlider-rail': { opacity: 0.3 } }}
          />
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: -0.5, fontSize: 12, opacity: 0.7 }}><span>{fmt(p.time)}</span><span>-{fmt((p.duration || 0) - p.time)}</span></Box>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2.5, mt: 1 }}>
            <IconButton aria-label="Предыдущий трек" onClick={p.prev} sx={{ color: '#fff' }}><SkipPreviousRoundedIcon sx={{ fontSize: 40 }} /></IconButton>
            <IconButton aria-label={p.playing ? 'Пауза' : 'Играть'} onClick={p.toggle} sx={{ color: '#fff', bgcolor: 'rgba(255,255,255,0.16)', width: 68, height: 68 }}>
              {p.playing ? <PauseRoundedIcon sx={{ fontSize: 42 }} /> : <PlayArrowRoundedIcon sx={{ fontSize: 42 }} />}
            </IconButton>
            <IconButton aria-label="Следующий трек" onClick={p.next} sx={{ color: '#fff' }}><SkipNextRoundedIcon sx={{ fontSize: 40 }} /></IconButton>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mt: 1.5 }}>
            <IconButton aria-label="Повтор" aria-pressed={p.repeat} onClick={() => p.setRepeat(!p.repeat)} sx={{ color: '#fff', opacity: p.repeat ? 1 : 0.55 }}><RepeatRoundedIcon /></IconButton>
            {isDesktop && <><VolumeUpRoundedIcon sx={{ opacity: 0.7 }} /><Slider size="small" min={0} max={1} step={0.02} value={p.volume} onChange={(_, v) => p.setVolume(v)} aria-label="Громкость" sx={{ color: '#fff', flex: 1 }} /></>}
            {!isDesktop && <Box sx={{ flex: 1 }} />}
            <IconButton aria-label="Очередь" aria-pressed={showQueue} onClick={() => setShowQueue((v) => !v)} sx={{ color: '#fff', opacity: showQueue ? 1 : 0.55 }}><QueueMusicRoundedIcon /></IconButton>
          </Box>
        </Box>
      </Box>
    </Dialog>
  );
}

// Все три состояния: плавающий и полный живут поверх приложения, мини-плеер вставляется в раскладку
export function PlayerOverlays() { return (<><FloatPlayer /><FullPlayer /></>); }
