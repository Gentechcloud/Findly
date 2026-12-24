import { useCallback, useEffect, useState } from 'react';
import { Box, Typography, Button, Stack, Divider, CircularProgress, Tabs, Tab } from '@mui/material';
import { supabase } from '../../lib/supabaseClient';
import ForumView from '../forum/ForumView';
import { openForum } from '../../lib/links';

// Модерация форума: жалобы + полный обзор форума с кнопками удаления/закрытия/закрепления
export default function AdminForum({ myId }) {
  const [sub, setSub] = useState(0);
  const [reports, setReports] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('forum_reports_list');
    if (e) setError(e.message); else setReports(data || []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function resolve(id) { await supabase.rpc('forum_resolve_report', { p_id: id }); load(); }
  async function removePost(r) {
    if (!window.confirm('Удалить сообщение/тред, на которое пожаловались?')) return;
    const { error: e } = r.post_id
      ? await supabase.rpc('forum_delete', { p_kind: 'post', p_id: r.post_id })
      : await supabase.rpc('forum_delete', { p_kind: 'thread', p_id: r.thread_id });
    if (e) { setError(e.message); return; }
    await supabase.rpc('forum_resolve_report', { p_id: r.id });
    load();
  }

  return (
    <Box data-testid="admin-forum">
      <Tabs value={sub} onChange={(_, v) => setSub(v)} sx={{ mb: 1.5 }}>
        <Tab label={`Жалобы${reports?.length ? ` · ${reports.length}` : ''}`} />
        <Tab label="Весь форум" />
      </Tabs>
      {error && <Typography color="error" sx={{ mb: 1 }}>{error}</Typography>}
      {sub === 0 && (reports === null ? <Box sx={{ textAlign: 'center', py: 4 }}><CircularProgress size={24} /></Box>
        : reports.length === 0 ? <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>Жалоб нет.</Typography>
          : (
            <Stack spacing={1.25} divider={<Divider />}>
              {reports.map((r) => (
                <Box key={r.id}>
                  <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>@{r.reporter} → @{r.author_name} · {new Date(r.created_at).toLocaleString('ru-RU')}</Typography>
                  <Typography sx={{ fontSize: 14, my: 0.5 }}>«{r.snippet}»</Typography>
                  {r.reason && <Typography sx={{ fontSize: 13 }}>Причина: {r.reason}</Typography>}
                  <Stack direction="row" spacing={1} sx={{ mt: 0.75 }}>
                    <Button size="small" onClick={() => openForum({ topicId: r.topic_id, threadId: r.thread_id })}>Открыть</Button>
                    <Button size="small" color="error" onClick={() => removePost(r)}>Удалить</Button>
                    <Button size="small" onClick={() => resolve(r.id)}>Отклонить жалобу</Button>
                  </Stack>
                </Box>
              ))}
            </Stack>
          ))}
      {sub === 1 && <Box sx={{ height: '62vh', border: '1px solid', borderColor: 'divider', borderRadius: '14px', overflow: 'hidden' }}><ForumView myId={myId} moderation /></Box>}
    </Box>
  );
}
