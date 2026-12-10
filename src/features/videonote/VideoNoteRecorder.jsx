import { useCallback, useEffect, useRef, useState } from 'react';
import { Dialog, Box, Typography, IconButton, Button, Alert, useMediaQuery } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import FlipCameraAndroidRoundedIcon from '@mui/icons-material/FlipCameraAndroidRounded';
import FiberManualRecordRoundedIcon from '@mui/icons-material/FiberManualRecordRounded';
import StopRoundedIcon from '@mui/icons-material/StopRounded';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import ReplayRoundedIcon from '@mui/icons-material/ReplayRounded';
import { useBackHandler } from '../../native';

export const NOTE_MAX_SECONDS = 30;
const SIZE = 480; // готовый кружок 480×480

function pickMime() {
  const list = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return list.find((m) => window.MediaRecorder?.isTypeSupported?.(m)) || '';
}

function camError(e) {
  if (!navigator.mediaDevices?.getUserMedia) return 'Камера доступна только на защищённых страницах (https) и в приложении.';
  if (e?.name === 'NotAllowedError') return 'Нет доступа к камере или микрофону. Разрешите их в настройках браузера или приложения.';
  if (e?.name === 'NotFoundError') return 'Камера не найдена.';
  return 'Не удалось включить камеру: ' + (e?.message || 'неизвестная ошибка');
}

