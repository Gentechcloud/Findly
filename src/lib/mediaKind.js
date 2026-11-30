// На телефонах галерея часто отдаёт файл с пустым type (например .mov/.heic) — тогда определяем по расширению
const VIDEO_EXT = /\.(mp4|m4v|mov|webm|3gp|3g2|mkv|avi)$/i;
const IMAGE_EXT = /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp)$/i;

export const isVideoFile = (f) => !!f && (f.type?.startsWith('video/') || (!f.type && VIDEO_EXT.test(f.name || '')));
export const isImageFile = (f) => !!f && (f.type?.startsWith('image/') || (!f.type && IMAGE_EXT.test(f.name || '')));
export const isMediaFile = (f) => isVideoFile(f) || isImageFile(f);
export const isHeic = (f) => /heic|heif/i.test(f?.type || '') || /\.(heic|heif)$/i.test(f?.name || '');

const MIME_BY_EXT = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', '3gp': 'video/3gpp', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', heif: 'image/heif', avif: 'image/avif' };
// Если телефон не указал тип файла — проставляем по расширению, иначе хранилище отдаст файл как «двоичный» и он не проиграется
export function withType(f) {
  if (!f || f.type) return f;
  const t = MIME_BY_EXT[(f.name.split('.').pop() || '').toLowerCase()];
  return t ? new File([f], f.name, { type: t }) : f;
}
