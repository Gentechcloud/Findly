import { useCallback, useEffect, useRef, useState } from 'react';
import { Dialog, Box, Typography, IconButton, Drawer, List, ListItem, ListItemAvatar, ListItemText } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';
import { supabase } from '../../lib/supabaseClient';
import FindlyAvatar from '../../components/common/FindlyAvatar';
import { hoursLeft } from './storiesLib';

const IMAGE_MS = 5000;

// Просмотр статусов автора: полоски прогресса, тап вправо/влево, автопереход
export default function StoryViewer({ group, onClose, onChanged, onNext }) {
  const [idx, setIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [viewers, setViewers] = useState(null);
  const [paused, setPaused] = useState(false);
  const raf = useRef(null);
  const items = group?.items || [];
  const cur = items[idx];

  useEffect(() => { setIdx(0); setProgress(0); }, [group]);

  const next = useCallback(() => {
    setProgress(0); setViewers(null);
    if (idx + 1 < items.length) setIdx(idx + 1); else if (onNext) onNext(); else onClose();
  }, [idx, items.length, onClose, onNext]);
  const prev = () => { setProgress(0); setViewers(null); setIdx(Math.max(0, idx - 1)); };

  useEffect(() => {
    if (!cur || group.mine) return;
    supabase.rpc('view_story', { p_id: cur.id }).then(() => onChanged?.());
  }, [cur?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Прогресс для фото и текста (видео идёт по своему таймеру)
  useEffect(() => {
    if (!cur || cur.media_type === 'video' || paused) return undefined;
    const start = performance.now() - progress * IMAGE_MS;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / IMAGE_MS);
      setProgress(p);
      if (p >= 1) next(); else raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [cur?.id, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  async function showViewers() {
    setPaused(true);
    const { data } = await supabase.rpc('story_viewers', { p_id: cur.id });
    setViewers(data || []);
  }
  async function remove() {
    if (!window.confirm('Удалить этот статус?')) return;
    await supabase.rpc('delete_story', { p_id: cur.id });
    onChanged?.(); onClose();
  }

  if (!group || !cur) return null;
  return (
    <Dialog open fullScreen onClose={onClose} slotProps={{ paper: { sx: { bgcolor: '#000', color: '#fff' } } }}>
      <Box sx={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }} data-testid="story-viewer">
        <Box sx={{ position: 'absolute', top: 'calc(env(safe-area-inset-top, 0px) + 8px)', left: 8, right: 8, zIndex: 3 }}>
          <Box sx={{ display: 'flex', gap: '4px', mb: 1 }}>
            {items.map((it, i) => (
              <Box key={it.id} sx={{ flex: 1, height: 3, borderRadius: 2, bgcolor: 'rgba(255,255,255,0.35)', overflow: 'hidden' }}>
                <Box sx={{ height: '100%', bgcolor: '#fff', width: `${i < idx ? 100 : i === idx ? progress * 100 : 0}%` }} />
              </Box>
            ))}
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <FindlyAvatar src={group.avatar_url} name={`${group.first_name || ''} ${group.last_name || ''}`} seed={group.username} size={34} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography noWrap sx={{ fontWeight: 700, fontSize: 14 }}>{group.mine ? 'Мой статус' : `${group.first_name || ''} ${group.last_name || ''}`.trim() || group.username}</Typography>
              <Typography sx={{ fontSize: 11, opacity: 0.8 }}>ещё {hoursLeft(cur.expires_at)}</Typography>
            </Box>
            {group.mine && <IconButton color="inherit" aria-label="Удалить статус" onClick={remove}><DeleteOutlineRoundedIcon /></IconButton>}
            <IconButton color="inherit" aria-label="Закрыть статус" onClick={onClose}><CloseRoundedIcon /></IconButton>
          </Box>
        </Box>

        {cur.media_type === 'image' && <Box component="img" src={cur.media_url} alt="" sx={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />}
        {cur.media_type === 'video' && (
          <Box component="video" key={cur.id} src={cur.media_url} autoPlay playsInline controls={false} onEnded={next} sx={{ maxWidth: '100%', maxHeight: '100%' }}
            onTimeUpdate={(e) => setProgress(e.target.duration ? e.target.currentTime / e.target.duration : 0)} />
        )}
        {cur.media_type === 'text' && (
          <Box sx={{ position: 'absolute', inset: 0, bgcolor: cur.bg || '#D97757', display: 'flex', alignItems: 'center', justifyContent: 'center', p: 4 }}>
            <Typography sx={{ fontSize: 26, fontWeight: 700, textAlign: 'center', whiteSpace: 'pre-wrap' }}>{cur.caption}</Typography>
          </Box>
        )}
        {cur.media_type !== 'text' && cur.caption && (
          <Typography sx={{ position: 'absolute', bottom: group.mine ? 76 : 32, left: 0, right: 0, textAlign: 'center', px: 3, py: 1, bgcolor: 'rgba(0,0,0,0.45)', zIndex: 2 }}>{cur.caption}</Typography>
        )}

        {/* зоны нажатия: слева — назад, справа — вперёд */}
        <Box onClick={prev} onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} sx={{ position: 'absolute', left: 0, top: 70, bottom: 90, width: '35%', zIndex: 1 }} aria-label="Предыдущий" />
        <Box onClick={next} onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} sx={{ position: 'absolute', right: 0, top: 70, bottom: 90, width: '65%', zIndex: 1 }} aria-label="Следующий" />

        {group.mine && (
          <Box sx={{ position: 'absolute', bottom: 'calc(env(safe-area-inset-bottom, 0px) + 16px)', left: 0, right: 0, display: 'flex', justifyContent: 'center', zIndex: 3 }}>
            <IconButton color="inherit" onClick={showViewers} aria-label="Кто смотрел" sx={{ gap: 0.75, borderRadius: 999, px: 2, bgcolor: 'rgba(255,255,255,0.15)' }}>
              <VisibilityRoundedIcon fontSize="small" /><Typography sx={{ fontSize: 14 }} data-testid="story-view-count">{cur.view_count}</Typography>
            </IconButton>
          </Box>
        )}
        <Drawer anchor="bottom" open={viewers !== null} onClose={() => { setViewers(null); setPaused(false); }}>
          <Box sx={{ p: 2, maxHeight: '50vh', overflowY: 'auto' }}>
            <Typography sx={{ fontWeight: 700, mb: 1 }}>Просмотры · {viewers?.length || 0}</Typography>
            {viewers?.length === 0 && <Typography color="text.secondary">Пока никто не смотрел.</Typography>}
            <List dense>{viewers?.map((v) => (
              <ListItem key={v.viewer_id}><ListItemAvatar><FindlyAvatar src={v.avatar_url} name={`${v.first_name || ''} ${v.last_name || ''}`} seed={v.username} size={36} /></ListItemAvatar><ListItemText primary={`${v.first_name || ''} ${v.last_name || ''}`.trim() || v.username} secondary={`@${v.username}`} /></ListItem>
            ))}</List>
          </Box>
        </Drawer>
      </Box>
    </Dialog>
  );
}
