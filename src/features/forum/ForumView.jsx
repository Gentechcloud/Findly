import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Box, Typography, ButtonBase, IconButton, Button, TextField, Dialog, DialogTitle, DialogContent, DialogActions, CircularProgress, Chip, Alert, Snackbar,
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
import ShareRoundedIcon from '@mui/icons-material/ShareRounded';
import { supabase } from '../../lib/supabaseClient';
import { forumLink, shareLink, setForumAddress } from '../../lib/appLinks';
import { FormatBar } from '../../lib/richText';
import { countReadThread } from '../feed/feedLib';
import FindlyAvatar from '../../components/common/FindlyAvatar';
import VerifiedBadge from '../../components/common/VerifiedBadge';
import { Attachments, AttachPicker, Linkified, ActionMenu, timeText } from './forumLib';

const WIDE = 900; // с этой ширины форум раскрывается в три колонки: темы | треды | обсуждение

// Форум: Темы → Треды → Обсуждения. Автор темы/треда может закрыть обсуждение; модераторы — всё.
export default function ForumView({ myId, openTarget, onTargetHandled, syncAddress = false }) {
  const [route, setRoute] = useState({ level: 'topics' });
  const [isMod, setIsMod] = useState(false);
  const [topics, setTopics] = useState(null);
  const [threads, setThreads] = useState(null);
  const [posts, setPosts] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [dlg, setDlg] = useState(null); // 'topic' | 'thread' | {report}
  const [form, setForm] = useState({ title: '', text: '', att: [] });
  const [draft, setDraft] = useState({ text: '', att: [], reply: null });
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [wide, setWide] = useState(false);
  const [composerFocus, setComposerFocus] = useState(false);
  const rootRef = useRef(null);
  const replyRef = useRef(null);
  const formRef = useRef(null);
  const focusPost = useRef(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setWide(e.contentRect.width >= WIDE));
    ro.observe(el);
    setWide(el.getBoundingClientRect().width >= WIDE);
    return () => ro.disconnect();
  }, []);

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

  // Адресная строка показывает текущее место: /forum/thread/17
  useEffect(() => {
    if (!syncAddress) return undefined;
    if (route.level === 'thread') setForumAddress('thread', route.thread.num);
    else if (route.level === 'threads') setForumAddress('topic', route.topic.num);
    else setForumAddress(null);
    return () => setForumAddress(null);
  }, [syncAddress, route]);

  // Переход по ссылке / из поиска: тема, тред или сообщение
  useEffect(() => {
    if (!openTarget || !topics) return;
    (async () => {
      const topic = topics.find((t) => t.id === openTarget.topicId);
      if (topic) {
        if (openTarget.threadId) {
          const r = await rpc('forum_list_threads', { p_topic: topic.id });
          const thread = r.data?.find((t) => t.id === openTarget.threadId);
          setThreads(r.data || []);
          if (thread) { focusPost.current = openTarget.postId || null; setRoute({ level: 'thread', topic, thread }); setPosts(null); loadPosts(thread.id); }
          else setRoute({ level: 'threads', topic });
        } else { setRoute({ level: 'threads', topic }); setThreads(null); loadThreads(topic.id); }
      }
      onTargetHandled?.();
    })();
  }, [openTarget, topics]); // eslint-disable-line react-hooks/exhaustive-deps

  // Прокрутка к сообщению из ссылки
  useEffect(() => {
    if (!posts || !focusPost.current) return;
    const el = document.getElementById(`post-${focusPost.current}`);
    if (el) { el.scrollIntoView({ block: 'center' }); el.style.outline = '2px solid #F59E0B'; setTimeout(() => { el.style.outline = ''; }, 2500); }
    focusPost.current = null;
  }, [posts]);

  // Живое обновление открытого обсуждения
  useEffect(() => {
    if (route.level !== 'thread') return undefined;
    const t = setInterval(() => loadPosts(route.thread.id), 15000);
    return () => clearInterval(t);
  }, [route, loadPosts]);

  const openTopic = (topic) => { setRoute({ level: 'threads', topic }); setThreads(null); loadThreads(topic.id); };
  const openThread = (thread) => { countReadThread(thread.id); setRoute({ level: 'thread', topic: route.topic, thread }); setPosts(null); setDraft({ text: '', att: [], reply: null }); loadPosts(thread.id); };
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
    if (r.data) { setDraft({ text: '', att: [], reply: null }); await loadPosts(route.thread.id); }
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
  async function share(kind, item, title) {
    const res = await shareLink(forumLink(kind, item.num), title);
    if (res === 'copied') setToast('Ссылка скопирована');
    else if (res === 'failed') setToast(forumLink(kind, item.num));
  }

  const closedNow = route.level === 'thread' && (route.thread.closed || route.topic.closed);

  // ---------- содержимое колонок ----------
  const Loading = <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}><CircularProgress size={26} /></Box>;
  const Empty = ({ text }) => <Typography sx={{ textAlign: 'center', color: 'text.secondary', py: 5, px: 2 }}>{text}</Typography>;

  const card = { display: 'flex', alignItems: 'center', gap: 1.25, p: 1.5, borderRadius: '14px', textAlign: 'left', border: '1px solid', borderColor: 'divider', width: '100%', justifyContent: 'flex-start' };

  const topicsBody = topics === null ? Loading : topics.length === 0 ? <Empty text="Тем пока нет — создайте первую." /> : (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
      {topics.map((t) => (
        <ButtonBase key={t.id} onClick={() => openTopic(t)} data-testid="forum-topic" sx={{ ...card, bgcolor: route.topic?.id === t.id && wide ? 'action.selected' : (th) => th.m3.groupedItem }}>
          <ForumRoundedIcon sx={{ color: 'primary.main' }} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography noWrap sx={{ fontWeight: 700, fontSize: 15 }}>{t.pinned && <PushPinRoundedIcon sx={{ fontSize: 14, mr: 0.5, verticalAlign: '-2px' }} />}{t.title}</Typography>
            {t.description && <Typography noWrap sx={{ fontSize: 12.5, color: 'text.secondary' }}>{t.description}</Typography>}
            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>@{t.author} · {t.thread_count} {t.thread_count === 1 ? 'тред' : 'тредов'} · {timeText(t.last_activity)}</Typography>
          </Box>
          {t.closed && <LockRoundedIcon fontSize="small" sx={{ color: 'text.secondary' }} />}
        </ButtonBase>
      ))}
    </Box>
  );

  const threadsBody = threads === null ? Loading : threads.length === 0 ? <Empty text="В этой теме пока нет тредов." /> : (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
      {threads.map((t) => (
        <ButtonBase key={t.id} onClick={() => openThread(t)} data-testid="forum-thread" sx={{ ...card, bgcolor: route.thread?.id === t.id && wide ? 'action.selected' : (th) => th.m3.groupedItem }}>
          <FindlyAvatar src={t.author_avatar} name={t.author} seed={t.author} size={38} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography noWrap sx={{ fontWeight: 700, fontSize: 15 }}>{t.pinned && <PushPinRoundedIcon sx={{ fontSize: 14, mr: 0.5, verticalAlign: '-2px' }} />}{t.title}</Typography>
            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>#{t.num} · @{t.author} · {timeText(t.last_post_at)}</Typography>
          </Box>
          {t.closed && <LockRoundedIcon fontSize="small" sx={{ color: 'text.secondary' }} />}
          <Chip size="small" icon={<ChatBubbleOutlineRoundedIcon />} label={t.post_count} />
        </ButtonBase>
      ))}
    </Box>
  );

  const threadBody = route.thread && (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Box sx={{ p: 1.5, borderRadius: '16px', border: '1px solid', borderColor: 'primary.main', bgcolor: (th) => th.m3.groupedItem }} data-testid="forum-opening-post">
        <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 0.5 }}>#{route.thread.num} · @{route.thread.author} · {timeText(route.thread.created_at)}</Typography>
        {route.thread.body && <Linkified text={route.thread.body} />}
        <Attachments items={route.thread.attachments} />
        {route.thread.closed && <Chip size="small" icon={<LockRoundedIcon />} label="Обсуждение закрыто автором" sx={{ mt: 1 }} />}
      </Box>
      {posts === null ? Loading : posts.length === 0 ? <Empty text="Ответов пока нет." /> : posts.map((p) => {
        const parent = p.reply_to ? posts.find((x) => x.id === p.reply_to) : null;
        return (
          <Box key={p.id} id={`post-${p.id}`} data-testid="forum-post" sx={{ display: 'flex', gap: 1, p: 1.25, borderRadius: '16px', bgcolor: p.author_id === myId ? 'primary.container' : 'action.hover' }}>
            <FindlyAvatar src={p.author_avatar} name={p.author_name || p.author} seed={p.author} size={36} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                <Typography noWrap sx={{ fontWeight: 700, fontSize: 14 }}>{p.author_name || p.author}{p.author_verified && <VerifiedBadge size={14} />}</Typography>
                <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>@{p.author} · {timeText(p.created_at)}</Typography>
                <Box sx={{ flex: 1 }} />
                <ActionMenu actions={[
                  !closedNow && { label: 'Ответить', run: () => setDraft((d) => ({ ...d, reply: p })) },
                  { label: 'Поделиться ссылкой', run: () => share('post', p, 'Сообщение на форуме Findly') },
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
    </Box>
  );

  const composer = route.level === 'thread' && (
    closedNow && !isMod ? (
      <Box sx={{ p: 1.5, textAlign: 'center', color: 'text.secondary', borderTop: '1px solid', borderColor: 'divider', display: 'flex', gap: 1, justifyContent: 'center', alignItems: 'center' }}>
        <LockRoundedIcon fontSize="small" /> Обсуждение закрыто — писать нельзя
      </Box>
    ) : (
      <Box sx={{ p: 1, borderTop: '1px solid', borderColor: 'divider', flexShrink: 0 }}>
        {draft.reply && <Chip size="small" icon={<ReplyRoundedIcon />} label={`Ответ @${draft.reply.author}`} onDelete={() => setDraft((d) => ({ ...d, reply: null }))} sx={{ mb: 0.5 }} />}
        {closedNow && <Typography sx={{ fontSize: 12, color: 'warning.main', mb: 0.5 }}>Закрыто — вы пишете как модератор</Typography>}
        {(composerFocus || draft.text) && <Box sx={{ mb: 0.5 }}><FormatBar dense getInput={() => replyRef.current} value={draft.text} onChange={(text) => setDraft((d) => ({ ...d, text }))} /></Box>}
        <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 0.5 }}>
          <TextField
            fullWidth size="small" multiline maxRows={5} placeholder="Ваш ответ…" value={draft.text} data-testid="forum-reply-input" inputRef={replyRef}
            onFocus={() => setComposerFocus(true)} onBlur={() => setComposerFocus(false)}
            onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))}
          />
          <IconButton color="primary" aria-label="Отправить" disabled={busy} onClick={sendPost} data-testid="forum-send"><SendRoundedIcon /></IconButton>
        </Box>
        <AttachPicker myId={myId} value={draft.att} onChange={(att) => setDraft((d) => ({ ...d, att }))} disabled={busy} />
      </Box>
    )
  );

  // ---------- шапки колонок ----------
  const refreshBtn = (fn) => <IconButton size="small" aria-label="Обновить" onClick={fn}><RefreshRoundedIcon fontSize="small" /></IconButton>;
  const topicsHead = (
    <>
      <Typography noWrap sx={{ flex: 1, fontSize: 17, fontWeight: 700 }}>Темы</Typography>
      {refreshBtn(loadTopics)}
      <Button size="small" variant="contained" startIcon={<AddRoundedIcon />} onClick={() => { setForm({ title: '', text: '', att: [] }); setDlg('topic'); }}>Тема</Button>
    </>
  );
  const threadsHead = route.topic && (
    <>
      {!wide && <IconButton onClick={back} aria-label="Назад" size="small"><ArrowBackRoundedIcon /></IconButton>}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap sx={{ fontSize: 16, fontWeight: 700 }}>{route.topic.title}</Typography>
        <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary' }}>{route.topic.description || `Тема #${route.topic.num}`}</Typography>
      </Box>
      {refreshBtn(() => loadThreads(route.topic.id))}
      {(!route.topic.closed || isMod) && <Button size="small" variant="contained" startIcon={<AddRoundedIcon />} onClick={() => { setForm({ title: '', text: '', att: [] }); setDlg('thread'); }}>Тред</Button>}
      <ActionMenu actions={[
        { label: 'Поделиться темой', run: () => share('topic', route.topic, route.topic.title) },
        canClose(route.topic.created_by) && { label: route.topic.closed ? 'Открыть тему' : 'Закрыть тему', run: () => setClosed('topic', route.topic, !route.topic.closed) },
        isMod && { label: route.topic.pinned ? 'Открепить тему' : 'Закрепить тему', run: () => pin('topic', route.topic) },
        canClose(route.topic.created_by) && { label: 'Удалить тему', danger: true, run: () => del('topic', route.topic) },
      ]} />
    </>
  );
  const threadHead = route.thread && (
    <>
      {!wide && <IconButton onClick={back} aria-label="Назад" size="small"><ArrowBackRoundedIcon /></IconButton>}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap sx={{ fontSize: 16, fontWeight: 700 }}>{route.thread.title}</Typography>
        <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary' }}>Тема: {route.topic.title}</Typography>
      </Box>
      <IconButton size="small" aria-label="Поделиться ссылкой" data-testid="forum-share" onClick={() => share('thread', route.thread, route.thread.title)}><ShareRoundedIcon fontSize="small" /></IconButton>
      {refreshBtn(() => loadPosts(route.thread.id))}
      <ActionMenu actions={[
        canClose(route.thread.created_by) && { label: route.thread.closed ? 'Открыть обсуждение' : 'Закрыть обсуждение', run: () => setClosed('thread', route.thread, !route.thread.closed) },
        isMod && { label: route.thread.pinned ? 'Открепить тред' : 'Закрепить тред', run: () => pin('thread', route.thread) },
        { label: 'Пожаловаться', run: () => setDlg({ report: { threadId: route.thread.id } }) },
        canClose(route.thread.created_by) && { label: 'Удалить тред', danger: true, run: () => del('thread', route.thread) },
      ]} />
    </>
  );

  const headSx = { display: 'flex', alignItems: 'center', gap: 0.75, px: 1.5, py: 1, borderBottom: '1px solid', borderColor: 'divider', flexShrink: 0, minHeight: 52 };
  const pane = (head, body, foot, extra) => (
    <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0, ...extra }}>
      <Box sx={headSx}>{head}</Box>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', p: 1.25 }}>{body}</Box>
      {foot}
    </Box>
  );
  const placeholder = (text) => <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'text.secondary', p: 3, textAlign: 'center' }}>{text}</Box>;

  return (
    <Box ref={rootRef} sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, width: '100%' }} data-testid="forum-view" data-layout={wide ? 'wide' : 'narrow'}>
      {error && <Alert severity="error" sx={{ m: 1 }} onClose={() => setError('')}>{error}</Alert>}
      {wide ? (
        <Box sx={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: 'minmax(240px, 300px) minmax(280px, 360px) minmax(0, 1fr)', '& > *': { borderRight: '1px solid', borderColor: 'divider' }, '& > *:last-child': { borderRight: 0 } }}>
          {pane(topicsHead, topicsBody)}
          {route.topic ? pane(threadsHead, threadsBody) : placeholder('Выберите тему слева')}
          {route.thread ? pane(threadHead, threadBody, composer) : placeholder(route.topic ? 'Выберите тред — или создайте новый' : '')}
        </Box>
      ) : (
        <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          {route.level === 'topics' && pane(topicsHead, topicsBody, null, { flex: 1 })}
          {route.level === 'threads' && pane(threadsHead, threadsBody, null, { flex: 1 })}
          {route.level === 'thread' && pane(threadHead, threadBody, composer, { flex: 1 })}
        </Box>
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
          <Box sx={{ mb: 0.75 }}><FormatBar dense getInput={() => formRef.current} value={form.text} onChange={(text) => setForm((f) => ({ ...f, text }))} /></Box>
          <TextField fullWidth size="small" multiline minRows={4} label="Текст" value={form.text} inputRef={formRef} onChange={(e) => setForm({ ...form, text: e.target.value })} sx={{ mb: 1 }} />
          <AttachPicker myId={myId} value={form.att} onChange={(att) => setForm({ ...form, att })} />
        </DialogContent>
        <DialogActions><Button onClick={() => setDlg(null)}>Отмена</Button><Button variant="contained" disabled={busy || form.title.trim().length < 3} onClick={createThread}>Опубликовать</Button></DialogActions>
      </Dialog>

      <Dialog open={!!dlg?.report} onClose={() => setDlg(null)} fullWidth maxWidth="xs">
        <DialogTitle>Пожаловаться</DialogTitle>
        <DialogContent><TextField autoFocus fullWidth size="small" multiline minRows={2} label="Что не так?" value={reason} onChange={(e) => setReason(e.target.value)} sx={{ mt: 1 }} /></DialogContent>
        <DialogActions><Button onClick={() => setDlg(null)}>Отмена</Button><Button variant="contained" onClick={sendReport}>Отправить</Button></DialogActions>
      </Dialog>
      <Snackbar open={!!toast} autoHideDuration={3500} onClose={() => setToast('')} message={toast} />
    </Box>
  );
}
