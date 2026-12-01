import { useRef, useState } from 'react';
import { Box, Typography } from '@mui/material';

// Кружок в чате: крутится без звука; нажали — играет со звуком с начала, ещё раз — пауза
export default function VideoNoteMessage({ message }) {
  const ref = useRef(null);
  const [sound, setSound] = useState(false);
  const [progress, setProgress] = useState(0);
  const R = 48; const C = 2 * Math.PI * R;

  function tap(e) {
    e.stopPropagation();
    const v = ref.current;
    if (!v) return;
    if (!sound) { v.muted = false; v.loop = false; v.currentTime = 0; v.play().catch(() => {}); setSound(true); return; }
    if (v.paused) v.play().catch(() => {}); else v.pause();
  }
  function ended() {
    const v = ref.current;
    v.muted = true; v.loop = true; setSound(false); setProgress(0); v.play().catch(() => {});
  }

  return (
    <Box onClick={tap} role="button" aria-label="Видеосообщение" sx={{ position: 'relative', width: 210, height: 210, cursor: 'pointer', WebkitTapHighlightColor: 'transparent' }}>
      <Box
        component="video" ref={ref} src={message.attachment_url} autoPlay muted loop playsInline preload="metadata"
        onTimeUpdate={(e) => setProgress(sound && e.currentTarget.duration ? e.currentTarget.currentTime / e.currentTarget.duration : 0)} onEnded={ended}
        sx={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover', bgcolor: '#000', display: 'block' }}
      />
      {sound && (
        <svg viewBox="0 0 100 100" style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)', pointerEvents: 'none' }}>
          <circle cx="50" cy="50" r={R} fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth="2.4" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - progress)} />
        </svg>
      )}
      {!sound && message.duration_seconds ? (
        <Typography sx={{ position: 'absolute', left: 10, bottom: 8, px: 0.9, py: 0.1, borderRadius: 999, bgcolor: 'rgba(0,0,0,0.55)', color: '#fff', fontSize: 12 }}>
          0:{String(message.duration_seconds).padStart(2, '0')}
        </Typography>
      ) : null}
    </Box>
  );
}
