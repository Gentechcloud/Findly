import { useEffect, useRef, useState } from 'react';
import {
  Dialog, Box, Typography, IconButton, InputBase, CircularProgress, Alert, useMediaQuery,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import { supabase } from '../../lib/supabaseClient';
import FindlyAvatar from '../../components/common/FindlyAvatar';
import VerifiedBadge from '../../components/common/VerifiedBadge';
import SwipeToReply from '../../components/common/SwipeToReply';
import { useBackHandler } from '../../native';
import Stack from '../../components/common/Stack';

// Универсальная лента комментариев (каналы и публикации на странице):
// ответы смахиванием вправо/влево или двойным нажатием, цитата ответа, переход к исходному комментарию.
export default function CommentsPanel({
  open, onClose, title = 'Комментарии', load, subscribe, add, remove,
  myId, membersById = {}, canModerate = false, enabled = true,
}) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  const [comments, setComments] = useState([]);
  const [extraProfiles, setExtraProfiles] = useState({});
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState(null); // { id, name, text }
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);
  const fns = useRef({});
  fns.current = { load, subscribe, add, remove };
  useBackHandler(open, onClose);

  async function reload() {
    const rows = await fns.current.load();
    setComments(rows || []);
    setLoading(false);
  }

  useEffect(() => {
    if (!open) return undefined;
    setLoading(true); setError(''); setDraft(''); setReplyTo(null);
    reload();
    const unsubscribe = fns.current.subscribe?.(() => reload());
    return () => { unsubscribe?.(); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Профили авторов, которых нет в списке участников
  useEffect(() => {
    const unknown = [...new Set(comments.map((c) => c.user_id))].filter((id) => !membersById[id] && !extraProfiles[id]);
    if (!unknown.length) return;
    supabase.from('profiles').select('id, username, first_name, last_name, avatar_url, is_verified, badge').in('id', unknown)
      .then(({ data }) => setExtraProfiles((prev) => ({ ...prev, ...Object.fromEntries((data || []).map((p) => [p.id, p])) })));
  }, [comments]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [comments.length]);

  const person = (id) => membersById[id] || extraProfiles[id];
  const nameOf = (id) => {
    if (id === myId) return 'Вы';
    const p = person(id);
    return p ? `${p.first_name || ''} ${p.last_name || ''}`.trim() || p.username : 'Пользователь';
  };
  const byId = Object.fromEntries(comments.map((c) => [c.id, c]));

  function startReply(c) {
    if (!enabled) return;
    setReplyTo({ id: c.id, name: nameOf(c.user_id), text: c.content.replace(/\s+/g, ' ').slice(0, 80) });
  }

  function jumpTo(id) {
    const el = document.getElementById(`comment-${id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.animate([{ backgroundColor: 'rgba(120,120,255,0.25)' }, { backgroundColor: 'transparent' }], { duration: 1400 });
  }

  async function send() {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true); setError('');
    const { error: err } = await fns.current.add(text, replyTo?.id || null);
    setSending(false);
    if (err) { setError(err.message); return; }
    setDraft(''); setReplyTo(null);
    reload();
  }

  async function removeComment(id) {
    const { error: err } = await fns.current.remove(id);
    if (err) setError(err.message); else setComments((prev) => prev.filter((c) => c.id !== id));
  }

  return (
    <Dialog open={open} onClose={onClose} fullScreen={!isDesktop} fullWidth maxWidth="sm" slotProps={{ paper: { sx: { height: isDesktop ? '80vh' : '100%' } } }}>
      <Stack direction="row" alignItems="center" sx={{ px: 2, pt: 'calc(env(safe-area-inset-top, 0px) + 8px)', pb: 1, borderBottom: '0.5px solid', borderColor: 'divider' }}>
        <Typography variant="titleMedium" sx={{ flex: 1 }}>{title} · {comments.length}</Typography>
        <IconButton onClick={onClose}><CloseRoundedIcon /></IconButton>
      </Stack>

      <Box sx={{ flex: 1, overflowY: 'auto', p: 2 }}>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={24} /></Box>
        ) : comments.length === 0 ? (
          <Typography variant="bodyMedium" color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
            Комментариев пока нет — напишите первым!
          </Typography>
        ) : (
          <Stack spacing={2}>
            {comments.map((c) => {
              const p = person(c.user_id);
              const quoted = c.reply_to_id ? byId[c.reply_to_id] : null;
              return (
                <SwipeToReply key={c.id} disabled={!enabled} onReply={() => startReply(c)}>
                  <Stack
                    id={`comment-${c.id}`} direction="row" spacing={1.25} alignItems="flex-start"
                    onDoubleClick={() => startReply(c)} sx={{ borderRadius: 2, py: 0.25 }}
                  >
                    <FindlyAvatar src={p?.avatar_url} name={nameOf(c.user_id)} seed={p?.username} size={34} />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Stack direction="row" spacing={1} alignItems="baseline">
                        <Typography sx={{ fontSize: 14, fontWeight: 600 }}>
                          {nameOf(c.user_id)}{p?.is_verified && <VerifiedBadge badge={p?.badge} size={14} />}
                        </Typography>
                        <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                          {new Date(c.created_at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                        </Typography>
                      </Stack>
                      {c.reply_to_id && (
                        <Box
                          onClick={() => quoted && jumpTo(quoted.id)}
                          sx={{ borderLeft: '3px solid', borderColor: 'primary.main', pl: 1, my: 0.4, cursor: quoted ? 'pointer' : 'default', opacity: 0.9 }}
                        >
                          <Typography noWrap sx={{ fontSize: 12.5, fontWeight: 600, color: 'primary.main' }}>
                            {quoted ? nameOf(quoted.user_id) : 'Комментарий'}
                          </Typography>
                          <Typography noWrap sx={{ fontSize: 13, color: 'text.secondary' }}>
                            {quoted ? quoted.content : 'удалён'}
                          </Typography>
                        </Box>
                      )}
                      <Typography sx={{ fontSize: 15, wordBreak: 'break-word', whiteSpace: 'pre-wrap' }}>{c.content}</Typography>
                    </Box>
                    {(c.user_id === myId || canModerate) && (
                      <IconButton size="small" onClick={() => removeComment(c.id)} title="Удалить"><DeleteOutlineRoundedIcon fontSize="small" /></IconButton>
                    )}
                  </Stack>
                </SwipeToReply>
              );
            })}
            <div ref={bottomRef} />
          </Stack>
        )}
      </Box>

      {error && <Alert severity="error" sx={{ mx: 2, mb: 1, borderRadius: 3 }} onClose={() => setError('')}>{error}</Alert>}

      {enabled ? (
        <Box sx={{ borderTop: '0.5px solid', borderColor: 'divider' }}>
          {replyTo && (
            <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 2, py: 0.75, bgcolor: 'action.hover' }}>
              <Box sx={{ width: 3, alignSelf: 'stretch', bgcolor: 'primary.main', borderRadius: 1 }} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography noWrap sx={{ fontSize: 12.5, fontWeight: 600, color: 'primary.main' }}>Ответ: {replyTo.name}</Typography>
                <Typography noWrap sx={{ fontSize: 13, color: 'text.secondary' }}>{replyTo.text}</Typography>
              </Box>
              <IconButton size="small" onClick={() => setReplyTo(null)}><CloseRoundedIcon fontSize="small" /></IconButton>
            </Stack>
          )}
          <Stack direction="row" alignItems="center" spacing={1} sx={{ p: 1.5, pb: 'calc(env(safe-area-inset-bottom, 0px) + 12px)' }}>
            <InputBase
              value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Написать комментарий..." fullWidth multiline maxRows={4}
              sx={{ bgcolor: (t) => t.m3.surfaceVariant, borderRadius: '20px', px: 2, py: 0.75, fontSize: 16 }}
            />
            <IconButton onClick={send} disabled={!draft.trim() || sending} aria-label="Отправить комментарий" sx={{ bgcolor: 'primary.main', color: 'primary.contrastText', '&:hover': { bgcolor: 'primary.main' }, '&.Mui-disabled': { bgcolor: 'action.disabledBackground' } }}>
              <SendRoundedIcon />
            </IconButton>
          </Stack>
        </Box>
      ) : (
        <Box sx={{ p: 2, textAlign: 'center', borderTop: '0.5px solid', borderColor: 'divider' }}>
          <Typography variant="bodyMedium" color="text.secondary">Комментарии отключены</Typography>
        </Box>
      )}
    </Dialog>
  );
}
