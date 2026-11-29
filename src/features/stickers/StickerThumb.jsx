import { Box } from '@mui/material';
import { isVideoUrl } from './stickerLib';

// Картинка/GIF или короткое видео-стикер (видео играет без звука по кругу; звук — отдельно)
export default function StickerThumb({ url, size = 72, sx }) {
  const common = { width: size, height: size, objectFit: 'contain', display: 'block', borderRadius: '12px', ...sx };
  if (isVideoUrl(url)) return <Box component="video" src={url} autoPlay loop muted playsInline sx={common} />;
  return <Box component="img" src={url} alt="" loading="lazy" sx={common} />;
}
