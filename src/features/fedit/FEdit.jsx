import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dialog, Box, Typography, IconButton, Button, ButtonBase, Slider, TextField, ToggleButton, ToggleButtonGroup,
  LinearProgress, CircularProgress, Alert, useMediaQuery,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import CropRoundedIcon from '@mui/icons-material/CropRounded';
import TextFieldsRoundedIcon from '@mui/icons-material/TextFieldsRounded';
import BlurOnRoundedIcon from '@mui/icons-material/BlurOnRounded';
import ContentCutRoundedIcon from '@mui/icons-material/ContentCutRounded';
import AutoFixHighRoundedIcon from '@mui/icons-material/AutoFixHighRounded';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import PauseRoundedIcon from '@mui/icons-material/PauseRounded';
import VolumeUpRoundedIcon from '@mui/icons-material/VolumeUpRounded';
import VolumeOffRoundedIcon from '@mui/icons-material/VolumeOffRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import UndoRoundedIcon from '@mui/icons-material/UndoRounded';
import { useBackHandler } from '../../native';
import {
  FULL_CROP, TEXT_COLORS, makeRenderer, loadMedia, exportPhoto, exportVideo, canEncodeVideo,
  isCropped, fitCropToRatio, hitCrop, dragCrop, textBox, formatTime,
} from './fEditRender';
import { FILTERS, EMOJI_PACKS, filterCss, filtersSupported } from './fEditData';
import Timeline from './Timeline';
import TagFacesRoundedIcon from '@mui/icons-material/TagFacesRounded';
import FilterVintageRoundedIcon from '@mui/icons-material/FilterVintageRounded';
import MusicNoteRoundedIcon from '@mui/icons-material/MusicNoteRounded';

const RATIOS = [
  { id: 'free', label: 'Свободно' },
  { id: 'orig', label: 'Оригинал' },
  { id: '1:1', label: '1:1', r: 1 },
  { id: '4:5', label: '4:5', r: 4 / 5 },
  { id: '3:4', label: '3:4', r: 3 / 4 },
  { id: '16:9', label: '16:9', r: 16 / 9 },
  { id: '9:16', label: '9:16', r: 9 / 16 },
];

const uid = () => Math.random().toString(36).slice(2, 10);
const SURFACE = 'rgba(255,255,255,0.08)';

function Wordmark() {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
      <Box sx={{ width: 26, height: 26, borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, #7C6CFF, #0A84FF)', boxShadow: '0 2px 8px rgba(10,132,255,0.45)' }}>
        <AutoFixHighRoundedIcon sx={{ fontSize: 16, color: '#fff' }} />
      </Box>
      <Typography sx={{ fontSize: 18, fontWeight: 700, letterSpacing: -0.3 }}>fEdit</Typography>
    </Box>
  );
}

function drawCropOverlay(ctx, W, H, crop) {
  const x = crop.x * W; const y = crop.y * H; const w = crop.w * W; const h = crop.h * H;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.58)';
  ctx.fillRect(0, 0, W, y); ctx.fillRect(0, y + h, W, H - y - h);
  ctx.fillRect(0, y, x, h); ctx.fillRect(x + w, y, W - x - w, h);
  const lw = Math.max(2, W / 400);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = lw; ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = lw * 0.6;
  ctx.beginPath();
  for (let i = 1; i < 3; i++) {
    ctx.moveTo(x + (w * i) / 3, y); ctx.lineTo(x + (w * i) / 3, y + h);
    ctx.moveTo(x, y + (h * i) / 3); ctx.lineTo(x + w, y + (h * i) / 3);
  }
  ctx.stroke();
  const hs = Math.max(12, W / 36);
  ctx.fillStyle = '#fff';
  [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].forEach(([cx, cy]) => {
    ctx.beginPath(); ctx.arc(cx, cy, hs / 2, 0, Math.PI * 2); ctx.fill();
  });
  ctx.restore();
}

// fEdit — мини-редактор фото и видео. Открывается при публикации и при отправке фото/видео.
// onDone({ file, kind, duration, edited }): file — исходный файл, если ничего не менялось.

// Огибающая звука для дорожки «Звук видео» (для очень больших файлов пропускаем — слишком тяжело для телефона)
async function computePeaks(file, buckets = 240) {
  if (!file || file.size > 80 * 1024 * 1024) return null;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ac = new AC();
    const buf = await ac.decodeAudioData(await file.arrayBuffer());
    ac.close?.();
    const data = buf.getChannelData(0); const size = Math.floor(data.length / buckets) || 1;
    const out = [];
    for (let i = 0; i < buckets; i += 1) {
      let m = 0; const from = i * size;
      for (let j = 0; j < size; j += Math.ceil(size / 40)) m = Math.max(m, Math.abs(data[from + j] || 0));
      out.push(Math.min(1, m * 1.6));
    }
    return out;
  } catch { return null; }
}

