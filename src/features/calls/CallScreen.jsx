import { useEffect, useRef, useState } from 'react';
import { Dialog, Box, Typography, IconButton, Snackbar, Alert } from '@mui/material';
import CallRoundedIcon from '@mui/icons-material/CallRounded';
import CallEndRoundedIcon from '@mui/icons-material/CallEndRounded';
import MicRoundedIcon from '@mui/icons-material/MicRounded';
import MicOffRoundedIcon from '@mui/icons-material/MicOffRounded';
import VolumeUpRoundedIcon from '@mui/icons-material/VolumeUpRounded';
import VolumeDownRoundedIcon from '@mui/icons-material/VolumeDownRounded';
import VideocamRoundedIcon from '@mui/icons-material/VideocamRounded';
import VideocamOffRoundedIcon from '@mui/icons-material/VideocamOffRounded';
import FlipCameraAndroidRoundedIcon from '@mui/icons-material/FlipCameraAndroidRounded';
import FindlyAvatar from '../../components/common/FindlyAvatar';

const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

function Ctl({ icon, label, onClick, active, danger, ok, size = 58 }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.75, width: 76 }}>
      <IconButton
        onClick={onClick} aria-label={label}
        sx={{ width: size, height: size, color: '#fff', bgcolor: danger ? '#FF453A' : ok ? '#30D158' : active ? '#fff' : 'rgba(255,255,255,0.16)', ...(active && { color: '#111' }), '&:hover': { bgcolor: danger ? '#e63a30' : ok ? '#28b84c' : active ? '#eee' : 'rgba(255,255,255,0.26)' } }}
      >
        {icon}
      </IconButton>
      <Typography sx={{ fontSize: 12, opacity: 0.85 }}>{label}</Typography>
    </Box>
  );
}

