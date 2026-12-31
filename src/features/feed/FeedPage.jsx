import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Box, Typography, IconButton, Button, ButtonBase, Tabs, Tab, Chip, TextField, Dialog, DialogTitle, DialogContent, DialogActions, MenuItem,
  CircularProgress, Snackbar, Alert, ToggleButton, ToggleButtonGroup, Fab,
} from '@mui/material';
import ArrowUpwardRoundedIcon from '@mui/icons-material/ArrowUpwardRounded';
import ArrowDownwardRoundedIcon from '@mui/icons-material/ArrowDownwardRounded';
import ChatBubbleOutlineRoundedIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import ReplyRoundedIcon from '@mui/icons-material/ReplyRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import { supabase } from '../../lib/supabaseClient';
import FindlyAvatar from '../../components/common/FindlyAvatar';
import VerifiedBadge from '../../components/common/VerifiedBadge';
import { RichText, FormatBar } from '../../lib/richText';
import { Attachments, AttachPicker, ActionMenu, timeText } from '../forum/forumLib';
import ForumView from '../forum/ForumView';
import { SORTS, buildTree, scoreText, countSeenPost, countReadThread, flushSeen } from './feedLib';

const PAGE = 15;

function VoteColumn({ score, mine, onVote, horizontal }) {
  const btn = (v, Icon, label) => (
    <IconButton size="small" aria-label={label} data-testid={v === 1 ? 'vote-up' : 'vote-down'} onClick={() => onVote(mine === v ? 0 : v)}
      sx={{ color: mine === v ? (v === 1 ? 'success.main' : 'error.main') : 'text.secondary' }}><Icon fontSize="small" /></IconButton>
  );
  return (
    <Box sx={{ display: 'flex', flexDirection: horizontal ? 'row' : 'column', alignItems: 'center', gap: horizontal ? 0.25 : 0 }}>
      {btn(1, ArrowUpwardRoundedIcon, 'Нравится')}
      <Typography data-testid="vote-score" sx={{ fontSize: 13, fontWeight: 700, minWidth: 22, textAlign: 'center', color: mine === 1 ? 'success.main' : mine === -1 ? 'error.main' : 'text.primary' }}>{scoreText(score)}</Typography>
      {btn(-1, ArrowDownwardRoundedIcon, 'Не нравится')}
    </Box>
  );
}

function PostCard({ post, onOpen, onVote, onCommunity }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { countSeenPost(); io.disconnect(); } }, { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const first = post.attachments?.find((a) => a.kind === 'image' || a.kind === 'video');
  return (
    <Box ref={ref} data-testid="feed-post" sx={{ borderRadius: '16px', border: '1px solid', borderColor: 'divider', bgcolor: (t) => t.m3.groupedItem, overflow: 'hidden' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, p: 1.25 }}>
        <FindlyAvatar src={post.community_avatar || post.author_avatar} name={post.community || post.author_name} seed={post.author} size={36} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography noWrap sx={{ fontSize: 14, fontWeight: 700 }}>
            {post.community ? (
              <ButtonBase onClick={() => onCommunity(post)} sx={{ fontWeight: 700, fontSize: 14 }}>{post.community}</ButtonBase>
            ) : (post.author_name || post.author)}
            {!post.community && post.author_verified && <VerifiedBadge size={14} />}
          </Typography>
          <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary' }}>{post.community ? `@${post.author} · ` : `@${post.author} · `}{timeText(post.created_at)}{post.kind === 'thread' ? ' · обсуждение' : ''}</Typography>
        </Box>
      </Box>
      <ButtonBase onClick={() => onOpen(post)} sx={{ display: 'block', width: '100%', textAlign: 'left' }}>
        {post.title && <Typography sx={{ px: 1.5, pb: 0.5, fontWeight: 700, fontSize: 17 }}>{post.title}</Typography>}
        {post.body && <Typography component="div" sx={{ px: 1.5, pb: 1, fontSize: 14.5, display: '-webkit-box', WebkitLineClamp: 6, WebkitBoxOrient: 'vertical', overflow: 'hidden', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}><RichText text={post.body} /></Typography>}
        {first && (first.kind === 'image'
          ? <Box component="img" src={first.url} alt="" loading="lazy" sx={{ width: '100%', maxHeight: 460, objectFit: 'cover', display: 'block' }} />
          : <Box component="video" src={first.url} muted playsInline preload="metadata" sx={{ width: '100%', maxHeight: 460, bgcolor: '#000', display: 'block' }} />)}
      </ButtonBase>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1, py: 0.5 }}>
        <VoteColumn horizontal score={post.score} mine={post.my_vote} onVote={(v) => onVote(post, v)} />
        <Button size="small" startIcon={<ChatBubbleOutlineRoundedIcon />} onClick={() => onOpen(post)} sx={{ color: 'text.secondary' }} data-testid="feed-open">{post.comment_count}</Button>
        {post.attachments?.length > 1 && <Chip size="small" label={`+${post.attachments.length - 1} вложений`} />}
      </Box>
    </Box>
  );
}

