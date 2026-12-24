import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Box, Typography, ButtonBase, IconButton, Button, TextField, Dialog, DialogTitle, DialogContent, DialogActions, CircularProgress, Chip, Alert,
} from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import LockRoundedIcon from '@mui/icons-material/LockRounded';
import PushPinRoundedIcon from '@mui/icons-material/PushPinRounded';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import ReplyRoundedIcon from '@mui/icons-material/ReplyRounded';
import ForumRoundedIcon from '@mui/icons-material/ForumRounded';
import ChatBubbleOutlineRoundedIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import { supabase } from '../../lib/supabaseClient';
import FindlyAvatar from '../../components/common/FindlyAvatar';
import VerifiedBadge from '../../components/common/VerifiedBadge';
import { Attachments, AttachPicker, Linkified, ActionMenu, timeText } from './forumLib';

// Форум: Темы → Треды → Обсуждения. Автор темы/треда может закрыть обсуждение; модераторы — всё.
export default function ForumView({ myId, openTarget, onTargetHandled, moderation = false }) {
  const [route, setRoute] = useState({ level: 'topics' });
  const [isMod, setIsMod] = useState(false);
  const [topics, setTopics] = useState(null);
  const [threads, setThreads] = useState(null);
  const [posts, setPosts] = useState(null);
  const [error, setError] = useState('');
  const [dlg, setDlg] = useState(null); // 'topic' | 'thread' | {report}
  const [form, setForm] = useState({ title: '', text: '', att: [] });
  const [draft, setDraft] = useState({ text: '', att: [], reply: null });
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const bottomRef = useRef(null);

  const rpc = useCallback(async (name, args) => {
    const { data, error: e } = await supabase.rpc(name, args);
    if (e) { setError(e.message); return { error: e }; }
    setError('');
    return { data };
  }, []);

  useEffect(() => {
    Promise.all([supabase.rpc('is_admin'), supabase.rpc('is_staff')]).then(([a, s]) => setIsMod(!!a.data || !!s.data));
  }, []);

  const loadTopics = useCallback(async () => { const r = await rpc('forum_list_topics'); if (r.data) setTopics(r.data); }, [rpc]);
  const loadThreads = useCallback(async (topicId) => { const r = await rpc('forum_list_threads', { p_topic: topicId }); if (r.data) setThreads(r.data); }, [rpc]);
  const loadPosts = useCallback(async (threadId) => { const r = await rpc('forum_list_posts', { p_thread: threadId }); if (r.data) setPosts(r.data); }, [rpc]);

  useEffect(() => { loadTopics(); }, [loadTopics]);

  // Переход из Findline: тема или тред
  useEffect(() => {
    if (!openTarget || !topics) return;
    (async () => {
      const topic = topics.find((t) => t.id === openTarget.topicId);
      if (topic) {
        if (openTarget.threadId) {
          const r = await rpc('forum_list_threads', { p_topic: topic.id });
          const thread = r.data?.find((t) => t.id === openTarget.threadId);
          setThreads(r.data || []);
          if (thread) { setRoute({ level: 'thread', topic, thread }); setPosts(null); loadPosts(thread.id); }
          else setRoute({ level: 'threads', topic });
        } else { setRoute({ level: 'threads', topic }); setThreads(null); loadThreads(topic.id); }
      }
      onTargetHandled?.();
    })();
  }, [openTarget, topics]); // eslint-disable-line react-hooks/exhaustive-deps

  // Живое обновление открытого обсуждения
  useEffect(() => {
    if (route.level !== 'thread') return undefined;
    const t = setInterval(() => loadPosts(route.thread.id), 15000);
    return () => clearInterval(t);
  }, [route, loadPosts]);

  const openTopic = (topic) => { setRoute({ level: 'threads', topic }); setThreads(null); loadThreads(topic.id); };
  const openThread = (thread) => { setRoute({ level: 'thread', topic: route.topic, thread }); setPosts(null); setDraft({ text: '', att: [], reply: null }); loadPosts(thread.id); };
  const back = () => {
    if (route.level === 'thread') { setRoute({ level: 'threads', topic: route.topic }); loadThreads(route.topic.id); loadTopics(); }
    else if (route.level === 'threads') { setRoute({ level: 'topics' }); loadTopics(); }
  };

  const canClose = (owner) => owner === myId || isMod;

  async function createTopic() {
    setBusy(true);
    const r = await rpc('forum_create_topic', { p_title: form.title, p_description: form.text });
    setBusy(false);
    if (r.data) { setDlg(null); setForm({ title: '', text: '', att: [] }); loadTopics(); }
  }
  async function createThread() {
    setBusy(true);
    const r = await rpc('forum_create_thread', { p_topic: route.topic.id, p_title: form.title, p_body: form.text, p_att: form.att });
    setBusy(false);
    if (r.data) { setDlg(null); setForm({ title: '', text: '', att: [] }); loadThreads(route.topic.id); }
  }
  async function sendPost() {
    if (!draft.text.trim() && !draft.att.length) return;
    setBusy(true);
    const r = await rpc('forum_post', { p_thread: route.thread.id, p_content: draft.text, p_att: draft.att, p_reply: draft.reply?.id || null });
    setBusy(false);
    if (r.data) { setDraft({ text: '', att: [], reply: null }); await loadPosts(route.thread.id); setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50); }
  }
  async function setClosed(kind, item, closed) {
    const r = await rpc('forum_set_closed', { p_kind: kind, p_id: item.id, p_closed: closed });
    if (r.error) return;
    if (kind === 'topic') { setRoute((x) => (x.topic?.id === item.id ? { ...x, topic: { ...x.topic, closed } } : x)); loadTopics(); }
    else { setRoute((x) => (x.thread?.id === item.id ? { ...x, thread: { ...x.thread, closed } } : x)); if (route.topic) loadThreads(route.topic.id); }
  }
  async function pin(kind, item) {
    const r = await rpc('forum_set_pinned', { p_kind: kind, p_id: item.id, p_pinned: !item.pinned });
    if (r.error) return;
    if (kind === 'topic') loadTopics(); else loadThreads(route.topic.id);
  }
  async function del(kind, item) {
    if (!window.confirm('Удалить безвозвратно?')) return;
    const r = await rpc('forum_delete', { p_kind: kind, p_id: item.id });
    if (r.error) return;
    if (kind === 'topic') { setRoute({ level: 'topics' }); loadTopics(); }
    else if (kind === 'thread') { setRoute({ level: 'threads', topic: route.topic }); loadThreads(route.topic.id); }
    else loadPosts(route.thread.id);
  }
  async function sendReport() {
    const r = await rpc('forum_report', { p_post: dlg.report.postId || null, p_thread: dlg.report.threadId || null, p_reason: reason });
    if (!r.error) { setDlg(null); setReason(''); }
  }

  const title = route.level === 'topics' ? 'Форум' : route.level === 'threads' ? route.topic.title : route.thread.title;
  const closedNow = route.level === 'thread' && (route.thread.closed || route.topic.closed);

  const Header = (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, px: 1.5, py: 1, borderBottom: '1px solid', borderColor: 'divider', flexShrink: 0 }}>
      {route.level !== 'topics' && <IconButton onClick={back} aria-label="Назад" size="small"><ArrowBackRoundedIcon /></IconButton>}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap sx={{ fontSize: 17, fontWeight: 700 }}>{title}</Typography>
        {route.level !== 'topics' && <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary' }}>{route.level === 'thread' ? `Тема: ${route.topic.title}` : route.topic.description || 'Треды темы'}</Typography>}
      </Box>
      <IconButton size="small" aria-label="Обновить" onClick={() => (route.level === 'topics' ? loadTopics() : route.level === 'threads' ? loadThreads(route.topic.id) : loadPosts(route.thread.id))}><RefreshRoundedIcon fontSize="small" /></IconButton>
      {route.level === 'topics' && <Button size="small" variant="contained" startIcon={<AddRoundedIcon />} onClick={() => { setForm({ title: '', text: '', att: [] }); setDlg('topic'); }}>Тема</Button>}
      {route.level === 'threads' && (!route.topic.closed || isMod) && <Button size="small" variant="contained" startIcon={<AddRoundedIcon />} onClick={() => { setForm({ title: '', text: '', att: [] }); setDlg('thread'); }}>Тред</Button>}
      {route.level === 'threads' && <ActionMenu actions={[
        canClose(route.topic.created_by) && { label: route.topic.closed ? 'Открыть тему' : 'Закрыть тему', run: () => setClosed('topic', route.topic, !route.topic.closed) },
        isMod && { label: route.topic.pinned ? 'Открепить тему' : 'Закрепить тему', run: () => pin('topic', route.topic) },
        canClose(route.topic.created_by) && { label: 'Удалить тему', danger: true, run: () => del('topic', route.topic) },
      ]} />}
      {route.level === 'thread' && <ActionMenu actions={[
        canClose(route.thread.created_by) && { label: route.thread.closed ? 'Открыть обсуждение' : 'Закрыть обсуждение', run: () => setClosed('thread', route.thread, !route.thread.closed) },
        isMod && { label: route.thread.pinned ? 'Открепить тред' : 'Закрепить тред', run: () => pin('thread', route.thread) },
        { label: 'Пожаловаться', run: () => setDlg({ report: { threadId: route.thread.id } }) },
        canClose(route.thread.created_by) && { label: 'Удалить тред', danger: true, run: () => del('thread', route.thread) },
      ]} />}
    </Box>
  );

  const Loading = <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}><CircularProgress size={26} /></Box>;
  const Empty = ({ text }) => <Typography sx={{ textAlign: 'center', color: 'text.secondary', py: 5 }}>{text}</Typography>;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, width: '100%' }} data-testid="forum-view">
      {Header}
      {error && <Alert severity="error" sx={{ m: 1 }} onClose={() => setError('')}>{error}</Alert>}

      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', p: 1.25 }}>
        {route.level === 'topics' && (topics === null ? Loading : topics.length === 0 ? <Empty text="Тем пока нет — создайте первую." /> : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {topics.map((t) => (
              <ButtonBase key={t.id} onClick={() => openTopic(t)} data-testid="forum-topic" sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1.5, borderRadius: '16px', textAlign: 'left', bgcolor: (th) => th.m3.groupedItem, border: '1px solid', borderColor: 'divider', width: '100%', justifyContent: 'flex-start' }}>
                <ForumRoundedIcon sx={{ color: 'primary.main' }} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography noWrap sx={{ fontWeight: 700, fontSize: 16 }}>{t.pinned && <PushPinRoundedIcon sx={{ fontSize: 15, mr: 0.5, verticalAlign: '-2px' }} />}{t.title}</Typography>
                  {t.description && <Typography noWrap sx={{ fontSize: 13, color: 'text.secondary' }}>{t.description}</Typography>}
                  <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>@{t.author} · {t.thread_count} {t.thread_count === 1 ? 'тред' : 'тредов'} · {timeText(t.last_activity)}</Typography>
                </Box>
                {t.closed && <Chip size="small" icon={<LockRoundedIcon />} label="Закрыта" />}
              </ButtonBase>
            ))}
          </Box>
        ))}

        {route.level === 'threads' && (threads === null ? Loading : threads.length === 0 ? <Empty text="В этой теме пока нет тредов." /> : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {threads.map((t) => (
              <ButtonBase key={t.id} onClick={() => openThread(t)} data-testid="forum-thread" sx={{ display: 'flex', alignItems: 'center', gap: 1.25, p: 1.5, borderRadius: '16px', textAlign: 'left', bgcolor: (th) => th.m3.groupedItem, border: '1px solid', borderColor: 'divider', width: '100%', justifyContent: 'flex-start' }}>
                <FindlyAvatar src={t.author_avatar} name={t.author} seed={t.author} size={38} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography noWrap sx={{ fontWeight: 700, fontSize: 15 }}>{t.pinned && <PushPinRoundedIcon sx={{ fontSize: 15, mr: 0.5, verticalAlign: '-2px' }} />}{t.title}</Typography>
                  <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>@{t.author} · {timeText(t.last_post_at)}</Typography>
                </Box>
                {t.closed && <LockRoundedIcon fontSize="small" sx={{ color: 'text.secondary' }} />}
                <Chip size="small" icon={<ChatBubbleOutlineRoundedIcon />} label={t.post_count} />
              </ButtonBase>
            ))}
          </Box>
        ))}

        {route.level === 'thread' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Box sx={{ p: 1.5, borderRadius: '16px', border: '1px solid', borderColor: 'primary.main', bgcolor: (th) => th.m3.groupedItem }} data-testid="forum-opening-post">
              <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 0.5 }}>@{route.thread.author} · {timeText(route.thread.created_at)}</Typography>
              {route.thread.body && <Linkified text={route.thread.body} />}
              <Attachments items={route.thread.attachments} />
              {route.thread.closed && <Chip size="small" icon={<LockRoundedIcon />} label="Обсуждение закрыто автором" sx={{ mt: 1 }} />}
            </Box>
            {posts === null ? Loading : posts.length === 0 ? <Empty text="Ответов пока нет." /> : posts.map((p) => {
              const parent = p.reply_to ? posts.find((x) => x.id === p.reply_to) : null;
              return (
                <Box key={p.id} data-testid="forum-post" sx={{ display: 'flex', gap: 1, p: 1.25, borderRadius: '16px', bgcolor: p.author_id === myId ? 'primary.container' : 'action.hover' }}>
                  <FindlyAvatar src={p.author_avatar} name={p.author_name || p.author} seed={p.author} size={36} />
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                      <Typography noWrap sx={{ fontWeight: 700, fontSize: 14 }}>{p.author_name || p.author}{p.author_verified && <VerifiedBadge size={14} />}</Typography>
                      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>@{p.author} · {timeText(p.created_at)}</Typography>
                      <Box sx={{ flex: 1 }} />
                      <ActionMenu actions={[
                        !closedNow && { label: 'Ответить', run: () => setDraft((d) => ({ ...d, reply: p })) },
                        { label: 'Пожаловаться', run: () => setDlg({ report: { postId: p.id } }) },
                        (p.author_id === myId || isMod) && { label: 'Удалить', danger: true, run: () => del('post', p) },
                      ]} />
                    </Box>
                    {parent && <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary', borderLeft: '3px solid', borderColor: 'primary.main', pl: 1, my: 0.5 }}>@{parent.author}: {parent.content || 'вложение'}</Typography>}
                    {p.content && <Linkified text={p.content} />}
                    <Attachments items={p.attachments} />
                  </Box>
                </Box>
              );
            })}
            <div ref={bottomRef} />
          </Box>
        )}
      </Box>

      {route.level === 'thread' && (
        closedNow && !isMod ? (
          <Box sx={{ p: 1.5, textAlign: 'center', color: 'text.secondary', borderTop: '1px solid', borderColor: 'divider', display: 'flex', gap: 1, justifyContent: 'center', alignItems: 'center' }}>
            <LockRoundedIcon fontSize="small" /> Обсуждение закрыто — писать нельзя
          </Box>
        ) : (
          <Box sx={{ p: 1, borderTop: '1px solid', borderColor: 'divider', flexShrink: 0 }}>
            {draft.reply && <Chip size="small" icon={<ReplyRoundedIcon />} label={`Ответ @${draft.reply.author}`} onDelete={() => setDraft((d) => ({ ...d, reply: null }))} sx={{ mb: 0.5 }} />}
            {closedNow && <Typography sx={{ fontSize: 12, color: 'warning.main', mb: 0.5 }}>Закрыто — вы пишете как модератор</Typography>}
            <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 0.5 }}>
              <TextField
                fullWidth size="small" multiline maxRows={5} placeholder="Ваш ответ…" value={draft.text} data-testid="forum-reply-input"
                onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))}
              />
              <IconButton color="primary" aria-label="Отправить" disabled={busy} onClick={sendPost} data-testid="forum-send"><SendRoundedIcon /></IconButton>
            </Box>
            <AttachPicker myId={myId} value={draft.att} onChange={(att) => setDraft((d) => ({ ...d, att }))} disabled={busy} />
          </Box>
        )
      )}

      <Dialog open={dlg === 'topic'} onClose={() => setDlg(null)} fullWidth maxWidth="xs">
        <DialogTitle>Новая тема</DialogTitle>
        <DialogContent>
          <TextField autoFocus fullWidth size="small" label="Название (от 3 символов)" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} sx={{ mt: 1, mb: 1.5 }} slotProps={{ htmlInput: { maxLength: 80 } }} />
          <TextField fullWidth size="small" multiline minRows={2} label="Описание (необязательно)" value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} slotProps={{ htmlInput: { maxLength: 400 } }} />
        </DialogContent>
        <DialogActions><Button onClick={() => setDlg(null)}>Отмена</Button><Button variant="contained" disabled={busy || form.title.trim().length < 3} onClick={createTopic}>Создать</Button></DialogActions>
      </Dialog>

      <Dialog open={dlg === 'thread'} onClose={() => setDlg(null)} fullWidth maxWidth="sm">
        <DialogTitle>Новый тред</DialogTitle>
        <DialogContent>
          <TextField autoFocus fullWidth size="small" label="Заголовок" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} sx={{ mt: 1, mb: 1.5 }} slotProps={{ htmlInput: { maxLength: 120 } }} />
          <TextField fullWidth size="small" multiline minRows={4} label="Текст" value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} sx={{ mb: 1 }} />
          <AttachPicker myId={myId} value={form.att} onChange={(att) => setForm({ ...form, att })} />
        </DialogContent>
        <DialogActions><Button onClick={() => setDlg(null)}>Отмена</Button><Button variant="contained" disabled={busy || form.title.trim().length < 3} onClick={createThread}>Опубликовать</Button></DialogActions>
      </Dialog>

      <Dialog open={!!dlg?.report} onClose={() => setDlg(null)} fullWidth maxWidth="xs">
        <DialogTitle>Пожаловаться</DialogTitle>
        <DialogContent><TextField autoFocus fullWidth size="small" multiline minRows={2} label="Что не так?" value={reason} onChange={(e) => setReason(e.target.value)} sx={{ mt: 1 }} /></DialogContent>
        <DialogActions><Button onClick={() => setDlg(null)}>Отмена</Button><Button variant="contained" onClick={sendReport}>Отправить</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