export default function FEdit({ open, file, onCancel, onDone, doneLabel = 'Готово', maxVideoSeconds = null, maxBytes = 50 * 1024 * 1024 }) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  const canvasRef = useRef(null);
  const dragRef = useRef(null);
  const cancelRef = useRef(false);
  const rafRef = useRef(0);
  const musicElRef = useRef(null);
  const [media, setMedia] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [mode, setMode] = useState('crop');
  const [crop, setCrop] = useState(FULL_CROP);
  const [ratioId, setRatioId] = useState('free');
  const [ops, setOps] = useState([]);
  const [selected, setSelected] = useState(null);
  const [hideMode, setHideMode] = useState('mosaic');
  const [brush, setBrush] = useState(0.06);
  const [trim, setTrim] = useState([0, 0]);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [exporting, setExporting] = useState(null);
  const [error, setError] = useState('');
  const [filterId, setFilterId] = useState('none');
  const [packId, setPackId] = useState(EMOJI_PACKS[0].id);
  const [music, setMusic] = useState(null); // { file, name, duration, at, volume, url }
  const [muteOriginal, setMuteOriginal] = useState(false);
  const [peaks, setPeaks] = useState(null);

  const isVideo = media?.kind === 'video';
  const encodeOk = useMemo(() => canEncodeVideo(), []);
  const filterOk = useMemo(() => filtersSupported(), []);
  const cssFilter = filterOk ? filterCss(filterId) : '';

  const handleCancel = useCallback(() => {
    cancelRef.current = true;
    onCancel?.();
  }, [onCancel]);
  useBackHandler(open, handleCancel);

  // ---------- загрузка файла ----------
  useEffect(() => {
    if (!open || !file) return undefined;
    let dead = false; let loaded = null;
    cancelRef.current = false;
    setMedia(null); setLoadError(''); setError(''); setMode('crop'); setCrop(FULL_CROP); setRatioId('free');
    setOps([]); setSelected(null); setPlaying(false); setMuted(true); setExporting(null); setTime(0);
    setFilterId('none'); setMusic(null); setMuteOriginal(false); setPeaks(null);
    loadMedia(file).then((m) => {
      if (dead) { m.dispose?.(); URL.revokeObjectURL(m.url); return; }
      loaded = m;
      setMedia(m);
      if (m.kind === 'video') {
        const end = Math.min(m.duration || 0, maxVideoSeconds || Infinity);
        setTrim([0, end]);
        computePeaks(file).then((p) => { if (!dead) setPeaks(p); });
      }
    }).catch((e) => { if (!dead) setLoadError(e.message); });
    return () => {
      dead = true;
      if (loaded) { loaded.dispose?.(); URL.revokeObjectURL(loaded.url); }
    };
  }, [open, file]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { if (music?.url) URL.revokeObjectURL(music.url); }, [music?.url]);

  // ---------- отрисовщик ----------
  const cropMode = mode === 'crop';
  const renderer = useMemo(() => {
    if (!media) return null;
    return makeRenderer({ srcW: media.w, srcH: media.h, crop: cropMode ? FULL_CROP : crop, ops, maxSide: 1024, filter: cssFilter });
  }, [media, cropMode, crop, ops, cssFilter]);

  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !renderer || !media) return;
    if (canvas.width !== renderer.W) canvas.width = renderer.W;
    if (canvas.height !== renderer.H) canvas.height = renderer.H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderer.draw(ctx, media.el, isVideo ? media.el.currentTime : null);
    if (cropMode) drawCropOverlay(ctx, renderer.W, renderer.H, crop);
    if ((mode === 'text' || mode === 'emoji') && selected) {
      const o = ops.find((x) => x.id === selected);
      if (o && (o.type === 'text' || o.type === 'emoji')) {
        const b = textBox(o, media.w, media.h, ctx);
        const [px, py] = renderer.fromSource(o.nx, o.ny);
        const w = b.w * renderer.pxPerSourcePx; const h = b.h * renderer.pxPerSourcePx;
        ctx.save();
        ctx.setLineDash([8, 6]); ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2, renderer.W / 420);
        ctx.strokeRect(px - w / 2 - 8, py - h / 2 - 8, w + 16, h + 16);
        ctx.restore();
      }
    }
  }, [renderer, media, cropMode, crop, mode, selected, ops, isVideo]);

  // Предпросмотр музыки синхронно с видео
  const syncMusic = useCallback((t, isPlaying) => {
    const a = musicElRef.current;
    if (!a || !music) return;
    a.volume = music.volume;
    if (!isPlaying || t < music.at) { if (!a.paused) a.pause(); return; }
    const want = t - music.at;
    if (a.paused || Math.abs(a.currentTime - want) > 0.4) { a.currentTime = Math.min(want, music.duration - 0.05); a.play().catch(() => {}); }
  }, [music]);

  useEffect(() => {
    cancelAnimationFrame(rafRef.current);
    if (!media) return undefined;
    if (!isVideo) { paint(); return undefined; }
    const el = media.el;
    el.muted = muted || muteOriginal;
    let lastShown = -1;
    const loop = () => {
      if (playing && el.currentTime >= trim[1] - 0.03) el.currentTime = trim[0];
      paint();
      syncMusic(el.currentTime, playing);
      if (Math.abs(el.currentTime - lastShown) > 0.05) { lastShown = el.currentTime; setTime(el.currentTime); }
      rafRef.current = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(rafRef.current);
  }, [media, isVideo, paint, playing, muted, muteOriginal, trim, syncMusic]);

  useEffect(() => {
    if (!isVideo) return;
    if (playing) {
      if (media.el.currentTime < trim[0] || media.el.currentTime >= trim[1]) media.el.currentTime = trim[0];
      media.el.play().catch(() => setPlaying(false));
    } else { media.el.pause(); musicElRef.current?.pause(); }
  }, [playing]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- жесты на холсте ----------
  const pointOf = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const k = canvas.width / rect.width;
    return { px: (e.clientX - rect.left) * k, py: (e.clientY - rect.top) * k, k };
  };
  const ratioPx = useMemo(() => {
    if (!media || ratioId === 'free') return null;
    if (ratioId === 'orig') return media.w / media.h;
    return RATIOS.find((r) => r.id === ratioId)?.r || null;
  }, [media, ratioId]);
  const ratioN = ratioPx && media ? (ratioPx * media.h) / media.w : null;

  const timeNow = () => (isVideo ? media.el.currentTime : null);

  function onPointerDown(e) {
    if (!renderer || exporting) return;
    const { px, py, k } = pointOf(e);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (mode === 'crop') {
      const nx = px / renderer.W; const ny = py / renderer.H;
      const handle = hitCrop(crop, nx, ny, (28 * k) / Math.max(renderer.W, renderer.H), !ratioN);
      if (handle) dragRef.current = { type: 'crop', handle, start: crop, nx, ny };
    } else if (mode === 'text' || mode === 'emoji') {
      const [nx, ny] = renderer.toSource(px, py);
      const ctx = canvasRef.current.getContext('2d');
      const t = timeNow();
      const hit = [...ops].reverse().find((o) => {
        if (o.type !== 'text' && o.type !== 'emoji') return false;
        if (o.t0 != null && t != null && (t < o.t0 || t > o.t1)) return false;
        const b = textBox(o, media.w, media.h, ctx);
        const pad = b.px * 0.35;
        return Math.abs(nx * media.w - b.cx) <= b.w / 2 + pad && Math.abs(ny * media.h - b.cy) <= b.h / 2 + pad;
      });
      setSelected(hit ? hit.id : null);
      if (hit) dragRef.current = { type: 'text', id: hit.id, dx: nx - hit.nx, dy: ny - hit.ny };
    } else if (mode === 'hide') {
      const [nx, ny] = renderer.toSource(px, py);
      const id = uid();
      const t0 = isVideo ? Math.max(trim[0], Math.min(media.el.currentTime, trim[1] - 0.5)) : undefined;
      setOps((prev) => [...prev, { id, type: 'hide', mode: hideMode, size: brush, pts: [[nx, ny]], ...(isVideo ? { t0, t1: Math.min(trim[1], t0 + 3) } : {}) }]);
      dragRef.current = { type: 'hide', id };
    }
  }

  function onPointerMove(e) {
    const d = dragRef.current;
    if (!d || !renderer) return;
    const { px, py } = pointOf(e);
    if (d.type === 'crop') {
      const nx = px / renderer.W; const ny = py / renderer.H;
      setCrop(dragCrop(d.start, d.handle, nx - d.nx, ny - d.ny, ratioN));
    } else if (d.type === 'text') {
      const [nx, ny] = renderer.toSource(px, py);
      setOps((prev) => prev.map((o) => (o.id === d.id ? { ...o, nx: Math.min(1, Math.max(0, nx - d.dx)), ny: Math.min(1, Math.max(0, ny - d.dy)) } : o)));
    } else if (d.type === 'hide') {
      const [nx, ny] = renderer.toSource(px, py);
      setOps((prev) => prev.map((o) => {
        if (o.id !== d.id) return o;
        const last = o.pts[o.pts.length - 1];
        if (Math.hypot((nx - last[0]) * media.w, (ny - last[1]) * media.h) < media.w * 0.004) return o;
        return { ...o, pts: [...o.pts, [nx, ny]] };
      }));
    }
  }

  function onPointerUp() { dragRef.current = null; }

  // ---------- действия ----------
  function pickRatio(id) {
    setRatioId(id);
    const r = id === 'free' ? null : id === 'orig' ? media.w / media.h : RATIOS.find((x) => x.id === id).r;
    if (r) setCrop((c) => fitCropToRatio(c, r, media.w, media.h));
  }

  // У элементов видео сразу есть отрезок времени: от текущего кадра на 3 секунды (внутри выбранного фрагмента)
  const segment = () => {
    if (!isVideo) return {};
    const t0 = Math.max(trim[0], Math.min(media.el.currentTime, trim[1] - 0.5));
    return { t0, t1: Math.min(trim[1], t0 + 3) };
  };
  function addText() {
    const id = uid();
    setOps((prev) => [...prev, { id, type: 'text', text: 'Текст', nx: 0.5, ny: 0.5, size: 0.07, color: '#FFFFFF', bg: false, ...segment() }]);
    setSelected(id);
  }
  function addEmoji(char) {
    const id = uid();
    setOps((prev) => [...prev, { id, type: 'emoji', char, nx: 0.5, ny: 0.5, size: 0.14, ...segment() }]);
    setSelected(id);
  }
  const patchOp = (patch) => setOps((prev) => prev.map((o) => (o.id === selected ? { ...o, ...patch } : o)));
  const patchOpById = (id, patch) => setOps((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  const selectedOp = ops.find((o) => o.id === selected);
  const selectedText = selectedOp?.type === 'text' ? selectedOp : null;
  const selectedEmoji = selectedOp?.type === 'emoji' ? selectedOp : null;

  const undoHide = () => setOps((prev) => {
    const i = prev.map((o) => o.type).lastIndexOf('hide');
    return i < 0 ? prev : prev.filter((_, j) => j !== i);
  });
  const hideCount = ops.filter((o) => o.type === 'hide').length;

  const trimmed = isVideo && (trim[0] > 0.05 || trim[1] < (media?.duration || 0) - 0.05);
  const edited = isCropped(crop) || ops.length > 0 || trimmed || filterId !== 'none' || !!music || muteOriginal;

  function onTrim(next, which) {
    setTrim(next);
    setPlaying(false);
    media.el.currentTime = which === 'a' ? next[0] : Math.max(next[0], next[1] - 0.05);
    setTime(media.el.currentTime);
  }
  function seek(t) { setPlaying(false); media.el.currentTime = t; setTime(t); }

  async function pickMusic(e) {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    const url = URL.createObjectURL(f);
    const a = new Audio(url);
    a.preload = 'metadata';
    a.onloadedmetadata = () => {
      setMusic({ file: f, name: f.name.replace(/\.[^.]+$/, ''), duration: a.duration || 30, at: trim[0], volume: 0.8, url });
    };
    a.onerror = () => { URL.revokeObjectURL(url); setError('Не удалось открыть аудиофайл.'); };
  }

  async function finish() {
    if (!media || exporting) return;
    setError('');
    try {
      if (!edited) {
        onDone?.({ file, kind: media.kind, duration: isVideo ? Math.max(1, Math.round(trim[1] - trim[0])) : null, edited: false });
        return;
      }
      if (!isVideo) {
        setExporting({ progress: null });
        const out = await exportPhoto({ media, crop, ops, name: file.name, filter: cssFilter });
        setExporting(null);
        if (out.size > maxBytes) { setError('Результат больше 50 МБ — обрежьте кадр.'); return; }
        onDone?.({ file: out, kind: 'image', duration: null, edited: true });
        return;
      }
      if (!encodeOk) { setError('В этом браузере нельзя обработать видео. Уберите изменения и отправьте как есть.'); return; }
      setPlaying(false);
      setExporting({ progress: 0 });
      cancelRef.current = false;
      const out = await exportVideo({
        media, crop, ops, start: trim[0], end: trim[1], name: file.name, filter: cssFilter, muteOriginal,
        music: music ? { file: music.file, at: music.at, volume: music.volume } : null,
        onProgress: (p) => setExporting({ progress: p }),
        shouldCancel: () => cancelRef.current,
      });
      setExporting(null);
      if (out.file.size > maxBytes) { setError('Готовое видео больше 50 МБ — сократите фрагмент на таймлайне.'); return; }
      onDone?.({ file: out.file, kind: 'video', duration: Math.max(1, Math.round(out.duration)), edited: true });
    } catch (e) {
      setExporting(null);
      if (e.message !== 'cancelled') setError(e.message || 'Не удалось обработать файл');
    }
  }

  function cancelExport() { cancelRef.current = true; setExporting(null); }

  const tools = [
    { id: 'crop', label: 'Кадр', icon: <CropRoundedIcon /> },
    { id: 'text', label: 'Текст', icon: <TextFieldsRoundedIcon /> },
    { id: 'emoji', label: 'Эмодзи', icon: <TagFacesRoundedIcon /> },
    { id: 'hide', label: 'Скрыть', icon: <BlurOnRoundedIcon /> },
    { id: 'filter', label: 'Фильтр', icon: <FilterVintageRoundedIcon /> },
    ...(isVideo ? [{ id: 'music', label: 'Звук', icon: <MusicNoteRoundedIcon /> }] : []),
  ];

  const overMax = isVideo && maxVideoSeconds && (media.duration || 0) > maxVideoSeconds + 0.5;
  const pack = EMOJI_PACKS.find((p) => p.id === packId) || EMOJI_PACKS[0];
  const timeHint = isVideo && selectedOp?.t0 != null ? `Показывается ${formatTime(selectedOp.t0)}–${formatTime(selectedOp.t1)} — отрезок меняется на таймлайне` : '';

  return (
    <Dialog
      open={open} onClose={exporting ? undefined : handleCancel} fullScreen={!isDesktop} fullWidth maxWidth="md"
      slotProps={{ paper: { sx: { height: isDesktop ? '94vh' : '100%', bgcolor: '#0B0B10', color: '#fff', backgroundImage: 'none', backdropFilter: 'none', border: 'none', borderRadius: isDesktop ? '24px' : 0 } } }}
      aria-label="fEdit"
    >
      {/* шапка */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, pt: 'calc(env(safe-area-inset-top, 0px) + 8px)', pb: 1 }}>
        <IconButton onClick={handleCancel} disabled={!!exporting} aria-label="Закрыть fEdit" sx={{ color: '#fff', bgcolor: SURFACE }}><CloseRoundedIcon /></IconButton>
        <Box sx={{ flex: 1, display: 'flex', justifyContent: 'center' }}><Wordmark /></Box>
        <Button variant="contained" onClick={finish} disabled={!media || !!exporting} sx={{ minWidth: 92 }}>{doneLabel}</Button>
      </Box>

      {/* холст */}
      <Box sx={{ flex: 1, minHeight: 120, display: 'flex', alignItems: 'center', justifyContent: 'center', px: 1, position: 'relative' }}>
        {loadError ? (
          <Alert severity="error" sx={{ borderRadius: 3 }}>{loadError}</Alert>
        ) : !media ? (
          <CircularProgress size={28} sx={{ color: '#fff' }} />
        ) : (
          <Box
            component="canvas" ref={canvasRef} data-testid="fedit-canvas"
            onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
            sx={{ maxWidth: '100%', maxHeight: '100%', borderRadius: '12px', touchAction: 'none', cursor: mode === 'hide' ? 'crosshair' : 'default', bgcolor: '#000', boxShadow: '0 8px 30px rgba(0,0,0,0.5)' }}
          />
        )}
        {music && <audio ref={musicElRef} src={music.url} preload="auto" />}

        {exporting && (
          <Box sx={{ position: 'absolute', inset: 0, bgcolor: 'rgba(8,8,12,0.78)', backdropFilter: 'blur(8px)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, px: 4, zIndex: 3 }}>
            <Typography sx={{ fontWeight: 600 }}>{isVideo ? 'Готовим видео…' : 'Сохраняем фото…'}</Typography>
            <Box sx={{ width: '100%', maxWidth: 320 }}>
              <LinearProgress variant={exporting.progress == null ? 'indeterminate' : 'determinate'} value={(exporting.progress || 0) * 100} sx={{ height: 8, borderRadius: 4 }} />
            </Box>
            {isVideo && (
              <>
                <Typography sx={{ fontSize: 13, opacity: 0.7 }}>{Math.round((exporting.progress || 0) * 100)}% · не сворачивайте приложение</Typography>
                <Button onClick={cancelExport} sx={{ color: '#fff' }}>Отмена</Button>
              </>
            )}
          </Box>
        )}
      </Box>

      {/* воспроизведение и таймлайн (видео) */}
      {media && isVideo && (
        <Box sx={{ pt: 0.5 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5 }}>
            <IconButton size="small" aria-label={playing ? 'Пауза' : 'Играть'} onClick={() => setPlaying((p) => !p)} sx={{ color: '#000', bgcolor: '#fff', '&:hover': { bgcolor: '#e8e8e8' } }}>
              {playing ? <PauseRoundedIcon fontSize="small" /> : <PlayArrowRoundedIcon fontSize="small" />}
            </IconButton>
            <Typography sx={{ fontSize: 12.5, opacity: 0.75, flex: 1 }}>{formatTime(time)} / {formatTime(media.duration)}</Typography>
            <IconButton size="small" aria-label={muted ? 'Включить звук' : 'Выключить звук'} onClick={() => setMuted((m) => !m)} sx={{ color: '#fff' }}>
              {muted ? <VolumeOffRoundedIcon fontSize="small" /> : <VolumeUpRoundedIcon fontSize="small" />}
            </IconButton>
          </Box>
          <Timeline
            duration={media.duration || 1} trim={trim} onTrim={onTrim} time={time} onSeek={seek}
            ops={ops} selected={selected} onSelect={(id) => { setSelected(id); const o = ops.find((x) => x.id === id); if (o?.type === 'text') setMode('text'); else if (o?.type === 'emoji') setMode('emoji'); else if (o?.type === 'hide') setMode('hide'); }}
            onOpChange={patchOpById} peaks={peaks} maxSeconds={maxVideoSeconds}
            music={music} onMusicChange={(p) => setMusic((m) => ({ ...m, ...p }))} onMusicRemove={() => setMusic(null)}
          />
        </Box>
      )}

      {/* панель инструмента */}
      <Box sx={{ px: 2, pt: 1, minHeight: 84, maxHeight: '34vh', overflowY: 'auto' }}>
        {error && <Alert severity="error" sx={{ mb: 1, borderRadius: 3 }} onClose={() => setError('')}>{error}</Alert>}
        {overMax && (
          <Alert severity="info" sx={{ mb: 1, borderRadius: 3 }}>Видео длиннее {maxVideoSeconds} с — перетащите белые края фрагмента на таймлайне, чтобы оставить нужную часть.</Alert>
        )}
        {isVideo && !encodeOk && (
          <Alert severity="warning" sx={{ mb: 1, borderRadius: 3 }}>Здесь видео можно только отправить как есть — обработка не поддерживается.</Alert>
        )}

        {media && mode === 'crop' && (
          <Box sx={{ display: 'flex', gap: 1, overflowX: 'auto', pb: 0.5 }}>
            {RATIOS.map((r) => (
              <ButtonBase
                key={r.id} onClick={() => pickRatio(r.id)} aria-pressed={ratioId === r.id}
                sx={{ flexShrink: 0, px: 1.75, height: 34, borderRadius: 999, fontSize: 13.5, fontWeight: 600, bgcolor: ratioId === r.id ? '#fff' : SURFACE, color: ratioId === r.id ? '#000' : '#fff' }}
              >
                {r.label}
              </ButtonBase>
            ))}
            <ButtonBase onClick={() => { setCrop(FULL_CROP); setRatioId('free'); }} sx={{ flexShrink: 0, px: 1.75, height: 34, borderRadius: 999, fontSize: 13.5, color: 'rgba(255,255,255,0.7)' }}>Сбросить</ButtonBase>
          </Box>
        )}

        {media && mode === 'text' && (
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: selectedText ? 1 : 0 }}>
              <Button size="small" variant="outlined" startIcon={<AddRoundedIcon />} onClick={addText} sx={{ color: '#fff', borderColor: 'rgba(255,255,255,0.3)' }}>Добавить текст</Button>
              {!selectedText && <Typography sx={{ fontSize: 13, opacity: 0.6 }}>Нажмите на надпись, чтобы изменить или перетащить</Typography>}
            </Box>
            {selectedText && (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <TextField
                  size="small" fullWidth multiline maxRows={3} value={selectedText.text} onChange={(e) => patchOp({ text: e.target.value })} autoFocus
                  placeholder="Введите текст" slotProps={{ htmlInput: { 'aria-label': 'Текст надписи' } }}
                  sx={{ '& .MuiFilledInput-root': { bgcolor: SURFACE, color: '#fff' } }}
                />
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, overflowX: 'auto' }}>
                  {TEXT_COLORS.map((c) => (
                    <ButtonBase
                      key={c} onClick={() => patchOp({ color: c })} aria-label={`Цвет ${c}`}
                      sx={{ flexShrink: 0, width: 28, height: 28, borderRadius: '50%', bgcolor: c, border: '2px solid', borderColor: selectedText.color === c ? '#fff' : 'rgba(255,255,255,0.25)', outline: selectedText.color === c ? '2px solid rgba(255,255,255,0.35)' : 'none', outlineOffset: 2 }}
                    />
                  ))}
                  <Box sx={{ flex: 1 }} />
                  <ToggleButton
                    value="bg" size="small" selected={!!selectedText.bg} onChange={() => patchOp({ bg: !selectedText.bg })}
                    sx={{ color: '#fff', borderColor: 'rgba(255,255,255,0.25)', textTransform: 'none', px: 1.25, flexShrink: 0, '&.Mui-selected': { bgcolor: 'rgba(255,255,255,0.18)', color: '#fff' } }}
                  >
                    Фон
                  </ToggleButton>
                  <IconButton aria-label="Удалить надпись" onClick={() => { setOps((p) => p.filter((o) => o.id !== selected)); setSelected(null); }} sx={{ color: '#FF453A' }}><DeleteOutlineRoundedIcon /></IconButton>
                </Box>
                <Slider min={0.03} max={0.2} step={0.005} value={selectedText.size} onChange={(_, v) => patchOp({ size: v })} aria-label="Размер текста" sx={{ color: '#fff' }} />
                {timeHint && <Typography sx={{ fontSize: 12, opacity: 0.6 }}>{timeHint}</Typography>}
              </Box>
            )}
          </Box>
        )}

        {media && mode === 'emoji' && (
          <Box>
            <Box sx={{ display: 'flex', gap: 0.75, overflowX: 'auto', mb: 1 }}>
              {EMOJI_PACKS.map((p) => (
                <ButtonBase key={p.id} onClick={() => setPackId(p.id)} aria-label={`Набор: ${p.title}`} aria-pressed={packId === p.id}
                  sx={{ flexShrink: 0, px: 1.25, height: 34, borderRadius: 999, fontSize: 18, bgcolor: packId === p.id ? '#fff' : SURFACE }}>{p.label}</ButtonBase>
              ))}
              <Typography sx={{ alignSelf: 'center', fontSize: 12, opacity: 0.6, pl: 0.5, flexShrink: 0 }}>{pack.title}</Typography>
            </Box>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, maxHeight: 110, overflowY: 'auto' }} data-testid="emoji-grid">
              {pack.items.map((ch) => (
                <ButtonBase key={ch} onClick={() => addEmoji(ch)} aria-label={`Эмодзи ${ch}`} sx={{ width: 40, height: 40, fontSize: 26, borderRadius: '10px', bgcolor: SURFACE }}>{ch}</ButtonBase>
              ))}
            </Box>
            {selectedEmoji && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1 }}>
                <Typography sx={{ fontSize: 12, opacity: 0.7 }}>Размер</Typography>
                <Slider min={0.06} max={0.5} step={0.01} value={selectedEmoji.size} onChange={(_, v) => patchOp({ size: v })} aria-label="Размер эмодзи" sx={{ color: '#fff' }} />
                <IconButton aria-label="Удалить эмодзи" onClick={() => { setOps((p) => p.filter((o) => o.id !== selected)); setSelected(null); }} sx={{ color: '#FF453A' }}><DeleteOutlineRoundedIcon /></IconButton>
              </Box>
            )}
            {!selectedEmoji && <Typography sx={{ fontSize: 12.5, opacity: 0.6, mt: 0.75 }}>Нажмите на эмодзи, чтобы добавить; перетаскивайте по кадру.{isVideo ? ' Отрезок показа — на таймлайне.' : ''}</Typography>}
            {selectedEmoji && timeHint && <Typography sx={{ fontSize: 12, opacity: 0.6 }}>{timeHint}</Typography>}
          </Box>
        )}

        {media && mode === 'hide' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <ToggleButtonGroup
                exclusive size="small" value={hideMode} onChange={(_, v) => v && setHideMode(v)}
                sx={{ '& .MuiToggleButton-root': { color: '#fff', borderColor: 'rgba(255,255,255,0.25)', textTransform: 'none', px: 1.5, '&.Mui-selected': { bgcolor: 'rgba(255,255,255,0.2)', color: '#fff' } } }}
              >
                <ToggleButton value="mosaic">Мозаика</ToggleButton>
                <ToggleButton value="fill">Закрасить</ToggleButton>
              </ToggleButtonGroup>
              <Box sx={{ flex: 1 }} />
              <IconButton aria-label="Отменить последнее" onClick={undoHide} disabled={!hideCount} sx={{ color: '#fff', '&.Mui-disabled': { color: 'rgba(255,255,255,0.3)' } }}><UndoRoundedIcon /></IconButton>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Typography sx={{ fontSize: 12, opacity: 0.7 }}>Кисть</Typography>
              <Slider min={0.02} max={0.14} step={0.005} value={brush} onChange={(_, v) => setBrush(v)} aria-label="Размер кисти" sx={{ color: '#fff' }} />
            </Box>
            <Typography sx={{ fontSize: 12.5, opacity: 0.6 }}>Проведите по тому, что нужно скрыть: номера, лица, адреса.{isVideo ? ' В видео скрытие действует на отрезке — его можно растянуть на таймлайне.' : ''}</Typography>
          </Box>
        )}

        {media && mode === 'filter' && (
          <Box>
            <Box sx={{ display: 'flex', gap: 1, overflowX: 'auto', pb: 0.5 }} data-testid="filter-row">
              {FILTERS.map((f) => (
                <ButtonBase key={f.id} onClick={() => setFilterId(f.id)} aria-label={`Фильтр ${f.label}`} aria-pressed={filterId === f.id} sx={{ flexShrink: 0, flexDirection: 'column', gap: 0.4 }}>
                  <Box sx={{ width: 58, height: 58, borderRadius: '12px', overflow: 'hidden', border: '2px solid', borderColor: filterId === f.id ? '#fff' : 'transparent',
                    ...(media.kind === 'image' ? { backgroundImage: `url(${media.url})`, backgroundSize: 'cover', backgroundPosition: 'center' } : { background: 'linear-gradient(135deg,#ff7a59,#ffd36e 40%,#4dc3ff 75%,#7c6cff)' }), filter: filterOk ? (f.css || 'none') : 'none' }} />
                  <Typography sx={{ fontSize: 11, opacity: filterId === f.id ? 1 : 0.7 }}>{f.label}</Typography>
                </ButtonBase>
              ))}
            </Box>
            {!filterOk && <Typography sx={{ fontSize: 12.5, color: '#FF9F0A' }}>Этот браузер не умеет применять фильтры к картинке — на телефоне с приложением Findly они работают.</Typography>}
          </Box>
        )}

        {media && mode === 'music' && isVideo && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Button component="label" size="small" variant="outlined" startIcon={<MusicNoteRoundedIcon />} sx={{ color: '#fff', borderColor: 'rgba(255,255,255,0.3)' }}>
                {music ? 'Заменить музыку' : 'Добавить музыку'}<input type="file" accept="audio/*" hidden onChange={pickMusic} data-testid="music-input" />
              </Button>
              <Box sx={{ flex: 1 }} />
              <ToggleButton value="mute" size="small" selected={muteOriginal} onChange={() => setMuteOriginal((v) => !v)}
                sx={{ color: '#fff', borderColor: 'rgba(255,255,255,0.25)', textTransform: 'none', '&.Mui-selected': { bgcolor: 'rgba(255,255,255,0.18)', color: '#fff' } }}>
                Убрать звук видео
              </ToggleButton>
            </Box>
            {music && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                <Typography sx={{ fontSize: 12, opacity: 0.7 }}>Громкость музыки</Typography>
                <Slider min={0} max={1} step={0.05} value={music.volume} onChange={(_, v) => setMusic((m) => ({ ...m, volume: v }))} aria-label="Громкость музыки" sx={{ color: '#fff' }} />
              </Box>
            )}
            <Typography sx={{ fontSize: 12.5, opacity: 0.6 }}>Дорожку музыки на таймлайне можно двигать, чтобы она начиналась в нужную секунду.</Typography>
          </Box>
        )}
      </Box>

      {/* вкладки инструментов */}
      <Box sx={{ display: 'flex', gap: 0.5, mx: 1.5, mt: 1, mb: 'calc(env(safe-area-inset-bottom, 0px) + 10px)', p: '4px', borderRadius: 999, bgcolor: SURFACE, overflowX: 'auto' }}>
        {tools.map((t) => (
          <ButtonBase
            key={t.id} onClick={() => { setMode(t.id); setPlaying(false); setSelected(null); }} aria-pressed={mode === t.id} disabled={!!exporting}
            sx={{ flex: 1, minWidth: 54, flexDirection: 'column', gap: 0.2, py: 0.9, borderRadius: 999, color: mode === t.id ? '#000' : '#fff', bgcolor: mode === t.id ? '#fff' : 'transparent', transition: 'all .18s ease', '& svg': { fontSize: 22 } }}
          >
            {t.icon}
            <Typography sx={{ fontSize: 11, fontWeight: 600, lineHeight: 1 }}>{t.label}</Typography>
          </ButtonBase>
        ))}
      </Box>
    </Dialog>
  );
}
