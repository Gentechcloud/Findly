import { useEffect, useState } from 'react';
import { Box, Typography, IconButton, InputBase, Paper, ButtonBase, Slide } from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import ForumRoundedIcon from '@mui/icons-material/ForumRounded';
import { supabase } from '../../lib/supabaseClient';
import { useBackHandler } from '../../native';
import { stripRich } from '../../lib/richText';
import ForumView from './ForumView';

// Форум как отдельный сервис: своя страница на весь экран со своей шапкой и поиском,
// адрес в строке браузера меняется вместе с местом на форуме (/forum/thread/17).
export default function ForumPage({ open, onClose, myId, openTarget, onTargetHandled }) {
  useBackHandler(open, onClose);
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [target, setTarget] = useState(null);

  useEffect(() => { if (openTarget) setTarget(openTarget); }, [openTarget]);
  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) { setResults([]); return undefined; }
    const t = setTimeout(async () => { const { data } = await supabase.rpc('forum_search', { p_q: text }); setResults(Array.isArray(data) ? data : []); }, 300);
    return () => clearTimeout(t);
  }, [q]);

  if (!open) return null;
  return (
    <Slide in direction="up" appear>
      <Box data-testid="forum-page" sx={{ position: 'fixed', inset: 0, zIndex: 1250, display: 'flex', flexDirection: 'column', bgcolor: 'background.default', pt: 'env(safe-area-inset-top, 0px)' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, px: { xs: 1, md: 2 }, py: 1, borderBottom: '1px solid', borderColor: 'divider', bgcolor: (t) => t.m3.surface1, flexShrink: 0 }}>
          <IconButton onClick={onClose} aria-label="Вернуться в Findly"><ArrowBackRoundedIcon /></IconButton>
          <ForumRoundedIcon sx={{ color: 'primary.main', display: { xs: 'none', sm: 'block' } }} />
          <Box sx={{ display: { xs: 'none', sm: 'block' }, mr: 1 }}>
            <Typography className="ant-serif" sx={{ fontSize: 20, fontWeight: 700, lineHeight: 1.1 }}>Форум Findly</Typography>
            <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>темы · треды · обсуждения</Typography>
          </Box>
          <Box sx={{ position: 'relative', flex: 1, maxWidth: 520, ml: 'auto' }}>
            <Paper elevation={0} sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, py: 0.25, borderRadius: 999, border: '1px solid', borderColor: 'divider' }}>
              <SearchRoundedIcon fontSize="small" sx={{ color: 'text.secondary' }} />
              <InputBase fullWidth placeholder="Поиск по форуму" value={q} onChange={(e) => setQ(e.target.value)} slotProps={{ input: { 'aria-label': 'Поиск по форуму' } }} />
            </Paper>
            {results.length > 0 && (
              <Paper elevation={6} sx={{ position: 'absolute', top: 'calc(100% + 6px)', left: 0, right: 0, maxHeight: '60vh', overflowY: 'auto', borderRadius: '16px', zIndex: 5 }} data-testid="forum-search-results">
                {results.map((r, i) => (
                  <ButtonBase key={i} onClick={() => { setTarget({ topicId: r.topic_id, threadId: r.thread_id }); setQ(''); setResults([]); }} sx={{ display: 'block', width: '100%', textAlign: 'left', px: 2, py: 1.1 }}>
                    <Typography noWrap sx={{ fontSize: 14, fontWeight: 600 }}>{r.title}</Typography>
                    {r.snippet && <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary' }}>{stripRich(r.snippet)}</Typography>}
                    <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>{r.kind === 'topic' ? 'Тема' : r.kind === 'thread' ? 'Тред' : 'Ответ'} · @{r.author}</Typography>
                  </ButtonBase>
                ))}
              </Paper>
            )}
          </Box>
        </Box>
        <Box sx={{ flex: 1, minHeight: 0, display: 'flex' }}>
          <ForumView myId={myId} syncAddress openTarget={target} onTargetHandled={() => { setTarget(null); onTargetHandled?.(); }} />
        </Box>
      </Box>
    </Slide>
  );
}