// Видеосообщение-кружок: до 30 секунд, камеру можно переключать (селфи ⇄ основная) даже во время записи
export default function VideoNoteRecorder({ open, onClose, onRecorded }) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const camRef = useRef(null);
  const micRef = useRef(null);
  const recRef = useRef(null);
  const chunksRef = useRef([]);
  const rafRef = useRef(0);
  const startRef = useRef(0);
  const facingRef = useRef('user');
  const lastDeviceRef = useRef(null);
  const cancelRef = useRef(false);
  const [facing, setFacing] = useState('user');
  const [phase, setPhase] = useState('idle'); // idle → recording → review
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null); // { blob, url, duration, type }
  useBackHandler(open, () => { stopAll(); onClose(); });

  const stopCam = () => { camRef.current?.getTracks().forEach((t) => t.stop()); camRef.current = null; };
  const stopAll = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    cancelRef.current = true;
    try { if (recRef.current && recRef.current.state !== 'inactive') recRef.current.stop(); } catch { /* уже остановлена */ }
    stopCam();
    micRef.current?.getTracks().forEach((t) => t.stop()); micRef.current = null;
  }, []);

  // На Android две камеры одновременно открыть нельзя: сначала освобождаем текущую, потом открываем новую.
  // Запись при этом не прерывается — в файл пишется canvas, а не сама камера.
  const switchingRef = useRef(false);
  async function openCamera(mode) {
    if (switchingRef.current) return;
    switchingRef.current = true;
    const prevMode = facingRef.current;
    const size = { width: { ideal: 960 }, height: { ideal: 960 } };
    const attempts = [
      { facingMode: { exact: mode }, ...size },
      { facingMode: { ideal: mode }, ...size },
    ];
    stopCam();
    let stream = null; let lastErr = null;
    for (const video of attempts) {
      try { stream = await navigator.mediaDevices.getUserMedia({ video, audio: false }); break; } catch (e) { lastErr = e; }
    }
    // Не вышло — по списку камер берём любую другую, а если и это не вышло — возвращаем прежнюю
    if (!stream) {
      try {
        const devs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
        const cur = lastDeviceRef.current;
        const other = devs.find((d) => d.deviceId && d.deviceId !== cur) || devs[0];
        if (other) stream = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: other.deviceId }, ...size }, audio: false });
      } catch (e) { lastErr = e; }
    }
    if (!stream) {
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: prevMode }, ...size }, audio: false }); } catch { /* камеры нет */ }
      if (!stream) setError(camError(lastErr));
      else { setError('Не удалось переключить камеру'); mode = prevMode; }
    }
    if (stream) {
      camRef.current = stream;
      lastDeviceRef.current = stream.getVideoTracks()[0]?.getSettings?.().deviceId || null;
      const v = videoRef.current;
      v.srcObject = stream; v.muted = true; v.playsInline = true;
      await v.play().catch(() => {});
      facingRef.current = mode; setFacing(mode);
    }
    switchingRef.current = false;
  }

  // Рисуем центральный квадрат кадра на canvas — его же и записываем, поэтому смена камеры не обрывает запись
  const draw = useCallback(() => {
    const v = videoRef.current; const c = canvasRef.current;
    if (v && c && v.videoWidth) {
      const side = Math.min(v.videoWidth, v.videoHeight);
      c.getContext('2d').drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, SIZE, SIZE);
    }
    rafRef.current = requestAnimationFrame(draw);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    cancelRef.current = false;
    setPhase('idle'); setSeconds(0); setError(''); setResult(null);
    openCamera('user').then(() => { rafRef.current = requestAnimationFrame(draw); });
    return () => stopAll();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  async function start() {
    setError('');
    try {
      micRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) { setError(camError(e)); return; }
    const stream = new MediaStream([...canvasRef.current.captureStream(30).getVideoTracks(), ...micRef.current.getAudioTracks()]);
    const mime = pickMime();
    const rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 1_800_000, audioBitsPerSecond: 96_000 });
    chunksRef.current = [];
    rec.ondataavailable = (e) => { if (e.data?.size) chunksRef.current.push(e.data); };
    rec.onstop = () => {
      micRef.current?.getTracks().forEach((t) => t.stop()); micRef.current = null;
      if (cancelRef.current) return;
      const type = (rec.mimeType || mime || 'video/webm').split(';')[0];
      const blob = new Blob(chunksRef.current, { type });
      setResult({ blob, url: URL.createObjectURL(blob), duration: Math.max(1, Math.round((Date.now() - startRef.current) / 1000)), type });
      setPhase('review');
    };
    recRef.current = rec;
    startRef.current = Date.now();
    rec.start(250);
    setPhase('recording'); setSeconds(0);
  }

  useEffect(() => {
    if (phase !== 'recording') return undefined;
    const t = setInterval(() => {
      const s = (Date.now() - startRef.current) / 1000;
      setSeconds(s);
      if (s >= NOTE_MAX_SECONDS) stopRecording();
    }, 100);
    return () => clearInterval(t);
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  function stopRecording() { try { recRef.current?.stop(); } catch { /* уже остановлена */ } }
  function retake() { if (result?.url) URL.revokeObjectURL(result.url); setResult(null); setPhase('idle'); setSeconds(0); }
  function send() { onRecorded(result.blob, result.duration, result.type); stopAll(); onClose(); }
  function close() { stopAll(); onClose(); }

  const R = 46; const C = 2 * Math.PI * R;
  const size = isDesktop ? 320 : 'min(78vw, 340px)';

  return (
    <Dialog open={open} onClose={close} fullScreen={!isDesktop} fullWidth maxWidth="xs" slotProps={{ paper: { sx: { bgcolor: '#0B0B10', color: '#fff', backgroundImage: 'none', backdropFilter: 'none', border: 'none' } } }} aria-label="Видеосообщение">
      <Box sx={{ display: 'flex', alignItems: 'center', px: 1.5, pt: 'calc(env(safe-area-inset-top, 0px) + 8px)' }}>
        <IconButton onClick={close} aria-label="Закрыть" sx={{ color: '#fff' }}><CloseRoundedIcon /></IconButton>
        <Typography sx={{ flex: 1, textAlign: 'center', fontWeight: 600 }}>Видеосообщение</Typography>
        <Box sx={{ width: 40 }} />
      </Box>

      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, p: 2, minHeight: isDesktop ? 480 : 0 }}>
        {error && <Alert severity="error" sx={{ borderRadius: 3, width: '100%' }} onClose={() => setError('')}>{error}</Alert>}

        <Box sx={{ position: 'relative', width: size, height: size }}>
          <video ref={videoRef} playsInline muted style={{ position: 'absolute', width: 64, height: 64, opacity: 0.01, pointerEvents: 'none', left: 0, top: 0 }} />
          {phase !== 'review' && (
            <Box component="canvas" ref={canvasRef} width={SIZE} height={SIZE} data-testid="note-canvas"
              sx={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover', bgcolor: '#000', transform: facing === 'user' ? 'scaleX(-1)' : 'none', boxShadow: '0 12px 40px rgba(0,0,0,0.6)' }} />
          )}
          {phase === 'review' && result && (
            <Box component="video" src={result.url} autoPlay loop playsInline sx={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover', bgcolor: '#000' }} />
          )}
          {phase === 'recording' && (
            <svg viewBox="0 0 100 100" style={{ position: 'absolute', inset: -6, width: 'calc(100% + 12px)', height: 'calc(100% + 12px)', transform: 'rotate(-90deg)', pointerEvents: 'none' }}>
              <circle cx="50" cy="50" r={R} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="2.2" />
              <circle cx="50" cy="50" r={R} fill="none" stroke="#FF453A" strokeWidth="2.4" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - seconds / NOTE_MAX_SECONDS)} />
            </svg>
          )}
        </Box>

        <Typography sx={{ fontVariantNumeric: 'tabular-nums', opacity: 0.85 }}>
          {phase === 'review' ? `${result?.duration} с` : `${Math.floor(seconds)} / ${NOTE_MAX_SECONDS} с`}
        </Typography>

        {phase !== 'review' ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <IconButton onClick={() => openCamera(facingRef.current === 'user' ? 'environment' : 'user')} aria-label="Сменить камеру" sx={{ color: '#fff', bgcolor: 'rgba(255,255,255,0.12)', width: 52, height: 52 }}><FlipCameraAndroidRoundedIcon /></IconButton>
            {phase === 'idle' ? (
              <IconButton onClick={start} aria-label="Начать запись" sx={{ color: '#fff', bgcolor: '#FF453A', width: 76, height: 76, '&:hover': { bgcolor: '#e63a30' } }}><FiberManualRecordRoundedIcon sx={{ fontSize: 40 }} /></IconButton>
            ) : (
              <IconButton onClick={stopRecording} aria-label="Остановить запись" sx={{ color: '#fff', bgcolor: '#FF453A', width: 76, height: 76, '&:hover': { bgcolor: '#e63a30' } }}><StopRoundedIcon sx={{ fontSize: 40 }} /></IconButton>
            )}
            <Box sx={{ width: 52 }} />
          </Box>
        ) : (
          <Box sx={{ display: 'flex', gap: 1.5 }}>
            <Button onClick={retake} startIcon={<ReplayRoundedIcon />} sx={{ color: '#fff' }}>Переснять</Button>
            <Button variant="contained" onClick={send} startIcon={<SendRoundedIcon />}>Отправить</Button>
          </Box>
        )}
      </Box>
    </Dialog>
  );
}
