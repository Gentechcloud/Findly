import { useEffect, useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, Box, TextField, Alert, IconButton, CircularProgress, useMediaQuery,
} from '@mui/material';
import PhotoCameraRoundedIcon from '@mui/icons-material/PhotoCameraRounded';
import { supabase } from '../../lib/supabaseClient';
import FindlyAvatar from '../../components/common/FindlyAvatar';
import Stack from '../../components/common/Stack';
import { useBackHandler } from '../../native';

// Редактирование своего профиля: аватар, имя, фамилия, «о себе»
export default function EditProfileDialog({ open, onClose, profile, username, myId, onSaved }) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [bio, setBio] = useState('');
  const [avatar, setAvatar] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  useBackHandler(open, onClose);

  useEffect(() => {
    if (!open) return;
    setFirst(profile?.first_name || ''); setLast(profile?.last_name || ''); setBio(profile?.bio || '');
    setAvatar(profile?.avatar_url || null); setErr('');
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handlePick(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) { setErr('Файл слишком большой (максимум 8 МБ).'); return; }
    setUploading(true); setErr('');
    const ext = file.name.split('.').pop() || 'jpg';
    const path = `${myId}/avatar.${ext}`;
    const { error: uploadError } = await supabase.storage.from('avatars').upload(path, file, { upsert: true, contentType: file.type || 'image/jpeg' });
    if (uploadError) {
      setUploading(false);
      setErr(uploadError.message === 'Failed to fetch'
        ? 'Нет соединения с хранилищем Supabase. Проверьте интернет и что бакет "avatars" создан (Supabase → Storage).'
        : uploadError.message);
      return;
    }
    const url = `${supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl}?t=${Date.now()}`;
    await supabase.from('profiles').update({ avatar_url: url }).eq('id', myId);
    setAvatar(url);
    setUploading(false);
    onSaved?.();
  }

  async function save() {
    setErr('');
    if (!first.trim() || !last.trim()) { setErr('Имя и фамилия обязательны — оставить пустым нельзя.'); return; }
    setSaving(true);
    const { error } = await supabase.from('profiles')
      .update({ first_name: first.trim(), last_name: last.trim(), bio: bio.trim() || null }).eq('id', myId);
    setSaving(false);
    if (error) { setErr(error.message); return; }
    onSaved?.();
    onClose();
  }

  return (
    <Dialog open={open} onClose={onClose} fullScreen={!isDesktop} fullWidth maxWidth="xs">
      <DialogTitle>Редактировать профиль</DialogTitle>
      <DialogContent>
        <Stack spacing={2} alignItems="center" sx={{ mt: 0.5 }}>
          <Box sx={{ position: 'relative' }}>
            <FindlyAvatar src={avatar} name={`${first} ${last}`} seed={username} size={96} />
            <IconButton component="label" size="small" aria-label="Сменить фото"
              sx={{ position: 'absolute', bottom: 0, right: 0, bgcolor: 'primary.main', color: 'primary.contrastText', '&:hover': { bgcolor: 'primary.main' } }}>
              <PhotoCameraRoundedIcon fontSize="small" />
              <input type="file" accept="image/*" hidden onChange={handlePick} />
            </IconButton>
          </Box>
          {uploading && <CircularProgress size={20} />}
          {err && <Alert severity="error" sx={{ borderRadius: 3, width: '100%' }}>{err}</Alert>}
          <TextField label="Имя" value={first} onChange={(e) => setFirst(e.target.value)} size="small" fullWidth />
          <TextField label="Фамилия" value={last} onChange={(e) => setLast(e.target.value)} size="small" fullWidth />
          <TextField label="О себе" value={bio} onChange={(e) => setBio(e.target.value)} size="small" fullWidth multiline minRows={2} maxRows={5} />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}>
        <Button onClick={onClose}>Отмена</Button>
        <Button variant="contained" onClick={save} disabled={saving}>{saving ? 'Сохраняем...' : 'Сохранить'}</Button>
      </DialogActions>
    </Dialog>
  );
}
