import { useRef, useState } from 'react';
import { Box } from '@mui/material';
import ReplyRoundedIcon from '@mui/icons-material/ReplyRounded';

const TRIGGER = 48; // на сколько нужно потянуть (px), чтобы сработал ответ

// Смахивание сообщения вправо или влево = «ответить» (как в Telegram).
// Вертикальная прокрутка не мешает: жест считается горизонтальным, только если палец ушёл заметно вбок.
export default function SwipeToReply({ onReply, disabled, children, sx }) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef(null);
  const lock = useRef(null);
  const dxRef = useRef(0);

  function reset() {
    start.current = null;
    lock.current = null;
    dxRef.current = 0;
    setDragging(false);
    setDx(0);
  }

  function onTouchStart(e) {
    if (disabled || !e.touches?.length) return;
    const t = e.touches[0];
    start.current = { x: t.clientX, y: t.clientY };
    lock.current = null;
  }

  function onTouchMove(e) {
    if (!start.current || !e.touches?.length) return;
    const t = e.touches[0];
    const mx = t.clientX - start.current.x;
    const my = t.clientY - start.current.y;
    if (!lock.current) {
      if (Math.abs(mx) > 12 && Math.abs(mx) > Math.abs(my) * 1.6) lock.current = 'h';
      else if (Math.abs(my) > 12) lock.current = 'v';
      else return;
    }
    if (lock.current === 'h') {
      const v = Math.max(-96, Math.min(96, mx * 0.6));
      dxRef.current = v;
      setDragging(true);
      setDx(v);
    }
  }

  function onTouchEnd() {
    const triggered = lock.current === 'h' && Math.abs(dxRef.current) >= TRIGGER;
    reset();
    if (triggered) onReply?.();
  }

  const progress = Math.min(1, Math.abs(dx) / TRIGGER);
  return (
    <Box
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={reset}
      sx={{ position: 'relative', touchAction: 'pan-y', ...sx }}
    >
      <Box
        aria-hidden
        sx={{
          position: 'absolute', top: '50%', transform: `translateY(-50%) scale(${0.6 + progress * 0.4})`,
          [dx >= 0 ? 'left' : 'right']: -34, opacity: progress, width: 28, height: 28, borderRadius: '50%',
          bgcolor: 'action.selected', color: 'text.secondary', display: 'flex', alignItems: 'center', justifyContent: 'center',
          pointerEvents: 'none',
        }}
      >
        <ReplyRoundedIcon sx={{ fontSize: 18, transform: dx < 0 ? 'scaleX(-1)' : 'none' }} />
      </Box>
      <Box sx={{ transform: `translateX(${dx}px)`, transition: dragging ? 'none' : 'transform .22s cubic-bezier(0.2,0.8,0.2,1)' }}>
        {children}
      </Box>
    </Box>
  );
}
