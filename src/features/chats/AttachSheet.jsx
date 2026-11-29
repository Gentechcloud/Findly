import { Popover, Drawer, Box, ButtonBase, Typography } from '@mui/material';
import PhotoLibraryRoundedIcon from '@mui/icons-material/PhotoLibraryRounded';
import PhotoCameraRoundedIcon from '@mui/icons-material/PhotoCameraRounded';
import AttachFileRoundedIcon from '@mui/icons-material/AttachFileRounded';

// «Прикрепить»: снизу выезжает окно (на ПК — всплывающее): Галерея / Камера / Файлы (скрепка)
export default function AttachSheet({ open, anchorEl, isDesktop, onClose, onGallery, onCamera, onFiles }) {
  const tiles = [
    { key: 'gallery', label: 'Галерея', hint: 'Фото и видео, можно несколько', icon: <PhotoLibraryRoundedIcon />, color: '#7C6CFF', run: onGallery },
    { key: 'camera', label: 'Камера', hint: 'Снять фото или видео', icon: <PhotoCameraRoundedIcon />, color: '#FF6B6B', run: onCamera },
    { key: 'files', label: 'Файлы', hint: 'Документы, музыка, архивы', icon: <AttachFileRoundedIcon />, color: '#2FB67C', run: onFiles },
  ];
  const body = (
    <Box sx={{ width: isDesktop ? 300 : '100%', p: 1.5, pb: isDesktop ? 1.5 : 'calc(env(safe-area-inset-bottom, 0px) + 16px)' }}>
      {!isDesktop && <Box sx={{ width: 36, height: 4, borderRadius: 2, bgcolor: 'divider', mx: 'auto', mb: 1.5 }} />}
      {tiles.map((t) => (
        <ButtonBase
          key={t.key} onClick={() => { onClose(); t.run(); }} aria-label={t.label}
          sx={{ display: 'flex', width: '100%', justifyContent: 'flex-start', gap: 1.75, p: 1.25, borderRadius: '16px', textAlign: 'left' }}
        >
          <Box sx={{ width: 44, height: 44, borderRadius: '14px', bgcolor: t.color, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{t.icon}</Box>
          <Box>
            <Typography variant="titleMedium">{t.label}</Typography>
            <Typography variant="bodySmall" color="text.secondary">{t.hint}</Typography>
          </Box>
        </ButtonBase>
      ))}
    </Box>
  );
  return isDesktop ? (
    <Popover open={open} anchorEl={anchorEl} onClose={onClose} anchorOrigin={{ vertical: 'top', horizontal: 'left' }} transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}>{body}</Popover>
  ) : (
    <Drawer anchor="bottom" open={open} onClose={onClose} slotProps={{ paper: { sx: { borderRadius: '28px 28px 0 0' } } }}>{body}</Drawer>
  );
}
