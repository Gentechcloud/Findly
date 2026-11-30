import { useEffect, useMemo, useState } from 'react';
import { Dialog, Box, Typography, IconButton, Button, ButtonBase, useMediaQuery } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import PlayCircleRoundedIcon from '@mui/icons-material/PlayCircleRounded';
import FEdit from '../fedit/FEdit';
import { isVideoFile } from '../../lib/mediaKind';

// Несколько выбранных фото/видео: нажимаем на каждое — открывается fEdit; «Отправить» шлёт всё по очереди
export default function MediaTray({ files, onCancel, onSend }) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  const [items, setItems] = useState([]);
  const [editId, setEditId] = useState(null);

  useEffect(() => {
    const next = (files || []).map((f, i) => ({ id: `${i}-${f.name}-${f.size}`, file: f, original: f, url: URL.createObjectURL(f), edited: false }));
    setItems(next); setEditId(null);
    return () => next.forEach((n) => URL.revokeObjectURL(n.url));
  }, [files]);

  const editing = useMemo(() => items.find((i) => i.id === editId), [items, editId]);

  function applyEdit(result) {
    setItems((prev) => prev.map((i) => {
      if (i.id !== editId) return i;
      URL.revokeObjectURL(i.url);
      return { ...i, file: result.file, url: URL.createObjectURL(result.file), edited: result.edited };
    }));
    setEditId(null);
  }

  return (
    <Dialog open={!!files?.length} onClose={onCancel} fullScreen={!isDesktop} fullWidth maxWidth="sm">
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, pt: 'calc(env(safe-area-inset-top, 0px) + 8px)', pb: 1 }}>
        <IconButton onClick={onCancel} aria-label="Закрыть"><CloseRoundedIcon /></IconButton>
        <Typography variant="titleLarge" sx={{ flex: 1 }}>Выбрано: {items.length}</Typography>
      </Box>
      <Typography variant="bodySmall" color="text.secondary" sx={{ px: 2, pb: 1 }}>Нажмите на фото или видео, чтобы изменить его в fEdit.</Typography>
      <Box sx={{ flex: 1, overflowY: 'auto', px: 1.5, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 0.75, alignContent: 'start' }}>
        {items.map((it) => (
          <Box key={it.id} sx={{ position: 'relative', aspectRatio: '1 / 1', borderRadius: '12px', overflow: 'hidden', bgcolor: 'action.hover' }}>
            <ButtonBase onClick={() => setEditId(it.id)} aria-label={`Изменить ${it.file.name}`} sx={{ position: 'absolute', inset: 0 }}>
              {isVideoFile(it.file)
                ? <Box component="video" src={it.url} muted playsInline preload="metadata" sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                : <Box component="img" src={it.url} alt="" sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
            </ButtonBase>
            {isVideoFile(it.file) && <PlayCircleRoundedIcon sx={{ position: 'absolute', left: 6, bottom: 6, color: '#fff', fontSize: 22, pointerEvents: 'none', filter: 'drop-shadow(0 0 3px rgba(0,0,0,0.6))' }} />}
            {it.edited && <EditRoundedIcon sx={{ position: 'absolute', left: 6, top: 6, color: '#fff', fontSize: 18, p: 0.4, borderRadius: '50%', bgcolor: 'primary.main' }} />}
            <IconButton size="small" aria-label="Убрать" onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))} sx={{ position: 'absolute', top: 4, right: 4, bgcolor: 'rgba(0,0,0,0.55)', color: '#fff', '&:hover': { bgcolor: 'rgba(0,0,0,0.75)' } }}>
              <CloseRoundedIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Box>
        ))}
      </Box>
      <Box sx={{ p: 2, pb: 'calc(env(safe-area-inset-bottom, 0px) + 16px)' }}>
        <Button fullWidth size="large" variant="contained" disabled={!items.length} onClick={() => onSend(items.map((i) => i.file))}>
          Отправить ({items.length})
        </Button>
      </Box>

      <FEdit open={!!editing} file={editing?.original} doneLabel="Готово" onCancel={() => setEditId(null)} onDone={applyEdit} />
    </Dialog>
  );
}
