import { useState } from 'react';
import { Popover, Drawer, Box, ButtonBase, Typography, CircularProgress, Button } from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import StickerThumb from './StickerThumb';

// Панель стикеров рядом со скрепкой: вкладки наборов + сетка. Нажали — отправилось.
export default function StickerPicker({ open, anchorEl, isDesktop, packs, loading, onPick, onManage, onClose }) {
  const [tab, setTab] = useState(0);
  const pack = packs[Math.min(tab, Math.max(0, packs.length - 1))];

  const body = (
    <Box sx={{ width: isDesktop ? 360 : '100%', height: isDesktop ? 400 : 'min(55vh, 420px)', display: 'flex', flexDirection: 'column', pb: isDesktop ? 0 : 'env(safe-area-inset-bottom, 0px)' }}>
      <Box sx={{ display: 'flex', gap: 0.5, p: 1, overflowX: 'auto', borderBottom: '1px solid', borderColor: 'divider', flexShrink: 0 }}>
        {packs.map((p, i) => (
          <ButtonBase key={p.id} onClick={() => setTab(i)} aria-label={p.title} aria-pressed={i === tab} sx={{ flexShrink: 0, p: 0.5, borderRadius: '12px', bgcolor: i === tab ? 'primary.container' : 'transparent' }}>
            {p.stickers[0] ? <StickerThumb url={p.stickers[0].image_url} size={36} /> : <Typography sx={{ width: 36, textAlign: 'center' }}>🙂</Typography>}
          </ButtonBase>
        ))}
        <Box sx={{ flex: 1 }} />
        <Button size="small" onClick={() => { onClose(); onManage(); }} startIcon={<AddRoundedIcon />} sx={{ flexShrink: 0 }}>Наборы</Button>
      </Box>
      <Box sx={{ flex: 1, overflowY: 'auto', p: 1 }}>
        {loading && packs.length === 0 && <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={24} /></Box>}
        {!loading && packs.length === 0 && (
          <Box sx={{ textAlign: 'center', p: 3 }}>
            <Typography color="text.secondary" sx={{ mb: 1.5 }}>У вас пока нет стикеров.</Typography>
            <Button variant="contained" onClick={() => { onClose(); onManage(); }}>Создать набор</Button>
          </Box>
        )}
        {pack && (
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 0.5 }}>
            {pack.stickers.map((s) => (
              <ButtonBase key={s.id} onClick={() => { onPick(s); onClose(); }} aria-label={`Стикер ${s.emoji}`} sx={{ borderRadius: '12px', p: 0.5 }}>
                <StickerThumb url={s.image_url} size="100%" sx={{ aspectRatio: '1 / 1', height: 'auto' }} />
              </ButtonBase>
            ))}
          </Box>
        )}
      </Box>
    </Box>
  );

  return isDesktop ? (
    <Popover open={open} anchorEl={anchorEl} onClose={onClose} anchorOrigin={{ vertical: 'top', horizontal: 'left' }} transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}>{body}</Popover>
  ) : (
    <Drawer anchor="bottom" open={open} onClose={onClose} slotProps={{ paper: { sx: { borderRadius: '28px 28px 0 0' } } }}>{body}</Drawer>
  );
}
