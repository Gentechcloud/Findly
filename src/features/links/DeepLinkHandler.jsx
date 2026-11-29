import { useEffect, useState } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, Typography, Alert, CircularProgress, Box } from '@mui/material';
import { supabase } from '../../lib/supabaseClient';
import { takePendingLink } from '../../lib/links';
import StickerPackDialog from '../stickers/StickerPackDialog';

// Обрабатывает ссылки-приглашения, с которыми человек открыл приложение:
//   ?join=КОД    — публичная группа / канал
//   ?sticker=КОД — набор стикеров
export default function DeepLinkHandler({ onOpenChatById, onChatsChanged }) {
  const [link, setLink] = useState(null);
  const [chat, setChat] = useState(undefined); // undefined — грузим, null — не найден
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { setLink(takePendingLink()); }, []);

  useEffect(() => {
    if (link?.kind !== 'join') return;
    supabase.rpc('peek_public_chat', { p_code: link.code }).then(({ data, error: e }) => {
      if (e) { setError(e.message); setChat(null); return; }
      setChat(data?.[0] || null);
    });
  }, [link]);

  if (!link) return null;
  const close = () => setLink(null);

  if (link.kind === 'sticker') {
    return <StickerPackDialog open onClose={close} code={link.code} />;
  }

  async function join() {
    setBusy(true);
    const { data, error: e } = await supabase.rpc('join_public_chat', { p_code: link.code });
    setBusy(false);
    if (e) { setError(e.message); return; }
    onChatsChanged?.();
    close();
    onOpenChatById?.(data);
  }

  return (
    <Dialog open onClose={close} fullWidth maxWidth="xs">
      <DialogTitle>{chat ? `${chat.chat_type === 'channel' ? 'Канал' : 'Группа'} «${chat.title}»` : 'Приглашение'}</DialogTitle>
      <DialogContent>
        {chat === undefined && <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}><CircularProgress size={24} /></Box>}
        {chat === null && <Typography color="text.secondary">Ссылка недействительна или чат больше не публичный.</Typography>}
        {chat && (
          <>
            {chat.description && <Typography sx={{ mb: 1 }}>{chat.description}</Typography>}
            <Typography variant="bodySmall" color="text.secondary">{chat.members_count} {chat.chat_type === 'channel' ? 'подписчиков' : 'участников'}</Typography>
          </>
        )}
        {error && <Alert severity="error" sx={{ mt: 1.5, borderRadius: 3 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={close}>Закрыть</Button>
        {chat && (chat.already_member
          ? <Button variant="contained" onClick={() => { close(); onOpenChatById?.(chat.chat_id); }}>Открыть</Button>
          : <Button variant="contained" disabled={busy} onClick={join}>Вступить</Button>)}
      </DialogActions>
    </Dialog>
  );
}
