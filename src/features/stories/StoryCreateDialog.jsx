import { useEffect, useState } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, Box, ToggleButton, ToggleButtonGroup, TextField, Typography, Alert, CircularProgress, ButtonBase } from '@mui/material';
import { supabase } from '../../lib/supabaseClient';
import { STORY_HOURS, STORY_VISIBILITY, STORY_BG, loadStoryPrefs, saveStoryPrefs } from './storiesLib';

// Новый статус: фото/видео или текст; срок показа и кто смотрит выбираются здесь (и запоминаются)
export default function StoryCreateDialog({ open, onClose, myId, onPosted }) {
  const [mode, setMode] = useState('media'); // media | text
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [caption, setCaption] = useState('');
  const [bg, setBg] = useState(STORY_BG[0]);
  const [hours, setHours] = useState(24);
  const [visibility, setVisibility] = useState('friends');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open) return;
    const p = loadStoryPrefs(); setHours(p.hours); setVisibility(p.visibility);
    setFile(null); setPreview(null); setCaption(''); setErr(''); setMode('media');
  }, [open]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function pick(e) {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    if (f.size > 50 * 1024 * 1024) { setErr('Файл больше 50 МБ'); return; }
    setErr(''); setFile(f); setPreview(URL.createObjectURL(f));
  }

  async function post() {
    setBusy(true); setErr('');
    try {
      let url = ''; let type = 'text';
      if (mode === 'media') {
        if (!file) throw new Error('Выберите фото или видео');
        type = file.type.startsWith('video/') ? 'video' : 'image';
        const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
        const path = `${myId}/story-${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage.from('posts').upload(path, file, { contentType: file.type });
        if (upErr) throw new Error(upErr.message);
        url = supabase.storage.from('posts').getPublicUrl(path).data.publicUrl;
      } else if (!caption.trim()) throw new Error('Введите текст статуса');
      const { error } = await supabase.rpc('post_story', { p_url: url, p_type: type, p_caption: caption, p_bg: mode === 'text' ? bg : null, p_hours: hours, p_visibility: visibility });
      if (error) throw new Error(error.message);
      saveStoryPrefs({ hours, visibility });
      onPosted?.(); onClose();
    } catch (ex) { setErr(ex.message); }
    setBusy(false);
  }

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Новый статус</DialogTitle>
      <DialogContent>
        <ToggleButtonGroup exclusive size="small" fullWidth value={mode} onChange={(_, v) => v && setMode(v)} sx={{ mb: 1.5, mt: 0.5 }}>
          <ToggleButton value="media">Фото / видео</ToggleButton>
          <ToggleButton value="text">Текст</ToggleButton>
        </ToggleButtonGroup>
        {mode === 'media' ? (
          <Box sx={{ mb: 1.5 }}>
            <Button component="label" variant="outlined" fullWidth aria-label="Выбрать файл статуса">Выбрать фото или видео<input type="file" accept="image/*,video/*" hidden onChange={pick} /></Button>
            {preview && (file?.type.startsWith('video/')
              ? <Box component="video" src={preview} controls muted sx={{ width: '100%', maxHeight: 260, mt: 1, borderRadius: '12px', bgcolor: '#000' }} />
              : <Box component="img" src={preview} alt="" sx={{ width: '100%', maxHeight: 260, objectFit: 'contain', mt: 1, borderRadius: '12px' }} />)}
            <TextField fullWidth size="small" placeholder="Подпись (необязательно)" value={caption} onChange={(e) => setCaption(e.target.value)} sx={{ mt: 1 }} />
          </Box>
        ) : (
          <Box sx={{ mb: 1.5 }}>
            <Box sx={{ bgcolor: bg, color: '#fff', borderRadius: '16px', p: 2, minHeight: 130, display: 'flex', alignItems: 'center' }}>
              <TextField fullWidth multiline variant="standard" placeholder="Что у вас нового?" value={caption} onChange={(e) => setCaption(e.target.value)} slotProps={{ htmlInput: { maxLength: 300, 'aria-label': 'Текст статуса' }, input: { disableUnderline: true, sx: { color: '#fff', fontSize: 20, fontWeight: 600 } } }} />
            </Box>
            <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
              {STORY_BG.map((c) => <ButtonBase key={c} aria-label={`Фон ${c}`} onClick={() => setBg(c)} sx={{ width: 28, height: 28, borderRadius: '50%', bgcolor: c, outline: bg === c ? '3px solid' : 'none', outlineColor: 'text.primary', outlineOffset: 2 }} />)}
            </Box>
          </Box>
        )}
        <Typography sx={{ fontSize: 13, color: 'text.secondary', mb: 0.5 }}>Сколько показывать</Typography>
        <ToggleButtonGroup exclusive size="small" fullWidth value={hours} onChange={(_, v) => v && setHours(v)} sx={{ mb: 1.5 }} data-testid="story-hours">
          {STORY_HOURS.map((h) => <ToggleButton key={h} value={h} aria-label={`${h} часов`}>{h} ч</ToggleButton>)}
        </ToggleButtonGroup>
        <Typography sx={{ fontSize: 13, color: 'text.secondary', mb: 0.5 }}>Кто может смотреть</Typography>
        <ToggleButtonGroup exclusive size="small" fullWidth value={visibility} onChange={(_, v) => v && setVisibility(v)} data-testid="story-visibility">
          {STORY_VISIBILITY.map((v) => <ToggleButton key={v.id} value={v.id}>{v.label}</ToggleButton>)}
        </ToggleButtonGroup>
        {err && <Alert severity="error" sx={{ mt: 1.5 }}>{err}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Отмена</Button>
        <Button variant="contained" onClick={post} disabled={busy} data-testid="story-post">{busy ? <CircularProgress size={18} /> : 'Опубликовать'}</Button>
      </DialogActions>
    </Dialog>
  );
}
