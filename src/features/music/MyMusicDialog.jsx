import { useCallback, useEffect, useState } from 'react';
import {
  Dialog, Box, Typography, IconButton, Button, ButtonBase, Tabs, Tab, TextField, Switch, FormControlLabel, Alert, CircularProgress, Menu, MenuItem,
  DialogTitle, DialogContent, DialogActions, useMediaQuery,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import MoreVertRoundedIcon from '@mui/icons-material/MoreVertRounded';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import MusicNoteRoundedIcon from '@mui/icons-material/MusicNoteRounded';
import LockRoundedIcon from '@mui/icons-material/LockRounded';
import PublicRoundedIcon from '@mui/icons-material/PublicRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import QueueMusicRoundedIcon from '@mui/icons-material/QueueMusicRounded';
import { supabase } from '../../lib/supabaseClient';
import { useBackHandler } from '../../native';
import Stack from '../../components/common/Stack';
import { usePlayer } from '../player/PlayerContext';
import { saveTrackBlob, toPlayerTrack } from './musicLib';

function TrackRow({ t, onPlay, menu }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, py: 0.75 }}>
      <ButtonBase onClick={onPlay} aria-label={`Играть ${t.title}`} sx={{ flex: 1, minWidth: 0, justifyContent: 'flex-start', gap: 1.5, textAlign: 'left', borderRadius: '12px', p: 0.5 }}>
        <Box sx={{ width: 44, height: 44, borderRadius: '10px', bgcolor: 'primary.container', color: 'primary.onContainer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><MusicNoteRoundedIcon /></Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography noWrap sx={{ fontWeight: 600, fontSize: 15 }}>{t.title}</Typography>
          <Typography noWrap variant="bodySmall" color="text.secondary">{t.artist || 'Неизвестный исполнитель'}</Typography>
        </Box>
      </ButtonBase>
      {menu}
    </Box>
  );
}