function CommentNode({ c, depth, myId, canMod, onReply, onVote, onDelete }) {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <Box sx={{ ml: depth ? 1.5 : 0, pl: depth ? 1.25 : 0, borderLeft: depth ? '2px solid' : 'none', borderColor: 'divider', mt: 1 }} data-testid="feed-comment">
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
        <FindlyAvatar src={c.author_avatar} name={c.author_name || c.author} seed={c.author} size={24} />
        <ButtonBase onClick={() => setCollapsed((x) => !x)} sx={{ fontSize: 13, fontWeight: 700 }}>@{c.author}</ButtonBase>
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{timeText(c.created_at)}{collapsed ? ` · свёрнуто (${c.children.length})` : ''}</Typography>
      </Box>
      {!collapsed && (
        <>
          {c.removed ? <Typography sx={{ fontSize: 14, color: 'text.secondary', fontStyle: 'italic', my: 0.5 }}>[удалено]</Typography> : (
            <Box sx={{ my: 0.25 }}>
              {c.body && <Typography component="div" sx={{ fontSize: 14.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}><RichText text={c.body} linkify /></Typography>}
              <Attachments items={c.attachments} />
            </Box>
          )}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            {!c.removed && <VoteColumn horizontal score={c.score} mine={c.my_vote} onVote={(v) => onVote(c, v)} />}
            {!c.removed && <Button size="small" startIcon={<ReplyRoundedIcon />} onClick={() => onReply(c)} sx={{ color: 'text.secondary' }}>Ответить</Button>}
            {!c.removed && (c.author_id === myId || canMod) && <ActionMenu actions={[{ label: 'Удалить', danger: true, run: () => onDelete(c) }]} />}
          </Box>
          {c.children.map((k) => <CommentNode key={k.id} c={k} depth={depth + 1} myId={myId} canMod={canMod} onReply={onReply} onVote={onVote} onDelete={onDelete} />)}
        </>
      )}
    </Box>
  );
}

