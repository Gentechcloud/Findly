import { useEffect, useRef, useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, Box, TextField, Typography, Alert, useMediaQuery,
} from '@mui/material';
import PhotoCameraRoundedIcon from '@mui/icons-material/PhotoCameraRounded';
import PhotoLibraryRoundedIcon from '@mui/icons-material/PhotoLibraryRounded';
import { supabase } from '../../lib/supabaseClient';
import Stack from '../../components/common/Stack';
import { useBackHandler } from '../../native';

const MAX_VIDEO_SECONDS = 30;
const MAX_BYTES = 50 * 1024 * 1024;

function readVideoDuration(url) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => resolve(v.duration);
    v.onerror = () => reject(new Error('Не удалось прочитать видео'));
    v.src = url;
  });
}

// Публикация фото или видео (до 30 секунд) на свою страницу
export default function PublishPostDialog({ open, onClose, myId, onPublished }) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [kind, setKind] = useState(null);       // 'image' | 'video'
  const [duration, setDuration] = useState(null);
  const [caption, setCaption] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const galleryRef = useRef(null);
  const cameraRef = useRef(null);
  useBackHandler(open, onClose);

  useEffect(() => {
    if (!open) return;
    setFile(null); setPreview(null); setKind(null); setDuration(null); setCaption(''); setError(''); setBusy(false);
  }, [open]);

  async function pick(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setError('');
    const isVideo = f.type.startsWith('video/');
    const isImage = f.type.startsWith('image/');
    if (!isVideo && !isImage) { setError('Можно публиковать только фото или видео.'); return; }
    if (f.size > MAX_BYTES) { setError('Файл больше 50 МБ — на бесплатном тарифе Supabase это максимум.'); return; }
    const url = URL.createObjectURL(f);
    if (isVideo) {
      try {
        const d = await readVideoDuration(url);
        if (d > MAX_VIDEO_SECONDS + 0.5) {
          URL.revokeObjectURL(url);
          setError(`Видео длиннее ${MAX_VIDEO_SECONDS} секунд (у вас ${Math.round(d)} с). Обрежьте его и попробуйте снова.`);
          return;
        }
        setDuration(Math.max(1, Math.round(d)));
      } catch (err) { URL.revokeObjectURL(url); setError(err.message); return; }
    } else {
      setDuration(null);
    }
    setFile(f); setPreview(url); setKind(isVideo ? 'video' : 'image');
  }

  async function publish() {
    if (!file) return;
    setBusy(true); setError('');
    const ext = (file.name.split('.').pop() || (kind === 'video' ? 'mp4' : 'jpg')).toLowerCase();
    const path = `${myId}/${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await supabase.storage.from('posts').upload(path, file, { contentType: file.type });
    if (upErr) {
      setBusy(false);
      setError(upErr.message === 'Failed to fetch'
        ? 'Нет соединения с хранилищем. Проверьте интернет и что в Supabase есть бакет «posts» (перезалейте supabase-setup.sql).'
        : 'Не удалось загрузить файл: ' + upErr.message);
      return;
    }
    const { data: pub } = supabase.storage.from('posts').getPublicUrl(path);
    const { error: insErr } = await supabase.from('profile_posts').insert({
      user_id: myId, media_type: kind, media_url: pub.publicUrl, caption: caption.trim() || null, duration_seconds: duration,
    });
    setBusy(false);
    if (insErr) { setError(insErr.message); return; }
    onPublished?.();
    onClose();
  }

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullScreen={!isDesktop} fullWidth maxWidth="xs">
      <DialogTitle>Новая публикация</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 0.5 }}>
          {error && <Alert severity="error" sx={{ borderRadius: 3 }}>{error}</Alert>}

          {preview ? (
            <Box sx={{ borderRadius: '14px', overflow: 'hidden', bgcolor: '#000', display: 'flex', justifyContent: 'center' }}>
              {kind === 'video'
                ? <Box component="video" src={preview} controls playsInline sx={{ width: '100%', maxHeight: 360 }} />
                : <Box component="img" src={preview} alt="" sx={{ width: '100%', maxHeight: 360, objectFit: 'contain' }} />}
            </Box>
          ) : (
            <Box sx={{ border: '2px dashed', borderColor: 'divider', borderRadius: '14px', p: 3, textAlign: 'center' }}>
              <Typography variant="bodyMedium" color="text.secondary" sx={{ mb: 1.5 }}>
                Выберите фото или видео (до {MAX_VIDEO_SECONDS} секунд)
              </Typography>
              <Stack direction="row" spacing={1} justifyContent="center">
                <Button variant="outlined" startIcon={<PhotoLibraryRoundedIcon />} onClick={() => galleryRef.current?.click()}>Из галереи</Button>
                <Button variant="outlined" startIcon={<PhotoCameraRoundedIcon />} onClick={() => cameraRef.current?.click()}>Снять</Button>
              </Stack>
            </Box>
          )}
          <input ref={galleryRef} type="file" accept="image/*,video/*" hidden onChange={pick} />
          <input ref={cameraRef} type="file" accept="image/*,video/*" capture="environment" hidden onChange={pick} />

          {preview && (
            <Button size="small" onClick={() => galleryRef.current?.click()} sx={{ alignSelf: 'flex-start' }}>Выбрать другой файл</Button>
          )}
          <TextField label="Подпись (необязательно)" value={caption} onChange={(e) => setCaption(e.target.value)} multiline maxRows={4} fullWidth />
          <Typography variant="bodySmall" color="text.secondary">
            За каждую публикацию вы получаете +1,5 к рейтингу. Лайк под ней даёт +10, дизлайк — −12.
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}>
        <Button onClick={onClose} disabled={busy}>Отмена</Button>
        <Button variant="contained" onClick={publish} disabled={!file || busy}>{busy ? 'Публикуем...' : 'Опубликовать'}</Button>
      </DialogActions>
    </Dialog>
  );
}
