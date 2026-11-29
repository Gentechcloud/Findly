import { useEffect, useState } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Box, Button, Typography, CircularProgress, Alert } from '@mui/material';
import ShareRoundedIcon from '@mui/icons-material/ShareRounded';
import { supabase } from '../../lib/supabaseClient';
import { buildLink, copyText } from '../../lib/links';
import StickerThumb from './StickerThumb';
import { fetchPack } from './stickerLib';

// Просмотр набора (по нажатию на стикер или по ссылке): добавить в коллекцию / убрать / поделиться
export default function StickerPackDialog({ open, onClose, packId, code, stickerId, onChanged }) {
  const [pack, setPack] = useState(undefined); // undefined — грузим, null — не найден
  const [mine, setMine] = useState(false);
  const [uid, setUid] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    let dead = false;
    setPack(undefined); setMsg('');
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      const p = await fetchPack({ id: packId, code, stickerId });
      if (dead) return;
      setUid(u?.user?.id || null);
      setPack(p);
      if (p && u?.user?.id) {
        const { data } = await supabase.from('user_sticker_packs').select('pack_id').eq('user_id', u.user.id).eq('pack_id', p.id).maybeSingle();
        if (!dead) setMine(!!data);
      }
    })();
    return () => { dead = true; };
  }, [open, packId, code, stickerId]);

  async function add() {
    setBusy(true);
    const { error } = await supabase.rpc('add_sticker_pack', { p_code: pack.share_code });
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    setMine(true); onChanged?.();
  }
  async function remove() {
    setBusy(true);
    await supabase.from('user_sticker_packs').delete().eq('user_id', uid).eq('pack_id', pack.id);
    setBusy(false);
    setMine(false); onChanged?.();
  }

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{pack === undefined ? 'Набор стикеров' : pack?.title || 'Набор не найден'}</DialogTitle>
      <DialogContent>
        {pack === undefined && <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={26} /></Box>}
        {pack === null && <Typography color="text.secondary">Набор удалён или ссылка недействительна.</Typography>}
        {pack && (
          <>
            <Typography variant="bodySmall" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>{pack.stickers.length} стикеров</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1 }}>
              {pack.stickers.map((s) => <StickerThumb key={s.id} url={s.image_url} size="100%" sx={{ aspectRatio: '1 / 1', height: 'auto' }} />)}
            </Box>
            {msg && <Alert severity="error" sx={{ mt: 1.5, borderRadius: 3 }}>{msg}</Alert>}
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        {pack && (
          <Button startIcon={<ShareRoundedIcon />} onClick={async () => setMsg((await copyText(buildLink('sticker', pack.share_code))) ? 'Ссылка скопирована' : 'Не удалось скопировать')}>Поделиться</Button>
        )}
        <Box sx={{ flex: 1 }} />
        <Button onClick={onClose}>Закрыть</Button>
        {pack && (mine
          ? <Button color="error" onClick={remove} disabled={busy}>Убрать</Button>
          : <Button variant="contained" onClick={add} disabled={busy}>Добавить</Button>)}
      </DialogActions>
    </Dialog>
  );
}
