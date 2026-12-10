import { useEffect, useState } from 'react';
import { Dialog, Box, Typography, IconButton, Button, ButtonBase, Checkbox, CircularProgress, useMediaQuery } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import BookmarkRoundedIcon from '@mui/icons-material/BookmarkRounded';
import { supabase } from '../../lib/supabaseClient';
import FindlyAvatar from '../../components/common/FindlyAvatar';
import Stack from '../../components/common/Stack';
import { useBackHandler } from '../../native';

// Выбор чатов, куда переслать сообщение
export default function ForwardDialog({ open, onClose, myId, onForward }) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  const [items, setItems] = useState(null);
  const [picked, setPicked] = useState({});
  const [busy, setBusy] = useState(false);
  useBackHandler(open, onClose);

  useEffect(() => {
    if (!open) return;
    setPicked({}); setItems(null);
    (async () => {
      const { data: rows } = await supabase.from('chat_participants').select('chat_id, chats:chat_id (id, type, title, avatar_url)').eq('user_id', myId);
      const chats = (rows || []).map((r) => r.chats).filter(Boolean);
      const directIds = chats.filter((c) => c.type === 'direct').map((c) => c.id);
      const nameBy = {};
      if (directIds.length) {
        const { data: ps } = await supabase.from('chat_participants').select('chat_id, user_id').in('chat_id', directIds).neq('user_id', myId);
        const ids = [...new Set((ps || []).map((p) => p.user_id))];
        const { data: profs } = ids.length ? await supabase.from('profiles').select('id, first_name, last_name, username, avatar_url').in('id', ids) : { data: [] };
        const byId = Object.fromEntries((profs || []).map((p) => [p.id, p]));
        (ps || []).forEach((p) => { const pr = byId[p.user_id]; if (pr) nameBy[p.chat_id] = { name: `${pr.first_name || ''} ${pr.last_name || ''}`.trim() || pr.username, avatar: pr.avatar_url, seed: pr.username }; });
      }
      setItems(chats
        .filter((c) => c.type !== 'channel') // в каналы публикуют только админы — пересылать туда не предлагаем
        .map((c) => (c.type === 'direct' ? { id: c.id, title: nameBy[c.id]?.name || '...', avatar: nameBy[c.id]?.avatar, seed: nameBy[c.id]?.seed }
          : c.type === 'saved' ? { id: c.id, title: 'Избранное', saved: true }
            : { id: c.id, title: c.title, avatar: c.avatar_url, seed: c.id }))
        .sort((a, b) => (b.saved ? 1 : 0) - (a.saved ? 1 : 0)));
    })();
  }, [open, myId]);

  const ids = Object.keys(picked);
  async function go() { setBusy(true); await onForward(ids); setBusy(false); onClose(); }

  return (
    <Dialog open={open} onClose={onClose} fullScreen={!isDesktop} fullWidth maxWidth="xs">
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, pt: 'calc(env(safe-area-inset-top, 0px) + 8px)', pb: 0.5 }}>
        <IconButton onClick={onClose} aria-label="Закрыть"><CloseRoundedIcon /></IconButton>
        <Typography variant="titleLarge" sx={{ flex: 1 }}>Переслать</Typography>
      </Box>
      <Box sx={{ flex: 1, overflowY: 'auto', p: 1, minHeight: isDesktop ? 320 : 0 }}>
        {items === null ? <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={24} /></Box>
          : items.length === 0 ? <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>Нет чатов.</Typography>
            : (
              <Stack spacing={0.25}>
                {items.map((c) => (
                  <ButtonBase key={c.id} onClick={() => setPicked((p) => { const n = { ...p }; if (n[c.id]) delete n[c.id]; else n[c.id] = true; return n; })} aria-label={c.title}
                    sx={{ display: 'flex', width: '100%', justifyContent: 'flex-start', gap: 1.25, p: 0.75, borderRadius: '12px', textAlign: 'left' }}>
                    <Checkbox checked={!!picked[c.id]} tabIndex={-1} disableRipple sx={{ p: 0.5 }} />
                    {c.saved
                      ? <Box sx={{ width: 40, height: 40, borderRadius: '50%', bgcolor: 'primary.main', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><BookmarkRoundedIcon fontSize="small" /></Box>
                      : <FindlyAvatar src={c.avatar} name={c.title} seed={c.seed} size={40} />}
                    <Typography noWrap sx={{ fontWeight: 600 }}>{c.title}</Typography>
                  </ButtonBase>
                ))}
              </Stack>
            )}
      </Box>
      <Box sx={{ p: 1.5, pb: 'calc(env(safe-area-inset-bottom, 0px) + 12px)', borderTop: '1px solid', borderColor: 'divider', display: 'flex', justifyContent: 'flex-end' }}>
        <Button variant="contained" disabled={!ids.length || busy} startIcon={busy ? <CircularProgress size={16} /> : <SendRoundedIcon />} onClick={go}>
          {ids.length ? `Переслать (${ids.length})` : 'Выберите чаты'}
        </Button>
      </Box>
    </Dialog>
  );
}
