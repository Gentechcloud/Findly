import { useEffect, useRef, useState } from 'react';
import {
  Paper,
  InputBase,
  IconButton,
  Box,
  List,
  ListItemButton,
  Typography,
  ClickAwayListener,
  CircularProgress,
  Button,
} from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { supabase } from '../../lib/supabaseClient';
import FindlyAvatar from '../../components/common/FindlyAvatar';
import VerifiedBadge from '../../components/common/VerifiedBadge';
import ForumRoundedIcon from '@mui/icons-material/ForumRounded';
import { stripRich } from '../../lib/richText';
import { openForum } from '../../lib/links';
import ServicesTab from '../services/ServicesTab';

import Stack from '../../components/common/Stack';
export default function Findline({ myId, onOpenChat, onFriendsChanged, onError, autoFocus, fullArea = false }) {
  const capsuleRef = useRef(null);
  const [topPx, setTopPx] = useState(70);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [messageResults, setMessageResults] = useState([]);
  const [forumResults, setForumResults] = useState([]);
  const [userResult, setUserResult] = useState(null);
  const [relStatus, setRelStatus] = useState(null);
  const [userNotFound, setUserNotFound] = useState(false);
  const [acting, setActing] = useState(false);

  // На телефоне подсказки занимают всё свободное поле под строкой поиска
  useEffect(() => {
    if (fullArea && capsuleRef.current) setTopPx(Math.round(capsuleRef.current.getBoundingClientRect().bottom) + 12);
  }, [fullArea, open, query]);

  useEffect(() => {
    const q = query.trim();
    if (!q) { setForumResults([]); setMessageResults([]); setUserResult(null); setUserNotFound(false); setRelStatus(null); return; }

    const timer = setTimeout(async () => {
      setLoading(true);

      if (q.startsWith('@')) {
        const exactUsername = q.slice(1);
        const { data } = await supabase
          .from('profiles')
          .select('id, username, first_name, last_name, avatar_url, is_verified, badge, avatar_visibility, restrict_voice, restrict_media')
          .eq('username', exactUsername)
          .maybeSingle();
        setUserResult(data || null);
        setUserNotFound(!data && exactUsername.length > 0);
        setMessageResults([]); setForumResults([]);
        if (data) {
          const { data: status } = await supabase.rpc('relationship_status', { other_username: exactUsername });
          setRelStatus(status);
        }
      } else {
        // Findline ищет и по местному «браузеру» — форуму
        const { data: fr } = await supabase.rpc('forum_search', { p_q: q });
        setForumResults(Array.isArray(fr) ? fr.slice(0, 10) : []);
        const { data: myChats } = await supabase
          .from('chat_participants')
          .select('chat_id, chats:chat_id (id, type, title)')
          .eq('user_id', myId);
        const chatIds = (myChats || []).map((c) => c.chat_id);
        const chatMeta = Object.fromEntries((myChats || []).map((c) => [c.chat_id, c.chats]));

        if (chatIds.length) {
          const { data } = await supabase
            .from('messages')
            .select('id, chat_id, content, created_at, sender_id, message_type')
            .in('chat_id', chatIds)
            .eq('message_type', 'text')
            .ilike('content', `%${q}%`)
            .order('created_at', { ascending: false })
            .limit(15);

          // Для личных чатов подтягиваем имя собеседника отдельным запросом (без embed).
          const directChatIds = (data || [])
            .map((m) => m.chat_id)
            .filter((id) => chatMeta[id]?.type === 'direct');
          let otherByChat = {};
          if (directChatIds.length) {
            const { data: parts } = await supabase
              .from('chat_participants')
              .select('chat_id, user_id')
              .in('chat_id', directChatIds)
              .neq('user_id', myId);
            const otherIds = [...new Set((parts || []).map((p) => p.user_id))];
            const { data: profs } = await supabase.from('profiles').select('id, first_name, last_name').in('id', otherIds);
            const profById = Object.fromEntries((profs || []).map((p) => [p.id, p]));
            (parts || []).forEach((p) => { otherByChat[p.chat_id] = profById[p.user_id]; });
          }

          setMessageResults((data || []).map((m) => ({
            ...m,
            chatName: chatMeta[m.chat_id]?.type !== 'direct'
              ? chatMeta[m.chat_id]?.title
              : otherByChat[m.chat_id] ? `${otherByChat[m.chat_id].first_name} ${otherByChat[m.chat_id].last_name}` : '...',
          })));
        } else {
          setMessageResults([]);
        }
        setUserResult(null);
        setUserNotFound(false);
      }
      setLoading(false);
    }, 300);

    return () => clearTimeout(timer);
  }, [query, myId]);

  function close() {
    setOpen(false);
    setQuery('');
    setMessageResults([]); setForumResults([]);
    setUserResult(null);
    setUserNotFound(false);
    setRelStatus(null);
  }

  async function sendRequest() {
    setActing(true);
    const { error } = await supabase.rpc('send_friend_request', { target_username: userResult.username });
    setActing(false);
    if (error) { onError?.(error.message); return; }
    setRelStatus('pending_outgoing');
    onFriendsChanged?.();
  }

  async function message() {
    const { data, error } = await supabase.rpc('start_direct_chat', { other_username: userResult.username });
    if (error) { onError?.(error.message); return; }
    onOpenChat(data, userResult);
    close();
  }

  return (
    <ClickAwayListener onClickAway={() => open && close()}>
      <Box sx={{ position: 'relative', flex: 1, maxWidth: 480 }}>
        <Paper ref={capsuleRef} sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 1, borderRadius: 999, bgcolor: 'action.hover', border: 'none' }}>
          <SearchRoundedIcon fontSize="small" />
          <InputBase
            placeholder="Findline — чаты, сообщения, форум, @ники"
            fullWidth value={query}
            autoFocus={autoFocus}
            onFocus={() => setOpen(true)}
            onChange={(e) => setQuery(e.target.value)}
            sx={{ fontSize: 14 }}
          />
          {query && <IconButton size="small" onClick={close}><CloseRoundedIcon fontSize="small" /></IconButton>}
        </Paper>

        {open && !query.trim() && (
          <Paper
            elevation={fullArea ? 0 : 4} data-testid="findline-services"
            sx={fullArea
              ? { position: 'fixed', left: 0, right: 0, bottom: 0, top: `${topPx}px`, borderRadius: 0, overflowY: 'auto', zIndex: 1300, bgcolor: 'background.default', borderTop: '0.5px solid', borderColor: 'divider', pb: 'env(safe-area-inset-bottom, 0px)' }
              : { position: 'absolute', top: 'calc(100% + 6px)', left: 0, right: 0, borderRadius: 4, maxHeight: '70vh', overflowY: 'auto', zIndex: 20 }}
          >
            <Typography variant="labelSmall" color="text.secondary" sx={{ px: 2, pt: 1.5, display: 'block' }}>Сервисы</Typography>
            <ServicesTab compact userId={myId} />
          </Paper>
        )}
        {open && query.trim() && (
          <Paper
            elevation={fullArea ? 0 : 4} data-testid={fullArea ? 'findline-fullarea' : 'findline-dropdown'}
            sx={fullArea
              ? { position: 'fixed', left: 0, right: 0, bottom: 0, top: `${topPx}px`, borderRadius: 0, overflowY: 'auto', zIndex: 1300, bgcolor: 'background.default', borderTop: '0.5px solid', borderColor: 'divider', pb: 'env(safe-area-inset-bottom, 0px)' }
              : { position: 'absolute', top: 'calc(100% + 6px)', left: 0, right: 0, borderRadius: 4, maxHeight: '70vh', overflowY: 'auto', zIndex: 20 }}
          >
            {loading ? (
              <Box sx={{ p: 3, display: 'flex', justifyContent: 'center' }}><CircularProgress size={20} /></Box>
            ) : query.startsWith('@') ? (
              userResult ? (
                <Box sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  <FindlyAvatar
                    src={
                      userResult.avatar_visibility === 'none' || (userResult.avatar_visibility === 'friends' && relStatus !== 'friends')
                        ? null
                        : userResult.avatar_url
                    }
                    name={`${userResult.first_name || ''} ${userResult.last_name || ''}`}
                    seed={userResult.username}
                    size={44}
                  />
                  <Stack sx={{ minWidth: 0, flex: 1 }}>
                    <Typography variant="titleSmall" noWrap>{userResult.first_name} {userResult.last_name}{userResult.is_verified && <VerifiedBadge badge={userResult.badge} size={14} />}</Typography>
                    <Typography variant="labelSmall" color="text.secondary">@{userResult.username}</Typography>
                  </Stack>
                  {relStatus === 'friends' && (
                    <Button size="small" variant="contained" disabled={acting} onClick={message}>Написать</Button>
                  )}
                  {relStatus === 'none' && (
                    <Button size="small" variant="outlined" disabled={acting} onClick={sendRequest}>Добавить в друзья</Button>
                  )}
                  {relStatus === 'pending_outgoing' && (
                    <Button size="small" disabled sx={{ color: 'text.secondary' }}>Запрос отправлен</Button>
                  )}
                  {relStatus === 'pending_incoming' && (
                    <Typography variant="labelSmall" color="text.secondary" sx={{ textAlign: 'right' }}>
                      Запрос вам — откройте Mail
                    </Typography>
                  )}
                </Box>
              ) : userNotFound ? (
                <Box sx={{ p: 2.5 }}>
                  <Typography variant="bodyMedium" color="text.secondary">
                    Пользователь с точным ником «{query.slice(1)}» не найден. Findline находит только точное совпадение — похожие ники не показываются.
                  </Typography>
                </Box>
              ) : null
            ) : messageResults.length > 0 || forumResults.length > 0 ? (
              <List disablePadding>
                {messageResults.map((m) => (
                  <ListItemButton key={m.id} onClick={() => { onOpenChat(m.chat_id); close(); }} sx={{ py: 1.25, px: 2 }}>
                    <Stack sx={{ minWidth: 0 }}>
                      <Typography variant="labelSmall" color="primary.main" noWrap>{m.chatName}</Typography>
                      <Typography variant="bodyMedium" noWrap>{stripRich(m.content)}</Typography>
                      <Typography variant="labelSmall" color="text.secondary">{new Date(m.created_at).toLocaleString()}</Typography>
                    </Stack>
                  </ListItemButton>
                ))}
                {forumResults.length > 0 && <Typography variant="labelSmall" color="text.secondary" sx={{ px: 2, pt: 1, display: 'block' }}>Форум</Typography>}
                {forumResults.map((f, i) => (
                  <ListItemButton key={`f${i}`} data-testid="findline-forum-result" onClick={() => { openForum({ topicId: f.topic_id, threadId: f.thread_id }); close(); }} sx={{ py: 1.25, px: 2, gap: 1.25 }}>
                    <ForumRoundedIcon fontSize="small" color="primary" />
                    <Stack sx={{ minWidth: 0 }}>
                      <Typography variant="bodyMedium" noWrap>{f.title}</Typography>
                      {f.snippet && <Typography variant="labelSmall" color="text.secondary" noWrap>{f.snippet}</Typography>}
                      <Typography variant="labelSmall" color="text.secondary">{f.kind === 'topic' ? 'Тема' : f.kind === 'thread' ? 'Тред' : 'Ответ'} · @{f.author}</Typography>
                    </Stack>
                  </ListItemButton>
                ))}
              </List>
            ) : (
              <Box sx={{ p: 2.5 }}><Typography variant="bodyMedium" color="text.secondary">Ничего не найдено.</Typography></Box>
            )}
          </Paper>
        )}
      </Box>
    </ClickAwayListener>
  );
}
