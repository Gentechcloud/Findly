import { Popover, Drawer, Box, ButtonBase, Typography } from '@mui/material';
import PhotoLibraryRoundedIcon from '@mui/icons-material/PhotoLibraryRounded';
import VideoLibraryRoundedIcon from '@mui/icons-material/VideoLibraryRounded';
import PhotoCameraRoundedIcon from '@mui/icons-material/PhotoCameraRounded';
import VideocamRoundedIcon from '@mui/icons-material/VideocamRounded';
import AttachFileRoundedIcon from '@mui/icons-material/AttachFileRounded';
import LibraryMusicRoundedIcon from '@mui/icons-material/LibraryMusicRounded';
import { isNative } from '../../native';

// На Android (приложение и браузер) выбор «фото и видео» одним окном открывает файловый менеджер, а не галерею.
// Поэтому там «Фото» и «Видео» — два отдельных пункта, и каждый открывает именно галерею.
const SPLIT_GALLERY = isNative || (typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent));

// «Прикрепить»: снизу выезжает окно (на ПК — всплывающее): Галерея / Камера / Файлы / Моя музыка
export default function AttachSheet({ open, anchorEl, isDesktop, onClose, onGallery, onPhoto, onVideo, onCamera, onVideoCamera, onFiles, onMusic }) {
  const tiles = [
    ...(SPLIT_GALLERY
      ? [
        { key: 'photo', label: 'Фото', hint: 'Из галереи, можно несколько', icon: <PhotoLibraryRoundedIcon />, color: '#7C6CFF', run: onPhoto },
        { key: 'video', label: 'Видео', hint: 'Из галереи', icon: <VideoLibraryRoundedIcon />, color: '#5B8DEF', run: onVideo },
      ]
      : [{ key: 'gallery', label: 'Галерея', hint: 'Фото и видео, можно несколько', icon: <PhotoLibraryRoundedIcon />, color: '#7C6CFF', run: onGallery }]),
    { key: 'camera', label: 'Камера', hint: 'Снять фото', icon: <PhotoCameraRoundedIcon />, color: '#FF6B6B', run: onCamera },
    ...(SPLIT_GALLERY ? [{ key: 'videocam', label: 'Снять видео', hint: 'Записать ролик камерой', icon: <VideocamRoundedIcon />, color: '#FF8A4C', run: onVideoCamera }] : []),
    { key: 'music', label: 'Моя музыка', hint: 'Треки и плейлисты', icon: <LibraryMusicRoundedIcon />, color: '#E0529C', run: onMusic },
    { key: 'files', label: 'Файлы', hint: 'Документы, архивы', icon: <AttachFileRoundedIcon />, color: '#2FB67C', run: onFiles },
  ];
  const body = (
    <Box sx={{ width: isDesktop ? 300 : '100%', maxHeight: isDesktop ? 'none' : '80dvh', overflowY: 'auto', p: 1.5, pb: isDesktop ? 1.5 : 'calc(env(safe-area-inset-bottom, 0px) + 16px)' }}>
      {!isDesktop && <Box sx={{ width: 36, height: 4, borderRadius: 2, bgcolor: 'divider', mx: 'auto', mb: 1.5 }} />}
      {tiles.map((t) => (
        <ButtonBase
          key={t.key} onClick={() => { onClose(); t.run?.(); }} aria-label={t.label}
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
