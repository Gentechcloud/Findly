import { useRef, useState } from 'react';
import { Box, Typography, ButtonBase } from '@mui/material';
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import { formatSault, shade, textOn } from './walletLib';

const faceSx = (color, fg, extra) => ({
  position: 'absolute', inset: 0, borderRadius: '22px', overflow: 'hidden', color: fg, backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden',
  background: `linear-gradient(135deg, ${shade(color, 38)}, ${color} 55%, ${shade(color, -45)})`,
  boxShadow: `inset 0 1px 0 rgba(255,255,255,0.35)`, display: 'flex', flexDirection: 'column', ...extra,
});

// Копирование в буфер обмена (работает и в WebView на Android, где navigator.clipboard бывает недоступен)
async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
  } catch { /* пробуем запасной способ */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch { return false; }
}

// Карта Walt в 3D: спереди — сумма Sault и имя на карте, смахните или нажмите — сзади имя профиля и номер карты
export default function WalletCard({ color = '#4355B9', number, balance, name, holder, compact }) {
  const fg = textOn(color);
  const [flipped, setFlipped] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const drag = useRef(null);
  const [copied, setCopied] = useState(false);

  async function copyNumber(e) {
    e.stopPropagation();
    if (await copyText(number || '')) { setCopied(true); setTimeout(() => setCopied(false), 1800); }
  }

  const onDown = (e) => { drag.current = { x: e.clientX, moved: false }; };
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setTilt({ x: ((e.clientX - r.left) / r.width - 0.5) * 14, y: -((e.clientY - r.top) / r.height - 0.5) * 12 });
    if (drag.current && Math.abs(e.clientX - drag.current.x) > 40) { drag.current.moved = true; setFlipped((f) => !f); drag.current.x = e.clientX; }
  };
  const onUp = () => {
    if (drag.current && !drag.current.moved) setFlipped((f) => !f); // обычное нажатие тоже переворачивает
    drag.current = null;
  };

  return (
    <Box sx={{ width: '100%', maxWidth: 380, mx: 'auto', perspective: '1100px', filter: `drop-shadow(0 18px 26px ${color}66)` }}>
      <Box
        data-testid="wallet-card" data-flipped={flipped} role="button" tabIndex={0} aria-label={flipped ? 'Показать лицевую сторону карты' : 'Показать обратную сторону карты'}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={() => { setTilt({ x: 0, y: 0 }); drag.current = null; }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setFlipped((f) => !f); }}
        sx={{
          position: 'relative', width: '100%', aspectRatio: '1.586 / 1', transformStyle: 'preserve-3d', cursor: 'pointer', touchAction: 'pan-y', outline: 'none', userSelect: 'none',
          transform: `rotateY(${(flipped ? 180 : 0) + tilt.x}deg) rotateX(${tilt.y}deg)`, transition: drag.current ? 'transform .08s' : 'transform .6s cubic-bezier(.2,.8,.2,1)',
          WebkitTransformStyle: 'preserve-3d',
        }}
      >
        {/* лицевая сторона */}
        <Box sx={faceSx(color, fg, { p: compact ? 2 : 2.5, justifyContent: 'space-between' })}>
          <Box sx={{ position: 'absolute', right: -50, top: -50, width: 190, height: 190, borderRadius: '50%', background: 'rgba(255,255,255,0.14)' }} />
          <Box sx={{ position: 'absolute', right: 40, bottom: -80, width: 190, height: 190, borderRadius: '50%', background: 'rgba(255,255,255,0.08)' }} />
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative' }}>
            <Typography sx={{ fontSize: 22, fontWeight: 800, letterSpacing: -0.4 }}>Walt</Typography>
            <Box sx={{ width: 36, height: 26, borderRadius: '6px', background: 'linear-gradient(135deg, #F7E7A6, #C9A227)' }} />
          </Box>
          <Box sx={{ position: 'relative' }}>
            {balance != null && (
              <Typography sx={{ fontSize: compact ? 24 : 34, fontWeight: 800, lineHeight: 1.05 }}>
                {formatSault(balance)} <Box component="span" sx={{ fontSize: 15, fontWeight: 600, opacity: 0.85 }}>Sault</Box>
              </Typography>
            )}
            <Typography noWrap sx={{ mt: 1, fontSize: compact ? 14 : 17, letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: 600, opacity: 0.92 }}>{name || 'Walt'}</Typography>
          </Box>
        </Box>

        {/* обратная сторона: магнитная полоса, владелец и номер карты — нажмите на номер, чтобы скопировать */}
        <Box sx={faceSx(color, fg, { transform: 'rotateY(180deg)', justifyContent: 'space-between', pt: compact ? 2 : 3, pb: compact ? 1.5 : 2.25 })}>
          <Box sx={{ height: compact ? 30 : 42, bgcolor: 'rgba(0,0,0,0.6)' }} />
          <Box sx={{ px: compact ? 2 : 2.5 }}>
            <Typography sx={{ fontSize: 11, opacity: 0.75, letterSpacing: 1, textTransform: 'uppercase' }}>Номер карты</Typography>
            <ButtonBase
              data-testid="wallet-number" aria-label="Скопировать номер карты" onClick={copyNumber}
              onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}
              sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.25, px: 1, py: 0.5, ml: -1, borderRadius: '10px', color: 'inherit', '&:hover': { bgcolor: 'rgba(255,255,255,0.14)' } }}
            >
              <Typography sx={{ fontSize: compact ? 19 : 25, letterSpacing: 3, fontFamily: '"Roboto Mono", ui-monospace, monospace', fontWeight: 600 }}>{number || '0000-0000'}</Typography>
              {copied ? <CheckRoundedIcon sx={{ fontSize: 20 }} /> : <ContentCopyRoundedIcon sx={{ fontSize: 18, opacity: 0.8 }} />}
            </ButtonBase>
            <Typography sx={{ fontSize: 11, opacity: 0.8, minHeight: 16 }}>{copied ? 'Номер скопирован' : 'Нажмите на номер, чтобы скопировать'}</Typography>
          </Box>
          <Box sx={{ px: compact ? 2 : 2.5, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 1 }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: 10, opacity: 0.7, letterSpacing: 1, textTransform: 'uppercase' }}>Владелец</Typography>
              <Typography noWrap sx={{ fontSize: compact ? 14 : 16, fontWeight: 700 }}>{holder || name || 'Профиль'}</Typography>
            </Box>
            <Typography sx={{ fontSize: 16, fontWeight: 800, letterSpacing: -0.3, opacity: 0.9 }}>Walt</Typography>
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