function PostDialog({ post: initial, myId, isMod, onClose, onChanged, toast }) {
  const [post, setPost] = useState(initial);
  const [comments, setComments] = useState(null);
  const [draft, setDraft] = useState({ text: '', att: [], parent: null });
  const [busy, setBusy] = useState(false);
  const taRef = useRef(null);
  const load = useCallback(async () => {
    const { data } = await supabase.rpc('feed_comments_list', { p_post: initial.id });
    setComments(Array.isArray(data) ? data : []);
  }, [initial.id]);
  useEffect(() => { load(); countReadThread(initial.id); }, [load, initial.id]);

  async function votePost(v) {
    const { data, error } = await supabase.rpc('feed_vote', { p_post: post.id, p_value: v });
    if (error) { toast(error.message); return; }
    setPost((p) => ({ ...p, my_vote: v, score: data })); onChanged();
  }
  async function voteComment(c, v) {
    const { data, error } = await supabase.rpc('feed_comment_vote', { p_comment: c.id, p_value: v });
    if (error) { toast(error.message); return; }
    setComments((list) => list.map((x) => (x.id === c.id ? { ...x, my_vote: v, score: data } : x)));
  }
  async function send() {
    if (!draft.text.trim() && !draft.att.length) return;
    setBusy(true);
    const { error } = await supabase.rpc('feed_comment_add', { p_post: post.id, p_parent: draft.parent?.id || null, p_body: draft.text, p_att: draft.att });
    setBusy(false);
    if (error) { toast(error.message); return; }
    setDraft({ text: '', att: [], parent: null }); load(); onChanged();
  }
  async function del(kind, id) {
    if (!window.confirm('Удалить?')) return;
    const { error } = await supabase.rpc('feed_delete', { p_kind: kind, p_id: id });
    if (error) { toast(error.message); return; }
    if (kind === 'post') { onChanged(); onClose(); } else load();
  }
  const tree = buildTree(comments || []);
  return (
    <Dialog open fullScreen onClose={onClose}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1, pt: 'calc(env(safe-area-inset-top, 0px) + 6px)', pb: 0.5, borderBottom: '1px solid', borderColor: 'divider' }}>
        <IconButton onClick={onClose} aria-label="Закрыть пост"><CloseRoundedIcon /></IconButton>
        <Typography noWrap sx={{ flex: 1, fontWeight: 700 }}>{post.community || `@${post.author}`}</Typography>
        {(post.author_id === myId || isMod) && <ActionMenu actions={[{ label: 'Удалить пост', danger: true, run: () => del('post', post.id) }]} />}
      </Box>
      <Box sx={{ flex: 1, overflowY: 'auto', p: 1.5, maxWidth: 820, width: '100%', mx: 'auto' }}>
        {post.title && <Typography sx={{ fontWeight: 800, fontSize: 21, mb: 0.75 }}>{post.title}</Typography>}
        {post.body && <Typography component="div" sx={{ fontSize: 15.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}><RichText text={post.body} linkify /></Typography>}
        <Attachments items={post.attachments} />
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1 }}>
          <VoteColumn horizontal score={post.score} mine={post.my_vote} onVote={votePost} />
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>@{post.author} · {timeText(post.created_at)} · {post.comment_count} комментариев</Typography>
        </Box>
        <Box sx={{ mt: 2, pt: 1, borderTop: '1px solid', borderColor: 'divider' }}>
          {comments === null ? <Box sx={{ textAlign: 'center', py: 3 }}><CircularProgress size={24} /></Box>
            : tree.length === 0 ? <Typography color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>Комментариев пока нет — начните ветку.</Typography>
              : tree.map((c) => <CommentNode key={c.id} c={c} depth={0} myId={myId} canMod={isMod} onReply={(x) => { setDraft((d) => ({ ...d, parent: x })); taRef.current?.focus(); }} onVote={voteComment} onDelete={(x) => del('comment', x.id)} />)}
        </Box>
      </Box>
      <Box sx={{ p: 1, borderTop: '1px solid', borderColor: 'divider' }}>
        {draft.parent && <Chip size="small" icon={<ReplyRoundedIcon />} label={`Ответ @${draft.parent.author}`} onDelete={() => setDraft((d) => ({ ...d, parent: null }))} sx={{ mb: 0.5 }} />}
        <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'flex-end' }}>
          <TextField fullWidth size="small" multiline maxRows={5} placeholder="Комментарий…" value={draft.text} inputRef={taRef} data-testid="feed-comment-input" onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))} />
          <Button variant="contained" disabled={busy} onClick={send} data-testid="feed-comment-send">Отправить</Button>
        </Box>
        <AttachPicker myId={myId} value={draft.att} onChange={(att) => setDraft((d) => ({ ...d, att }))} disabled={busy} />
      </Box>
    </Dialog>
  );
}

