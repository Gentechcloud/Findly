import { useCallback, useEffect, useState } from 'react';
import {
  Dialog, Box, Typography, IconButton, Button, ButtonBase, Tabs, Tab, CircularProgress, Checkbox, useMediaQuery,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import MusicNoteRoundedIcon from '@mui/icons-material/MusicNoteRounded';
import QueueMusicRoundedIcon from '@mui/icons-material/QueueMusicRounded';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import { supabase } from '../../lib/supabaseClient';
import { useBackHandler } from '../../native';
import Stack from '../../components/common/Stack';

const extOfUrl = (url) => ((url || '').split('?')[0].match(/\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)$/i)?.[1] || 'mp3').toLowerCase();
export const trackFileName = (t) => `${t.artist ? `${t.artist} - ` : ''}${t.title || 'Трек'}.${extOfUrl(t.url)}`.replace(/[\\/:*?"<>|]/g, '_');

function Row({ t, checked, onToggle }) {
  return (
    <ButtonBase onClick={onToggle} aria-pressed={checked} aria-label={t.title} sx={{ display: 'flex', width: '100%', justifyContent: 'flex-start', gap: 1.25, textAlign: 'left', borderRadius: '12px', p: 0.5 }}>
      <Checkbox checked={checked} tabIndex={-1} disableRipple sx={{ p: 0.5 }} />
      <Box sx={{ width: 40, height: 40, borderRadius: '10px', bgcolor: 'primary.container', color: 'primary.onContainer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><MusicNoteRoundedIcon fontSize="small" /></Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography noWrap sx={{ fontWeight: 600, fontSize: 15 }}>{t.title}</Typography>
        <Typography noWrap variant="bodySmall" color="text.secondary">{t.artist || 'Неизвестный исполнитель'}</Typography>
      </Box>
    </ButtonBase>
  );
}

// Отправка своей музыки в чат: выбираем треки (из «Моей музыки» или из плейлиста) — они уходят как аудиофайлы
export default function MusicSendDialog({ open, onClose, onSend }) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  const [tab, setTab] = useState(0);
  const [tracks, setTracks] = useState(null);
  const [lists, setLists] = useState(null);
  const [openList, setOpenList] = useState(null);
  const [listTracks, setListTracks] = useState(null);
  const [picked, setPicked] = useState({});
  const [sending, setSending] = useState(false);
  useBackHandler(open, () => { if (openList) setOpenList(null); else onClose(); });

  const load = useCallback(async () => {
    const [{ data: tr }, { data: pl }] = await Promise.all([
      supabase.from('music_tracks').select('id, title, artist, url').order('created_at', { ascending: false }),
      supabase.from('playlists').select('id, title, is_public').order('created_at', { ascending: false }),
    ]);
    setTracks((tr || []).filter((t) => t.url));
    setLists(pl || []);
  }, []);
  useEffect(() => { if (open) { setPicked({}); setOpenList(null); setTab(0); load(); } }, [open, load]);

  useEffect(() => {
    if (!openList) { setListTracks(null); return; }
    supabase.from('playlist_tracks').select('position, music_tracks(id, title, artist, url)').eq('playlist_id', openList.id).order('position')
      .then(({ data }) => setListTracks((data || []).map((r) => r.music_tracks).filter(Boolean)));
  }, [openList]);

  const shown = openList ? listTracks : tracks;
  const toggle = (t) => setPicked((p) => { const n = { ...p }; if (n[t.id]) delete n[t.id]; else n[t.id] = t; return n; });
  const chosen = Object.values(picked);

  async function send(list) {
    if (!list.length) return;
    setSending(true);
    await onSend(list);
    setSending(false);
    onClose();
  }

  return (
    <Dialog open={open} onClose={onClose} fullScreen={!isDesktop} fullWidth maxWidth="sm">
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, pt: 'calc(env(safe-area-inset-top, 0px) + 8px)', pb: 0.5 }}>
        <IconButton onClick={() => (openList ? setOpenList(null) : onClose())} aria-label={openList ? 'Назад' : 'Закрыть'}>{openList ? <ArrowBackRoundedIcon /> : <CloseRoundedIcon />}</IconButton>
        <Typography variant="titleLarge" noWrap sx={{ flex: 1 }}>{openList ? openList.title : 'Отправить музыку'}</Typography>
      </Box>
      {!openList && (
        <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="fullWidth" sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
          <Tab label="Мои треки" /><Tab label="Плейлисты" />
        </Tabs>
      )}
      <Box sx={{ flex: 1, overflowY: 'auto', p: 1.5, minHeight: isDesktop ? 360 : 0 }}>
        {(openList || tab === 0) && (
          shown === null ? <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={24} /></Box>
            : shown.length === 0 ? <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>{openList ? 'В плейлисте пока нет треков.' : 'У вас пока нет треков. Добавьте их в Профиль → Моя музыка.'}</Typography>
              : <Stack spacing={0.25}>{shown.map((t) => <Row key={t.id} t={t} checked={!!picked[t.id]} onToggle={() => toggle(t)} />)}</Stack>
        )}
        {!openList && tab === 1 && (
          lists === null ? <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={24} /></Box>
            : lists.length === 0 ? <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>Плейлистов пока нет.</Typography>
              : (
                <Stack spacing={0.5}>
                  {lists.map((pl) => (
                    <ButtonBase key={pl.id} onClick={() => setOpenList(pl)} sx={{ display: 'flex', width: '100%', justifyContent: 'flex-start', gap: 1.5, textAlign: 'left', borderRadius: '12px', p: 1 }}>
                      <Box sx={{ width: 44, height: 44, borderRadius: '10px', bgcolor: 'primary.container', color: 'primary.onContainer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><QueueMusicRoundedIcon /></Box>
                      <Typography sx={{ fontWeight: 600 }}>{pl.title}</Typography>
                    </ButtonBase>
                  ))}
                </Stack>
              )
        )}
      </Box>
      <Box sx={{ p: 1.5, pb: 'calc(env(safe-area-inset-bottom, 0px) + 12px)', borderTop: '1px solid', borderColor: 'divider', display: 'flex', gap: 1 }}>
        {openList && listTracks?.length > 0 && (
          <Button disabled={sending} onClick={() => send(listTracks)}>Весь плейлист</Button>
        )}
        <Box sx={{ flex: 1 }} />
        <Button variant="contained" disabled={!chosen.length || sending} startIcon={sending ? <CircularProgress size={16} /> : <SendRoundedIcon />} onClick={() => send(chosen)}>
          {chosen.length ? `Отправить (${chosen.length})` : 'Выберите треки'}
        </Button>
      </Box>
    </Dialog>
  );
}
