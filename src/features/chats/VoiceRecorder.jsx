import { useEffect, useRef, useState } from 'react';
import { Box, IconButton, Typography, Tooltip } from '@mui/material';
import MicRoundedIcon from '@mui/icons-material/MicRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import Waveform from '../../components/common/Waveform';
import Stack from '../../components/common/Stack';

const MAX_SECONDS = 300; // 5 минут

// Телефоны (iOS Safari) не умеют webm — берём первый поддерживаемый формат
function pickAudioMime() {
  const list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  return list.find((m) => window.MediaRecorder?.isTypeSupported?.(m)) || '';
}
export const extForMime = (mime) => (mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm');

function micError(e) {
  if (!navigator.mediaDevices?.getUserMedia) return 'Микрофон доступен только на защищённых страницах (https) и в приложении.';
  if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') return 'Нет доступа к микрофону. Разрешите его в настройках браузера или приложения.';
  if (e?.name === 'NotFoundError') return 'Микрофон не найден.';
  return 'Не удалось начать запись: ' + (e?.message || 'неизвестная ошибка');
}

// Нажали на микрофон — запись пошла; ✓ отправляет, ✕ отменяет.
// (Раньше запись шла только пока кнопка удерживается — на телефонах долгое нажатие перехватывал браузер.)
export default function VoiceRecorder({ onRecorded, onRecordingChange, onError }) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [liveLevels, setLiveLevels] = useState([]);

  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const levelsRef = useRef([]);
  const audioCtxRef = useRef(null);
  const timerRef = useRef(null);
  const meterRef = useRef(null);
  const cancelledRef = useRef(false);
  const startTimeRef = useRef(0);
  const startingRef = useRef(false);
  const cb = useRef({});
  cb.current = { onRecorded, onError };

  useEffect(() => { onRecordingChange?.(recording); }, [recording]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { cancelledRef.current = true; teardown(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function teardown() {
    clearInterval(timerRef.current);
    clearInterval(meterRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    try { audioCtxRef.current?.close(); } catch { /* уже закрыт */ }
    audioCtxRef.current = null;
  }

  async function startRecording() {
    if (recording || startingRef.current) return;
    startingRef.current = true;
    cancelledRef.current = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = []; levelsRef.current = [];
      setLiveLevels([]); setSeconds(0);

      const mime = pickAudioMime();
      const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      recorderRef.current = recorder;
      recorder.ondataavailable = (e) => { if (e.data?.size > 0) chunksRef.current.push(e.data); };
      recorder.start(250);
      startTimeRef.current = Date.now();
      setRecording(true);

      // Индикатор громкости — приятное дополнение: если он не заработал, запись всё равно идёт
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        const ctx = new AudioCtx();
        ctx.resume?.();
        audioCtxRef.current = ctx;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        ctx.createMediaStreamSource(stream).connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        meterRef.current = setInterval(() => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v; }
          const level = Math.min(1, Math.sqrt(sum / data.length) * 4);
          levelsRef.current.push(level);
          setLiveLevels((prev) => [...prev.slice(-59), level]);
        }, 120);
      } catch { /* без индикатора */ }

      timerRef.current = setInterval(() => {
        const s = Math.round((Date.now() - startTimeRef.current) / 1000);
        setSeconds(Math.min(s, MAX_SECONDS));
        if (s >= MAX_SECONDS) stopRecording(false);
      }, 500);
    } catch (e) {
      teardown();
      cb.current.onError?.(micError(e));
    } finally {
      startingRef.current = false;
    }
  }

  function stopRecording(cancelled) {
    cancelledRef.current = cancelled;
    const recorder = recorderRef.current;
    recorderRef.current = null;
    const finish = () => {
      teardown();
      setRecording(false);
      if (cancelledRef.current) return;
      const type = (recorder?.mimeType || pickAudioMime() || 'audio/webm').split(';')[0];
      const blob = new Blob(chunksRef.current, { type });
      const secs = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
      if (blob.size > 0) cb.current.onRecorded?.(blob, secs, downsample(levelsRef.current, 32), type);
    };
    if (!recorder || recorder.state === 'inactive') { finish(); return; }
    recorder.onstop = finish;
    recorder.stop();
  }

  function downsample(levels, bars) {
    if (levels.length === 0) return Array(bars).fill(0.3);
    const size = Math.max(1, Math.floor(levels.length / bars));
    return Array.from({ length: bars }, (_, i) => {
      const chunk = levels.slice(i * size, (i + 1) * size);
      const avg = chunk.length ? chunk.reduce((a, b) => a + b, 0) / chunk.length : 0.2;
      return Math.max(0.15, avg);
    });
  }

  if (!recording) {
    return (
      <Tooltip title="Записать голосовое">
        <IconButton onClick={startRecording} aria-label="Записать голосовое" onContextMenu={(e) => e.preventDefault()} sx={{ touchAction: 'manipulation' }}>
          <MicRoundedIcon />
        </IconButton>
      </Tooltip>
    );
  }

  return (
    <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', minWidth: 0 }} onContextMenu={(e) => e.preventDefault()}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ flex: 1, px: 1, minWidth: 0 }}>
        <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: 'error.main', flexShrink: 0, animation: 'pulse 1s infinite' }} />
        <Typography variant="labelMedium" sx={{ minWidth: 40 }}>
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
        </Typography>
        <Box sx={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
          <Waveform levels={liveLevels.slice(-32)} height={28} color="error.main" />
        </Box>
        <Tooltip title="Отменить">
          <IconButton size="small" onClick={() => stopRecording(true)} aria-label="Отменить запись"><CloseRoundedIcon fontSize="small" /></IconButton>
        </Tooltip>
        <Tooltip title="Отправить голосовое">
          <IconButton
            size="small" onClick={() => stopRecording(false)} aria-label="Отправить голосовое"
            sx={{ bgcolor: 'primary.main', color: 'primary.contrastText', '&:hover': { bgcolor: 'primary.main' } }}
          >
            <CheckRoundedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>
    </Box>
  );
}
