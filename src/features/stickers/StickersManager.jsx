import { useEffect, useRef, useState } from 'react';
import {
  Dialog, Box, Typography, IconButton, Button, ButtonBase, TextField, Switch, Alert, Slider, ToggleButton, ToggleButtonGroup,
  DialogTitle, DialogContent, DialogActions, CircularProgress, useMediaQuery,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import ShareRoundedIcon from '@mui/icons-material/ShareRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import VolumeUpRoundedIcon from '@mui/icons-material/VolumeUpRounded';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import { supabase } from '../../lib/supabaseClient';
import { buildLink, copyText } from '../../lib/links';
import { useBackHandler } from '../../native';
import FEdit from '../fedit/FEdit';
import { isMediaFile, withType } from '../../lib/mediaKind';
import Stack from '../../components/common/Stack';
import StickerThumb from './StickerThumb';
import { useStickerPacks, stickerSoundEnabled, setStickerSoundEnabled, playStickerSound } from './stickerLib';

const MAX_BYTES = 2 * 1024 * 1024; // лимит хранилища стикеров
const extOf = (f) => (f.name.split('.').pop() || 'bin').toLowerCase().slice(0, 5);

// Окно «Добавить стикер»: картинка/GIF/видео до 5 секунд + звук (из видео, свой или без звука)
function AddStickerDialog({ open, file, kind, myId, pack, onClose, onAdded }) {
  const [audioMode, setAudioMode] = useState('none'); // none | video | custom
  const [audioFile, setAudioFile] = useState(null);
  const [audioDur, setAudioDur] = useState(0);
  const [start, setStart] = useState(0);
  const [emoji, setEmoji] = useState('🙂');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const preview = useRef('');
  const audioUrl = useRef('');
  const [, force] = useState(0);

  useEffect(() => {
    if (!open || !file) return undefined;
    preview.current = URL.createObjectURL(file);
    setAudioMode(kind === 'video' ? 'video' : 'none'); setAudioFile(null); setStart(0); setEmoji('🙂'); setError(''); setBusy(false);
    force((n) => n + 1);
    return () => { URL.revokeObjectURL(preview.current); if (audioUrl.current) URL.revokeObjectURL(audioUrl.current); };
  }, [open, file, kind]);

  function pickAudio(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!f.type.startsWith('audio/')) { setError('Выберите аудиофайл.'); return; }
    if (f.size > MAX_BYTES) { setError('Звук больше 2 МБ — выберите файл поменьше.'); return; }
    if (audioUrl.current) URL.revokeObjectURL(audioUrl.current);
    audioUrl.current = URL.createObjectURL(f);
    const a = new Audio(audioUrl.current);
    a.onloadedmetadata = () => setAudioDur(a.duration || 0);
    setAudioFile(f); setAudioMode('custom'); setStart(0); setError('');
  }

  function previewSound() {
    const url = audioMode === 'custom' ? audioUrl.current : audioMode === 'video' ? preview.current : null;
    if (url) playStickerSound({ id: `preview-${Date.now()}`, url, start: audioMode === 'custom' ? start : 0, force: true });
  }

  async function save() {
    setBusy(true); setError('');
    try {
      const up = async (f, ct) => {
        const path = `${myId}/${crypto.randomUUID()}.${extOf(f)}`;
        const { error: e } = await supabase.storage.from('stickers').upload(path, f, { contentType: ct || f.type });
        if (e) throw new Error('Не удалось загрузить: ' + e.message);
        return supabase.storage.from('stickers').getPublicUrl(path).data.publicUrl;
      };
      const imageUrl = await up(file);
      let soundUrl = null; let soundStart = 0;
      if (audioMode === 'video' && kind === 'video') soundUrl = imageUrl;
      if (audioMode === 'custom' && audioFile) { soundUrl = await up(audioFile); soundStart = start; }
      const { error: insErr } = await supabase.from('stickers').insert({
        pack_id: pack.id, owner_id: myId, image_url: imageUrl, media_type: kind === 'video' ? 'video' : 'image',
        sound_url: soundUrl, sound_start: soundStart, emoji: emoji || '🙂', position: pack.stickers.length,
      });
      if (insErr) throw new Error(insErr.message);
      onAdded?.();
      onClose();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="xs">
      <DialogTitle>Новый стикер</DialogTitle>
      <DialogContent>
        <Stack spacing={2} alignItems="center">
          {preview.current && <StickerThumb url={preview.current} size={140} sx={{ bgcolor: 'action.hover' }} />}
          <Box sx={{ width: '100%' }}>
            <Typography variant="labelLarge" sx={{ display: 'block', mb: 0.75 }}>Звук (до 5 секунд, играет один раз)</Typography>
            <ToggleButtonGroup exclusive size="small" fullWidth value={audioMode} onChange={(_, v) => v && setAudioMode(v)}>
              <ToggleButton value="none">Без звука</ToggleButton>
              {kind === 'video' && <ToggleButton value="video">Из видео</ToggleButton>}
              <ToggleButton value="custom" disabled={!audioFile}>Свой</ToggleButton>
            </ToggleButtonGroup>
            <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
              <Button size="small" component="label">Выбрать аудио<input type="file" accept="audio/*" hidden onChange={pickAudio} /></Button>
              {audioMode !== 'none' && <Button size="small" startIcon={<PlayArrowRoundedIcon />} onClick={previewSound}>Прослушать</Button>}
            </Stack>
            {audioMode === 'custom' && audioDur > 5 && (
              <Box sx={{ mt: 1 }}>
                <Typography variant="bodySmall" color="text.secondary">Начало фрагмента: {start.toFixed(1)} с</Typography>
                <Slider min={0} max={Math.max(0, audioDur - 5)} step={0.1} value={start} onChange={(_, v) => setStart(v)} aria-label="Начало звука" />
              </Box>
            )}
          </Box>
          <TextField label="Эмодзи" size="small" value={emoji} onChange={(e) => setEmoji(e.target.value.slice(0, 4))} sx={{ width: 120, alignSelf: 'flex-start' }} />
          {error && <Alert severity="error" sx={{ width: '100%', borderRadius: 3 }}>{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={busy}>Отмена</Button>
        <Button variant="contained" onClick={save} disabled={busy}>{busy ? 'Сохраняем…' : 'Добавить'}</Button>
      </DialogActions>
    </Dialog>
  );
}

// Настройки → Стикеры: мои наборы, создание наборов и стикеров, звук
export default function StickersManager({ open, onClose, myId }) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  const { packs, loading, reload } = useStickerPacks(myId, open);
  const [openId, setOpenId] = useState(null);
  const [soundOn, setSoundOn] = useState(stickerSoundEnabled());
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [picked, setPicked] = useState(null); // { file, kind } — готов к добавлению
  const [editing, setEditing] = useState(null); // файл в fEdit
  const fileRef = useRef(null);

  useBackHandler(open, () => { if (openId) setOpenId(null); else onClose(); });
  const pack = packs.find((p) => p.id === openId);
  const isOwn = pack?.owner_id === myId;

  function toggleSound(v) { setSoundOn(v); setStickerSoundEnabled(v); }

  async function createPack() {
    const title = newTitle.trim();
    if (!title) return;
    setError('');
    const { data, error: e } = await supabase.from('sticker_packs').insert({ owner_id: myId, title }).select('id').single();
    if (e) { setError(e.message); return; }
    await supabase.from('user_sticker_packs').insert({ user_id: myId, pack_id: data.id });
    setCreating(false); setNewTitle('');
    await reload();
    setOpenId(data.id);
  }

  function pickFile(e) {
    const f = withType(e.target.files?.[0]);
    e.target.value = '';
    if (!f) return;
    setError('');
    const isGif = f.type === 'image/gif';
    if (!isMediaFile(f)) { setError('Нужна картинка, GIF или короткое видео.'); return; }
    if (f.size > 50 * 1024 * 1024) { setError('Файл слишком большой.'); return; }
    if (isGif) {
      if (f.size > MAX_BYTES) { setError('GIF больше 2 МБ — сожмите или выберите покороче (стикер — до 5 секунд).'); return; }
      setPicked({ file: f, kind: 'image' });
    } else setEditing(f); // фото/видео — сначала fEdit: кадр квадратом, обрезка видео до 5 секунд
  }

  async function removeSticker(s) {
    await supabase.from('stickers').delete().eq('id', s.id);
    reload();
  }
  async function removePack() {
    if (isOwn) await supabase.from('sticker_packs').delete().eq('id', pack.id);
    else await supabase.from('user_sticker_packs').delete().eq('user_id', myId).eq('pack_id', pack.id);
    setOpenId(null); reload();
  }

  return (
    <Dialog open={open} onClose={onClose} fullScreen={!isDesktop} fullWidth maxWidth="sm">
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, pt: 'calc(env(safe-area-inset-top, 0px) + 8px)', pb: 1 }}>
        <IconButton onClick={() => (pack ? setOpenId(null) : onClose())} aria-label={pack ? 'Назад' : 'Закрыть'}>
          {pack ? <ArrowBackRoundedIcon /> : <CloseRoundedIcon />}
        </IconButton>
        <Typography variant="titleLarge" sx={{ flex: 1 }} noWrap>{pack ? pack.title : 'Стикеры'}</Typography>
        {pack && (
          <IconButton aria-label="Поделиться набором" onClick={async () => setInfo((await copyText(buildLink('sticker', pack.share_code))) ? 'Ссылка на набор скопирована' : 'Не удалось скопировать')}>
            <ShareRoundedIcon />
          </IconButton>
        )}
      </Box>

      <Box sx={{ px: 2, pb: 3, overflowY: 'auto', flex: 1 }}>
        {error && <Alert severity="error" sx={{ mb: 1.5, borderRadius: 3 }} onClose={() => setError('')}>{error}</Alert>}
        {info && <Alert severity="success" sx={{ mb: 1.5, borderRadius: 3 }} onClose={() => setInfo('')}>{info}</Alert>}

        {!pack ? (
          <>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1.5, mb: 2, borderRadius: '16px', bgcolor: (t) => t.m3.surface1 }}>
              <VolumeUpRoundedIcon color="action" />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="titleMedium">Звуки стикеров</Typography>
                <Typography variant="bodySmall" color="text.secondary">Выключите, чтобы стикеры приходили без звука</Typography>
              </Box>
              <Switch checked={soundOn} onChange={(e) => toggleSound(e.target.checked)} slotProps={{ input: { 'aria-label': 'Звуки стикеров' } }} />
            </Box>

            <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setCreating(true)} sx={{ mb: 2 }}>Создать набор</Button>
            {loading && packs.length === 0 && <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}><CircularProgress size={24} /></Box>}
            {!loading && packs.length === 0 && (
              <Typography color="text.secondary">Наборов пока нет. Создайте свой или откройте ссылку на чужой набор — он добавится сам.</Typography>
            )}
            <Stack spacing={1}>
              {packs.map((p) => (
                <ButtonBase key={p.id} onClick={() => setOpenId(p.id)} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1.25, borderRadius: '16px', bgcolor: (t) => t.m3.surface1, textAlign: 'left', justifyContent: 'flex-start' }}>
                  <Box sx={{ display: 'flex', gap: 0.5, flexShrink: 0 }}>
                    {p.stickers.slice(0, 3).map((s) => <StickerThumb key={s.id} url={s.image_url} size={44} />)}
                    {p.stickers.length === 0 && <Box sx={{ width: 44, height: 44, borderRadius: '12px', bgcolor: 'action.hover' }} />}
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="titleMedium" noWrap>{p.title}</Typography>
                    <Typography variant="bodySmall" color="text.secondary">{p.stickers.length} стикеров{p.owner_id === myId ? ' · ваш набор' : ''}</Typography>
                  </Box>
                </ButtonBase>
              ))}
            </Stack>
          </>
        ) : (
          <>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))', gap: 1, mb: 2 }}>
              {pack.stickers.map((s) => (
                <Box key={s.id} sx={{ position: 'relative' }}>
                  <StickerThumb url={s.image_url} size="100%" sx={{ aspectRatio: '1 / 1', height: 'auto', bgcolor: 'action.hover' }} />
                  {s.sound_url && <VolumeUpRoundedIcon sx={{ position: 'absolute', left: 4, bottom: 4, fontSize: 16, color: '#fff', filter: 'drop-shadow(0 0 2px rgba(0,0,0,0.7))' }} />}
                  {isOwn && (
                    <IconButton size="small" aria-label="Удалить стикер" onClick={() => removeSticker(s)} sx={{ position: 'absolute', top: 2, right: 2, bgcolor: 'rgba(0,0,0,0.5)', color: '#fff', '&:hover': { bgcolor: 'rgba(0,0,0,0.7)' } }}>
                      <DeleteOutlineRoundedIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  )}
                </Box>
              ))}
              {isOwn && (
                <ButtonBase onClick={() => fileRef.current?.click()} aria-label="Добавить стикер" sx={{ aspectRatio: '1 / 1', borderRadius: '12px', border: '2px dashed', borderColor: 'divider', color: 'text.secondary' }}>
                  <AddRoundedIcon />
                </ButtonBase>
              )}
            </Box>
            <input ref={fileRef} type="file" accept="image/*,video/*" hidden onChange={pickFile} />
            {isOwn && <Typography variant="bodySmall" color="text.secondary" sx={{ display: 'block', mb: 2 }}>Стикер — картинка, GIF или видео до 5 секунд. Звук — тоже до 5 секунд.</Typography>}
            <Button color="error" onClick={removePack}>{isOwn ? 'Удалить набор' : 'Убрать из коллекции'}</Button>
          </>
        )}
      </Box>

      <Dialog open={creating} onClose={() => setCreating(false)} fullWidth maxWidth="xs">
        <DialogTitle>Новый набор</DialogTitle>
        <DialogContent>
          <TextField autoFocus fullWidth size="small" label="Название" value={newTitle} onChange={(e) => setNewTitle(e.target.value.slice(0, 40))} sx={{ mt: 1 }} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreating(false)}>Отмена</Button>
          <Button variant="contained" disabled={!newTitle.trim()} onClick={createPack}>Создать</Button>
        </DialogActions>
      </Dialog>

      <FEdit
        open={!!editing} file={editing} doneLabel="Далее" maxVideoSeconds={5} maxBytes={MAX_BYTES}
        onCancel={() => setEditing(null)}
        onDone={(r) => { setEditing(null); setPicked({ file: r.file, kind: r.kind }); }}
      />
      <AddStickerDialog
        open={!!picked} file={picked?.file} kind={picked?.kind} myId={myId} pack={pack}
        onClose={() => setPicked(null)} onAdded={() => { reload(); setInfo('Стикер добавлен'); }}
      />
    </Dialog>
  );
}