function ComposeDialog({ open, onClose, myId, communities, defaultChat, onPosted, toast }) {
  const [f, setF] = useState({ title: '', body: '', att: [], chat: '', kind: 'post' });
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  useEffect(() => { if (open) setF({ title: '', body: '', att: [], chat: defaultChat || '', kind: 'post' }); }, [open, defaultChat]);
  const mine = communities.filter((c) => c.can_publish);
  async function publish() {
    setBusy(true);
    const { error } = await supabase.rpc('feed_publish', { p_title: f.title, p_body: f.body, p_att: f.att, p_chat: f.chat || null, p_kind: f.kind });
    setBusy(false);
    if (error) { toast(error.message); return; }
    onPosted(); onClose();
  }
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Новая публикация</DialogTitle>
      <DialogContent>
        <ToggleButtonGroup exclusive size="small" fullWidth value={f.kind} onChange={(_, v) => v && setF({ ...f, kind: v })} sx={{ mb: 1.5, mt: 0.5 }}>
          <ToggleButton value="post">Пост</ToggleButton>
          <ToggleButton value="thread">Тема для обсуждения</ToggleButton>
        </ToggleButtonGroup>
        {mine.length > 0 && (
          <TextField select fullWidth size="small" label="Опубликовать от имени" value={f.chat} onChange={(e) => setF({ ...f, chat: e.target.value })} sx={{ mb: 1.5 }} data-testid="feed-as">
            <MenuItem value="">Меня ({'@'}ник)</MenuItem>
            {mine.map((c) => <MenuItem key={c.chat_id} value={c.chat_id}>{c.title} · {c.type === 'channel' ? 'канал' : 'группа'}</MenuItem>)}
          </TextField>
        )}
        <TextField fullWidth size="small" label={f.kind === 'thread' ? 'Вопрос или тема' : 'Заголовок (необязательно)'} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} sx={{ mb: 1.5 }} slotProps={{ htmlInput: { maxLength: 140 } }} data-testid="feed-title" />
        <Box sx={{ mb: 0.75 }}><FormatBar dense getInput={() => ref.current} value={f.body} onChange={(body) => setF((x) => ({ ...x, body }))} /></Box>
        <TextField fullWidth size="small" multiline minRows={4} label="Текст" value={f.body} inputRef={ref} onChange={(e) => setF({ ...f, body: e.target.value })} sx={{ mb: 1 }} data-testid="feed-body" />
        <AttachPicker myId={myId} value={f.att} onChange={(att) => setF({ ...f, att })} disabled={busy} />
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Отмена</Button><Button variant="contained" disabled={busy || (!f.title.trim() && !f.body.trim() && !f.att.length)} onClick={publish} data-testid="feed-publish">Опубликовать</Button></DialogActions>
    </Dialog>
  );
}