// «Моя музыка»: сохранённые треки и плейлисты (публичные или приватные). С userId — чужие публичные плейлисты.
export default function MyMusicDialog({ open, onClose, userId }) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  const player = usePlayer();
  const readOnly = !!userId;
  const [tab, setTab] = useState(readOnly ? 1 : 0);
  const [tracks, setTracks] = useState(null);
  const [lists, setLists] = useState(null);
  const [openList, setOpenList] = useState(null);
  const [listTracks, setListTracks] = useState([]);
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newPublic, setNewPublic] = useState(false);
  const [menu, setMenu] = useState(null); // { anchor, track }
  const [pickList, setPickList] = useState(null); // трек, который добавляем в плейлист
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  useBackHandler(open, () => { if (openList) setOpenList(null); else onClose(); });

  const load = useCallback(async () => {
    if (!readOnly) {
      const { data } = await supabase.from('music_tracks').select('id, title, artist, url').order('created_at', { ascending: false });
      setTracks(data || []);
    }
    let q = supabase.from('playlists').select('id, title, is_public, owner_id').order('created_at', { ascending: false });
    q = readOnly ? q.eq('owner_id', userId).eq('is_public', true) : q;
    const { data: pl } = await q;
    setLists(pl || []);
  }, [readOnly, userId]);
  useEffect(() => { if (open) load(); }, [open, load]);

  const loadList = useCallback(async (pl) => {
    const { data } = await supabase.from('playlist_tracks').select('position, music_tracks(id, title, artist, url)').eq('playlist_id', pl.id).order('position');
    setListTracks((data || []).map((r) => r.music_tracks).filter(Boolean));
  }, []);
  useEffect(() => { if (openList) loadList(openList); }, [openList, loadList]);

  async function addFile(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setBusy(true); setError('');
    try { await saveTrackBlob(f, f.name); setInfo('Трек добавлен'); await load(); } catch (err) { setError(err.message); }
    setBusy(false);
  }
  async function removeTrack(t) {
    await supabase.from('music_tracks').delete().eq('id', t.id);
    setMenu(null); load();
  }
  async function createList() {
    const { data: u } = await supabase.auth.getUser();
    const { error: e } = await supabase.from('playlists').insert({ owner_id: u.user.id, title: newTitle.trim(), is_public: newPublic });
    if (e) { setError(e.message); return; }
    setCreating(false); setNewTitle(''); setNewPublic(false); load();
  }
  async function addToList(pl, t) {
    const { error: e } = await supabase.from('playlist_tracks').insert({ playlist_id: pl.id, track_id: t.id, position: Date.now() % 2000000000 });
    setPickList(null);
    if (e) setError(e.code === '23505' ? 'Этот трек уже в плейлисте' : e.message); else setInfo(`Добавлено в «${pl.title}»`);
  }
  async function togglePublic(pl, v) {
    await supabase.from('playlists').update({ is_public: v }).eq('id', pl.id);
    setOpenList({ ...pl, is_public: v }); load();
  }
  async function deleteList(pl) { await supabase.from('playlists').delete().eq('id', pl.id); setOpenList(null); load(); }
  async function removeFromList(t) { await supabase.from('playlist_tracks').delete().eq('playlist_id', openList.id).eq('track_id', t.id); loadList(openList); }

  const playAll = (list, i = 0) => { const q = list.map(toPlayerTrack); player?.play(q[i], q); };
  const ownList = openList && openList.owner_id === undefined ? true : openList && !readOnly;

  return (
    <Dialog open={open} onClose={onClose} fullScreen={!isDesktop} fullWidth maxWidth="sm">
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, pt: 'calc(env(safe-area-inset-top, 0px) + 8px)', pb: 0.5 }}>
        <IconButton onClick={() => (openList ? setOpenList(null) : onClose())} aria-label={openList ? 'Назад' : 'Закрыть'}>{openList ? <ArrowBackRoundedIcon /> : <CloseRoundedIcon />}</IconButton>
        <Typography variant="titleLarge" sx={{ flex: 1 }} noWrap>{openList ? openList.title : readOnly ? 'Плейлисты' : 'Моя музыка'}</Typography>
      </Box>

      {!openList && !readOnly && (
        <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="fullWidth" sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
          <Tab label="Треки" /><Tab label="Плейлисты" />
        </Tabs>
      )}

      <Box sx={{ flex: 1, overflowY: 'auto', p: 2 }}>
        {error && <Alert severity="error" sx={{ mb: 1.5, borderRadius: 3 }} onClose={() => setError('')}>{error}</Alert>}
        {info && <Alert severity="success" sx={{ mb: 1.5, borderRadius: 3 }} onClose={() => setInfo('')}>{info}</Alert>}

        {!openList && tab === 0 && !readOnly && (
          <>
            <Stack direction="row" spacing={1} sx={{ mb: 1.5 }}>
              <Button variant="contained" component="label" startIcon={<AddRoundedIcon />} disabled={busy}>{busy ? 'Загружаем…' : 'Добавить файл'}<input type="file" accept="audio/*,.mp3,.m4a,.flac,.ogg,.wav" hidden onChange={addFile} /></Button>
              {tracks?.length > 0 && <Button startIcon={<PlayArrowRoundedIcon />} onClick={() => playAll(tracks)}>Играть всё</Button>}
            </Stack>
            <Typography variant="bodySmall" color="text.secondary" sx={{ display: 'block', mb: 1 }}>Музыку из чатов можно сохранить кнопкой «В Мою музыку» рядом с треком.</Typography>
            {tracks === null && <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}><CircularProgress size={24} /></Box>}
            {tracks?.length === 0 && <Typography color="text.secondary" sx={{ textAlign: 'center', py: 3 }}>Пока пусто.</Typography>}
            {tracks?.map((t, i) => (
              <TrackRow key={t.id} t={t} onPlay={() => playAll(tracks, i)} menu={<IconButton aria-label="Действия" onClick={(e) => setMenu({ anchor: e.currentTarget, track: t })}><MoreVertRoundedIcon /></IconButton>} />
            ))}
          </>
        )}

        {!openList && (tab === 1 || readOnly) && (
          <>
            {!readOnly && <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setCreating(true)} sx={{ mb: 1.5 }}>Создать плейлист</Button>}
            {lists === null && <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}><CircularProgress size={24} /></Box>}
            {lists?.length === 0 && <Typography color="text.secondary" sx={{ textAlign: 'center', py: 3 }}>{readOnly ? 'Публичных плейлистов нет.' : 'Плейлистов пока нет.'}</Typography>}
            {lists?.map((pl) => (
              <ButtonBase key={pl.id} onClick={() => setOpenList(pl)} sx={{ display: 'flex', width: '100%', justifyContent: 'flex-start', gap: 1.5, p: 1.25, mb: 0.75, borderRadius: '16px', bgcolor: (t) => t.m3.surface1, textAlign: 'left' }}>
                <Box sx={{ width: 44, height: 44, borderRadius: '12px', bgcolor: 'primary.container', color: 'primary.onContainer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><QueueMusicRoundedIcon /></Box>
                <Box sx={{ flex: 1, minWidth: 0 }}><Typography noWrap sx={{ fontWeight: 600 }}>{pl.title}</Typography></Box>
                {pl.is_public ? <PublicRoundedIcon fontSize="small" color="action" titleAccess="Публичный" /> : <LockRoundedIcon fontSize="small" color="action" titleAccess="Приватный" />}
              </ButtonBase>
            ))}
          </>
        )}

        {openList && (
          <>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
              {listTracks.length > 0 && <Button variant="contained" startIcon={<PlayArrowRoundedIcon />} onClick={() => playAll(listTracks)}>Играть</Button>}
              <Box sx={{ flex: 1 }} />
              {!readOnly && <FormControlLabel control={<Switch checked={!!openList.is_public} onChange={(e) => togglePublic(openList, e.target.checked)} />} label={openList.is_public ? 'Публичный' : 'Приватный'} />}
            </Stack>
            {listTracks.length === 0 && <Typography color="text.secondary" sx={{ textAlign: 'center', py: 3 }}>В плейлисте нет треков.</Typography>}
            {listTracks.map((t, i) => (
              <TrackRow key={t.id} t={t} onPlay={() => playAll(listTracks, i)} menu={!readOnly && <Button size="small" color="error" onClick={() => removeFromList(t)}>Убрать</Button>} />
            ))}
            {!readOnly && <Button color="error" sx={{ mt: 2 }} onClick={() => deleteList(openList)}>Удалить плейлист</Button>}
          </>
        )}
      </Box>

      <Menu open={!!menu} anchorEl={menu?.anchor} onClose={() => setMenu(null)}>
        <MenuItem onClick={() => { setPickList(menu.track); setMenu(null); }}>Добавить в плейлист</MenuItem>
        <MenuItem onClick={() => removeTrack(menu.track)} sx={{ color: 'error.main' }}>Удалить</MenuItem>
      </Menu>

      <Dialog open={creating} onClose={() => setCreating(false)} fullWidth maxWidth="xs">
        <DialogTitle>Новый плейлист</DialogTitle>
        <DialogContent>
          <TextField autoFocus fullWidth size="small" label="Название" value={newTitle} onChange={(e) => setNewTitle(e.target.value.slice(0, 60))} sx={{ mt: 1 }} />
          <FormControlLabel sx={{ mt: 1 }} control={<Switch checked={newPublic} onChange={(e) => setNewPublic(e.target.checked)} />} label={newPublic ? 'Публичный — виден другим в вашем профиле' : 'Приватный — только для вас'} />
        </DialogContent>
        <DialogActions><Button onClick={() => setCreating(false)}>Отмена</Button><Button variant="contained" disabled={!newTitle.trim()} onClick={createList}>Создать</Button></DialogActions>
      </Dialog>

      <Dialog open={!!pickList} onClose={() => setPickList(null)} fullWidth maxWidth="xs">
        <DialogTitle>В какой плейлист?</DialogTitle>
        <DialogContent>
          {lists?.length === 0 && <Typography color="text.secondary">Сначала создайте плейлист.</Typography>}
          {lists?.map((pl) => <MenuItem key={pl.id} onClick={() => addToList(pl, pickList)}>{pl.title}</MenuItem>)}
        </DialogContent>
        <DialogActions><Button onClick={() => setPickList(null)}>Отмена</Button></DialogActions>
      </Dialog>
    </Dialog>
  );
}