// Экран звонка: вызов, входящий, разговор (микрофон, громкая/тихая связь, камера, завершить)
export default function CallScreen({ call, onAccept, onDecline, onHangup, onMute, onLoud, onCam, onFlip, notice, onNoticeClose }) {
  const remoteRef = useRef(null);
  const localRef = useRef(null);
  const [secs, setSecs] = useState(0);

  useEffect(() => { if (remoteRef.current) { remoteRef.current.srcObject = call?.remote || null; remoteRef.current.play?.().catch(() => {}); } }, [call?.remote]);
  useEffect(() => { if (localRef.current) localRef.current.srcObject = call?.local || null; }, [call?.local]);
  // «Громкая связь» — полная громкость, «тихая» — приглушённый звук собеседника
  useEffect(() => { if (remoteRef.current) remoteRef.current.volume = call?.loud ? 1 : 0.3; }, [call?.loud, call?.remote]);
  useEffect(() => {
    if (call?.status !== 'connected') { setSecs(0); return undefined; }
    const tick = () => setSecs(Math.floor((Date.now() - call.startedAt) / 1000));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [call?.status, call?.startedAt]);

  const toast = (
    <Snackbar open={!!notice} autoHideDuration={4000} onClose={onNoticeClose} anchorOrigin={{ vertical: 'top', horizontal: 'center' }}>
      <Alert severity="info" onClose={onNoticeClose} sx={{ borderRadius: 4 }}>{notice}</Alert>
    </Snackbar>
  );
  if (!call) return toast;

  const incoming = call.dir === 'in' && call.status === 'ringing';
  const status = call.status === 'ended' ? call.reason
    : call.status === 'connected' ? fmt(secs)
    : call.status === 'connecting' ? 'Соединение…'
    : incoming ? (call.video ? 'Входящий видеозвонок' : 'Входящий звонок')
    : 'Вызов…';
  const showVideo = call.video && call.status === 'connected';

  return (
    <>
      {toast}
      <Dialog open fullScreen disableEscapeKeyDown slotProps={{ paper: { sx: { bgcolor: '#0B0B10', color: '#fff', backgroundImage: 'radial-gradient(900px 600px at 50% -10%, rgba(67,85,185,0.55), transparent 70%)', backdropFilter: 'none', border: 'none', zIndex: 1700 } } }} sx={{ zIndex: 1700 }} aria-label="Звонок">
        <audio ref={remoteRef} autoPlay playsInline style={{ display: call.video ? 'none' : 'block', width: 0, height: 0 }} />
        {showVideo && (
          <>
            <Box component="video" ref={(el) => { remoteRef.current = el; if (el) el.srcObject = call.remote; }} autoPlay playsInline sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', bgcolor: '#000' }} />
            <Box component="video" ref={localRef} autoPlay muted playsInline sx={{ position: 'absolute', right: 14, top: 'calc(env(safe-area-inset-top, 0px) + 14px)', width: 110, height: 150, objectFit: 'cover', borderRadius: '16px', bgcolor: '#222', border: '2px solid rgba(255,255,255,0.4)', transform: 'scaleX(-1)', zIndex: 2 }} />
          </>
        )}

        <Box sx={{ position: 'relative', zIndex: 1, flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: showVideo ? 'flex-end' : 'space-between', pt: 'calc(env(safe-area-inset-top, 0px) + 64px)', pb: 'calc(env(safe-area-inset-bottom, 0px) + 36px)', px: 2 }}>
          {!showVideo && (
            <Box sx={{ textAlign: 'center' }}>
              <Box sx={{ display: 'inline-flex', borderRadius: '50%', boxShadow: call.status === 'calling' || incoming ? '0 0 0 14px rgba(255,255,255,0.08), 0 0 0 30px rgba(255,255,255,0.04)' : 'none', transition: 'box-shadow .4s' }}>
                <FindlyAvatar src={call.peer.avatar_url} name={call.peer.name} seed={call.peer.username || call.peer.id} size={132} />
              </Box>
              <Typography sx={{ fontSize: 26, fontWeight: 700, mt: 4 }}>{call.peer.name}</Typography>
              <Typography data-testid="call-status" sx={{ fontSize: 17, opacity: 0.8, mt: 0.5 }}>{status}</Typography>
            </Box>
          )}
          {showVideo && <Typography data-testid="call-status" sx={{ mb: 2, fontSize: 16, px: 1.5, py: 0.4, borderRadius: 999, bgcolor: 'rgba(0,0,0,0.45)' }}>{call.peer.name} · {status}</Typography>}

          {incoming ? (
            <Box sx={{ display: 'flex', gap: 7 }}>
              <Ctl icon={<CallEndRoundedIcon sx={{ fontSize: 30 }} />} label="Отклонить" onClick={onDecline} danger size={68} />
              <Ctl icon={<CallRoundedIcon sx={{ fontSize: 30 }} />} label="Принять" onClick={onAccept} ok size={68} />
            </Box>
          ) : call.status === 'ended' ? <Box sx={{ height: 68 }} /> : (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 2.5, rowGap: 3 }}>
              <Ctl icon={call.muted ? <MicOffRoundedIcon /> : <MicRoundedIcon />} label={call.muted ? 'Микрофон выкл.' : 'Микрофон'} onClick={onMute} active={call.muted} />
              <Ctl icon={call.loud ? <VolumeUpRoundedIcon /> : <VolumeDownRoundedIcon />} label={call.loud ? 'Громкая связь' : 'Тихая связь'} onClick={onLoud} active={!call.loud} />
              {call.video && <Ctl icon={call.camOff ? <VideocamOffRoundedIcon /> : <VideocamRoundedIcon />} label={call.camOff ? 'Камера выкл.' : 'Камера'} onClick={onCam} active={call.camOff} />}
              {call.video && <Ctl icon={<FlipCameraAndroidRoundedIcon />} label="Перевернуть" onClick={onFlip} />}
              <Ctl icon={<CallEndRoundedIcon sx={{ fontSize: 30 }} />} label="Завершить" onClick={onHangup} danger />
            </Box>
          )}
        </Box>
      </Dialog>
    </>
  );
}