// Лента: смесь соцсети и Reddit. Вкладки: Лента · Сообщества · Форум
export default function FeedPage({ myId }) {
  const [tab, setTab] = useState(0);
  const [sort, setSort] = useState('hot');
  const [posts, setPosts] = useState(null);
  const [more, setMore] = useState(false);
  const [community, setCommunity] = useState(null); // {chat_id, title}
  const [communities, setCommunities] = useState([]);
  const [open, setOpen] = useState(null);
  const [compose, setCompose] = useState(false);
  const [isMod, setIsMod] = useState(false);
  const [msg, setMsg] = useState('');
  const loading = useRef(false);

  const load = useCallback(async (reset = true) => {
    if (loading.current) return;
    loading.current = true;
    const offset = reset ? 0 : (posts?.length || 0);
    const { data, error } = await supabase.rpc('feed_list', { p_sort: sort, p_limit: PAGE, p_offset: offset, p_chat: community?.chat_id || null, p_author: null });
    loading.current = false;
    if (error) { setMsg(error.message); if (reset) setPosts([]); return; }
    const rows = Array.isArray(data) ? data : [];
    setMore(rows.length === PAGE);
    setPosts((prev) => (reset ? rows : [...(prev || []), ...rows]));
  }, [sort, community, posts?.length]);

  useEffect(() => { setPosts(null); load(true); }, [sort, community]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    supabase.rpc('feed_communities').then(({ data }) => setCommunities(Array.isArray(data) ? data : []));
    Promise.all([supabase.rpc('is_admin'), supabase.rpc('is_staff')]).then(([a, s]) => setIsMod(!!a.data || !!s.data));
    return () => flushSeen();
  }, []);

  async function vote(post, v) {
    const { data, error } = await supabase.rpc('feed_vote', { p_post: post.id, p_value: v });
    if (error) { setMsg(error.message); return; }
    setPosts((list) => list.map((p) => (p.id === post.id ? { ...p, my_vote: v, score: data } : p)));
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, width: '100%', maxWidth: 860, mx: 'auto' }} data-testid="feed-page">
      <Box sx={{ px: 1.5, pt: 1, flexShrink: 0 }}>
        <Typography className="ant-serif" sx={{ fontSize: 26, fontWeight: 800, lineHeight: 1.1 }}>{community ? community.title : 'Лента'}</Typography>
        <Tabs value={tab} onChange={(_, v) => { setTab(v); setCommunity(null); }} variant="fullWidth" sx={{ minHeight: 40 }}>
          <Tab label="Лента" sx={{ minHeight: 40 }} /><Tab label="Сообщества" sx={{ minHeight: 40 }} data-testid="tab-communities" /><Tab label="Форум" sx={{ minHeight: 40 }} data-testid="tab-forum" />
        </Tabs>
      </Box>

      {(tab === 0 || (tab === 1 && community)) && (
        <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', p: 1.25, position: 'relative' }}>
          <Box sx={{ display: 'flex', gap: 0.75, mb: 1.25, alignItems: 'center' }}>
            {SORTS.map((s) => <Chip key={s.id} label={s.label} onClick={() => setSort(s.id)} color={sort === s.id ? 'primary' : 'default'} variant={sort === s.id ? 'filled' : 'outlined'} />)}
            {community && <Chip label="Все посты" onClick={() => { setCommunity(null); setTab(0); }} onDelete={() => { setCommunity(null); setTab(0); }} />}
          </Box>
          {posts === null ? <Box sx={{ textAlign: 'center', py: 6 }}><CircularProgress size={28} /></Box>
            : posts.length === 0 ? <Typography color="text.secondary" sx={{ textAlign: 'center', py: 6 }}>Здесь пока пусто — опубликуйте первый пост.</Typography>
              : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25, pb: 10 }}>
                  {posts.map((p) => <PostCard key={p.id} post={p} onOpen={setOpen} onVote={vote} onCommunity={(x) => { setCommunity({ chat_id: x.chat_id, title: x.community }); setTab(1); }} />)}
                  {more && <Button onClick={() => load(false)} data-testid="feed-more">Показать ещё</Button>}
                </Box>
              )}
          <Fab color="primary" aria-label="Новая публикация" onClick={() => setCompose(true)} data-testid="feed-compose" sx={{ position: 'sticky', float: 'right', bottom: 16, mr: 0.5 }}><AddRoundedIcon /></Fab>
        </Box>
      )}

      {tab === 1 && !community && (
        <Box sx={{ flex: 1, overflowY: 'auto', p: 1.25 }}>
          {communities.length === 0 ? <Typography color="text.secondary" sx={{ textAlign: 'center', py: 6 }}>Сообществ пока нет. Публиковать в ленту от имени канала или группы могут их модераторы.</Typography>
            : communities.map((c) => (
              <ButtonBase key={c.chat_id} onClick={() => setCommunity({ chat_id: c.chat_id, title: c.title })} data-testid="community-item" sx={{ display: 'flex', width: '100%', gap: 1.25, p: 1.25, mb: 0.75, borderRadius: '14px', border: '1px solid', borderColor: 'divider', textAlign: 'left', justifyContent: 'flex-start' }}>
                <FindlyAvatar src={c.avatar_url} name={c.title} seed={c.chat_id} size={42} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography noWrap sx={{ fontWeight: 700 }}>{c.title}</Typography>
                  <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>{c.type === 'channel' ? 'Канал' : 'Группа'} · {c.members} участн. · рейтинг {c.feed_rating}</Typography>
                </Box>
                <GroupsRoundedIcon sx={{ color: 'text.secondary' }} />
              </ButtonBase>
            ))}
        </Box>
      )}

      {tab === 2 && <Box sx={{ flex: 1, minHeight: 0, display: 'flex' }}><ForumView myId={myId} /></Box>}

      {open && <PostDialog post={open} myId={myId} isMod={isMod} onClose={() => setOpen(null)} onChanged={() => load(true)} toast={setMsg} />}
      <ComposeDialog open={compose} onClose={() => setCompose(false)} myId={myId} communities={communities} defaultChat={community?.chat_id} onPosted={() => load(true)} toast={setMsg} />
      <Snackbar open={!!msg} autoHideDuration={5000} onClose={() => setMsg('')}><Alert severity="warning" onClose={() => setMsg('')} sx={{ maxWidth: 420 }}>{msg}</Alert></Snackbar>
    </Box>
  );
}
