import { useEffect, useRef, useState } from 'react';
import {
  Box, Typography, List, ListItemButton, ButtonBase, CircularProgress, Divider, Menu, MenuItem, ListItemIcon,
  ListItemText, Dialog, DialogTitle, DialogContent, DialogActions, Button, Snackbar, Alert,
} from '@mui/material';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import CampaignRoundedIcon from '@mui/icons-material/CampaignRounded';
import DeleteForeverRoundedIcon from '@mui/icons-material/DeleteForeverRounded';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import DoneRoundedIcon from '@mui/icons-material/DoneRounded';
import DoneAllRoundedIcon from '@mui/icons-material/DoneAllRounded';
import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined';
import UnarchiveOutlinedIcon from '@mui/icons-material/UnarchiveOutlined';
import BookmarkRoundedIcon from '@mui/icons-material/BookmarkRounded';
import { stripRich } from '../../lib/richText';
import StoriesBar from '../stories/StoriesBar';
import { supabase } from '../../lib/supabaseClient';
import FindlyAvatar from '../../components/common/FindlyAvatar';
import VerifiedBadge from '../../components/common/VerifiedBadge';
import Stack from '../../components/common/Stack';

function timeLabel(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(d)) / 86400000);
  if (days <= 0) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (days === 1) return 'Вчера';
  if (days < 7) return d.toLocaleDateString([], { weekday: 'short' });
  return d.toLocaleDateString([], { day: '2-digit', month: '2-digit', year: '2-digit' });
}

function previewFor(m) {
  if (!m) return 'Начните переписку';
  if (m.deleted_for_everyone) return 'Сообщение удалено';
  if (m.message_type === 'voice') return '🎤 Голосовое сообщение';
  if (m.message_type === 'image') return '📷 Фото';
  if (m.message_type === 'video') return '🎬 Видео';
  if (m.message_type === 'file') return '📎 Файл';
  if (m.message_type === 'sticker') return '🙂 Стикер';
  if (m.message_type === 'video_note') return '⭕ Видеосообщение';
  return stripRich(m.content);
}

export default function ChatList({ myId, activeChatId, onOpenChat, refreshKey, ios, onChatRemoved, archive = false, onArchiveBack, dense, myProfile }) {
  const [allChats, setAllChats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [menu, setMenu] = useState(null);       // { x, y, item }
  const [confirm, setConfirm] = useState(null); // item
  const [error, setError] = useState('');
  const loadedOnce = useRef(false);
  const savedAsked = useRef(false);
  const pressTimer = useRef(null);
  const longPressed = useRef(false);

  async function load() {
    if (!loadedOnce.current) setLoading(true);
    const { data: myChats } = await supabase
      .from('chat_participants')
      .select('chat_id, archived, chats:chat_id (id, type, title, avatar_url, description, slow_mode_seconds, comments_enabled)')
      .eq('user_id', myId);

    // «Избранное» есть у каждого: если его ещё нет — создаём
    if (!(myChats || []).some((c) => c.chats?.type === 'saved') && !savedAsked.current) {
      savedAsked.current = true;
      const { data: sid } = await supabase.rpc('get_saved_chat');
      if (sid) { load(); return; }
    }
    const archivedBy = Object.fromEntries((myChats || []).map((c) => [c.chat_id, !!c.archived]));
    const all = (myChats || []).map((c) => c.chats).filter(Boolean);
    const chatIds = all.map((c) => c.id);
    if (chatIds.length === 0) { setAllChats([]); setLoading(false); loadedOnce.current = true; return; }

    const directIds = all.filter((c) => c.type === 'direct').map((c) => c.id);
    const otherByChat = {};
    const readByChat = {};
    if (directIds.length) {
      const { data: participants } = await supabase
        .from('chat_participants').select('chat_id, user_id, last_read_at').in('chat_id', directIds).neq('user_id', myId);
      const otherUserIds = [...new Set((participants || []).map((p) => p.user_id))];
      let profilesById = {};
      if (otherUserIds.length) {
        const { data: profs } = await supabase
          .from('profiles')
          .select('id, username, first_name, last_name, avatar_url, is_verified, badge, restrict_voice, restrict_media')
          .in('id', otherUserIds);
        profilesById = Object.fromEntries((profs || []).map((p) => [p.id, p]));
      }
      (participants || []).forEach((p) => { otherByChat[p.chat_id] = profilesById[p.user_id]; readByChat[p.chat_id] = p.last_read_at; });
    }

    const { data: lastMessages } = await supabase
      .from('messages')
      .select('chat_id, content, created_at, message_type, sender_id, deleted_for_everyone')
      .in('chat_id', chatIds)
      .order('created_at', { ascending: false })
      .limit(400);
    const lastByChat = {};
    (lastMessages || []).forEach((m) => { if (!lastByChat[m.chat_id]) lastByChat[m.chat_id] = m; });

    const list = all.map((c) => {
      const last = lastByChat[c.id];
      if (c.type === 'saved') {
        return { preview: last ? previewFor(last) : 'Сохраняйте сюда сообщения и файлы', lastAt: last?.created_at, mine: false, chat: { id: c.id, type: 'saved', title: 'Избранное' }, title: 'Избранное', saved: true, status: null, archived: archivedBy[c.id] };
      }
      const mine = !!last && last.sender_id === myId;
      const base = { preview: previewFor(last), lastAt: last?.created_at, mine };
      if (c.type === 'direct') {
        const other = otherByChat[c.id];
        const status = mine && !last.deleted_for_everyone
          ? (readByChat[c.id] && new Date(readByChat[c.id]) >= new Date(last.created_at) ? 'read' : 'sent') : null;
        return {
          ...base, chat: { id: c.id, type: 'direct', profile: other },
          title: other ? `${other.first_name || ''} ${other.last_name || ''}`.trim() : '...', archived: archivedBy[c.id],
          avatarUrl: other?.avatar_url, avatarSeed: other?.username, verified: !!other?.is_verified, badge: other?.badge, status,
        };
      }
      return { ...base, chat: { ...c }, title: c.title, avatarUrl: c.avatar_url, avatarSeed: c.id, kind: c.type, status: null, archived: archivedBy[c.id] };
    }).sort((a, b) => (b.saved ? 1 : 0) - (a.saved ? 1 : 0) || new Date(b.lastAt || 0) - new Date(a.lastAt || 0));

    setAllChats(list);
    setLoading(false);
    loadedOnce.current = true;
  }

  useEffect(() => { load(); }, [myId, refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Список обновляется сам: новые сообщения, прочтение собеседником, удаление чата
  useEffect(() => {
    let timer;
    const reload = () => { clearTimeout(timer); timer = setTimeout(load, 400); };
    const channel = supabase
      .channel(`chatlist:${myId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, reload)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_participants' }, reload)
      .subscribe();
    return () => { clearTimeout(timer); supabase.removeChannel(channel); };
  }, [myId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Долгое нажатие / правая кнопка мыши — меню «Удалить чат» / «Покинуть»
  const rowHandlers = (item) => ({
    onContextMenu: (e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, item }); },
    onTouchStart: (e) => {
      longPressed.current = false;
      const t = e.touches[0];
      pressTimer.current = setTimeout(() => { longPressed.current = true; setMenu({ x: t.clientX, y: t.clientY, item }); }, 520);
    },
    onTouchMove: () => clearTimeout(pressTimer.current),
    onTouchEnd: () => clearTimeout(pressTimer.current),
  });
  const open = (item) => { if (longPressed.current) { longPressed.current = false; return; } onOpenChat(item.chat); };

  async function setArchived(item, value) {
    setMenu(null); setConfirm(null);
    const { error: err } = await supabase.rpc('set_chat_archived', { p_chat: item.chat.id, p_archived: value });
    if (err) { setError(err.message); return; }
    if (value) onChatRemoved?.(item.chat.id);
    load();
  }

  async function runConfirm() {
    const item = confirm;
    setConfirm(null);
    const isDirect = item.chat.type === 'direct';
    const { error: err } = isDirect
      ? await supabase.rpc('delete_direct_chat', { p_chat: item.chat.id })
      : await supabase.rpc('leave_chat', { p_chat: item.chat.id });
    if (err) { setError(err.message); return; }
    onChatRemoved?.(item.chat.id);
    load();
  }

  if (loading) return <Box sx={{ p: 4, display: 'flex', justifyContent: 'center' }}><CircularProgress size={24} /></Box>;

  const chats = allChats.filter((c) => !!c.archived === !!archive);

  if (chats.length === 0) {
    if (archive) return (
      <Box sx={{ p: 4, textAlign: 'center' }}>
        <Typography variant="bodyMedium" color="text.secondary">Архив пуст. Чаты попадают сюда через меню чата → «В архив».</Typography>
        {onArchiveBack && <Button sx={{ mt: 1 }} onClick={onArchiveBack}>Назад к чатам</Button>}
      </Box>
    );
    return (
      <Box sx={{ p: 4, textAlign: 'center' }}>
        <Typography variant="bodyMedium" color="text.secondary">
          Пока нет чатов. Найдите пользователя через Findline (введите @ник), чтобы начать переписку, или создайте группу или канал кнопкой «+».
        </Typography>
      </Box>
    );
  }

  const KindIcon = ({ kind }) => (kind === 'channel'
    ? <CampaignRoundedIcon sx={{ fontSize: 16, color: 'text.secondary', mr: 0.5 }} />
    : kind === 'group' ? <GroupsRoundedIcon sx={{ fontSize: 16, color: 'text.secondary', mr: 0.5 }} /> : null);

  const Preview = ({ c, size }) => (
    <Stack direction="row" alignItems="center" spacing={0.5} sx={{ minWidth: 0 }}>
      {c.status === 'read' && <DoneAllRoundedIcon data-testid="list-tick-read" sx={{ fontSize: 17, color: 'primary.main', flexShrink: 0 }} />}
      {c.status === 'sent' && <DoneRoundedIcon data-testid="list-tick-sent" sx={{ fontSize: 17, color: 'text.secondary', flexShrink: 0 }} />}
      <Typography noWrap sx={{ fontSize: size, color: 'text.secondary', mt: 0.1 }}>{c.mine && !c.status ? `Вы: ${c.preview}` : c.preview}</Typography>
    </Stack>
  );

  const Av = ({ c, size }) => (c.saved
    ? <Box sx={{ width: size, height: size, borderRadius: '50%', bgcolor: 'primary.main', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><BookmarkRoundedIcon sx={{ fontSize: size * 0.5 }} /></Box>
    : <FindlyAvatar src={c.avatarUrl} name={c.title || 'Чат'} seed={c.avatarSeed} size={size} />);

  const isDirectItem = menu?.item?.chat.type === 'direct';
  const confirmDirect = confirm?.chat.type === 'direct';

  return (
    <>
      {!archive && myProfile && <StoriesBar myId={myId} myProfile={myProfile} />}
      {archive && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.75, py: 1, borderBottom: '0.5px solid', borderColor: 'divider' }}>
          <ArchiveOutlinedIcon fontSize="small" sx={{ color: 'text.secondary' }} />
          <Typography sx={{ flex: 1, fontWeight: 700 }}>Архив</Typography>
          {onArchiveBack && <Button size="small" onClick={onArchiveBack}>Скрыть</Button>}
        </Box>
      )}
      {ios ? (
        <Box>
          {chats.map((c, i) => (
            <Box key={c.chat.id}>
              <ButtonBase
                onClick={() => open(c)} {...rowHandlers(c)} component="div"
                sx={{
                  width: '100%', display: 'flex', alignItems: 'center', gap: 1.5, px: 1.75, py: 1, textAlign: 'left', borderRadius: 0,
                  bgcolor: c.chat.id === activeChatId ? 'primary.container' : 'transparent', userSelect: 'none', WebkitTouchCallout: 'none',
                }}
              >
                <Av c={c} size={54} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Stack direction="row" alignItems="center" spacing={1}>
                    <Stack direction="row" alignItems="center" sx={{ flex: 1, minWidth: 0 }}>
                      <KindIcon kind={c.kind} />
                      <Typography noWrap sx={{ fontSize: 17, fontWeight: 600 }}>{c.title || '...'}</Typography>
                      {c.verified && <VerifiedBadge badge={c.badge} size={16} />}
                    </Stack>
                    <Typography sx={{ fontSize: 14, color: 'text.secondary', flexShrink: 0 }}>{timeLabel(c.lastAt)}</Typography>
                  </Stack>
                  <Preview c={c} size={15} />
                </Box>
              </ButtonBase>
              {i < chats.length - 1 && <Divider sx={{ ml: '84px', borderBottomWidth: '0.5px' }} />}
            </Box>
          ))}
        </Box>
      ) : (
        <List disablePadding sx={{ p: 1, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
          {chats.map((c) => (
            <ListItemButton
              key={c.chat.id} selected={c.chat.id === activeChatId} onClick={() => open(c)} {...rowHandlers(c)}
              sx={{
                py: 1.25, px: 1.5, gap: 1.5, borderRadius: '16px', userSelect: 'none', WebkitTouchCallout: 'none',
                '&.Mui-selected': { bgcolor: 'primary.container' }, '&.Mui-selected:hover': { bgcolor: 'primary.container' },
              }}
            >
              <Av c={c} size={dense ? 40 : 48} />
              <Stack sx={{ minWidth: 0, flex: 1 }}>
                <Stack direction="row" alignItems="center" spacing={1}>
                  <Stack direction="row" alignItems="center" sx={{ flex: 1, minWidth: 0 }}>
                    <KindIcon kind={c.kind} />
                    <Typography variant="titleSmall" noWrap>{c.title || '...'}</Typography>
                    {c.verified && <VerifiedBadge badge={c.badge} size={15} />}
                  </Stack>
                  <Typography variant="labelSmall" color="text.secondary">{timeLabel(c.lastAt)}</Typography>
                </Stack>
                <Preview c={c} size={14} />
              </Stack>
            </ListItemButton>
          ))}
        </List>
      )}

      <Menu
        open={!!menu} onClose={() => setMenu(null)} anchorReference="anchorPosition"
        anchorPosition={menu ? { top: menu.y, left: menu.x } : undefined}
      >
        <MenuItem onClick={() => setArchived(menu.item, !menu.item.archived)}>
          <ListItemIcon>{menu?.item?.archived ? <UnarchiveOutlinedIcon fontSize="small" /> : <ArchiveOutlinedIcon fontSize="small" />}</ListItemIcon>
          <ListItemText>{menu?.item?.archived ? 'Вернуть из архива' : 'В архив'}</ListItemText>
        </MenuItem>
        {!menu?.item?.saved && <MenuItem onClick={() => { setConfirm(menu.item); setMenu(null); }} sx={{ color: 'error.main' }}>
          <ListItemIcon>{isDirectItem ? <DeleteForeverRoundedIcon fontSize="small" color="error" /> : <LogoutRoundedIcon fontSize="small" color="error" />}</ListItemIcon>
          <ListItemText>{isDirectItem ? 'Удалить чат' : (menu?.item?.chat.type === 'channel' ? 'Покинуть канал' : 'Покинуть группу')}</ListItemText>
        </MenuItem>}
      </Menu>

      <Dialog open={!!confirm} onClose={() => setConfirm(null)}>
        <DialogTitle>{confirmDirect ? 'Удалить чат?' : 'Покинуть чат?'}</DialogTitle>
        <DialogContent>
          <Typography variant="bodyMedium">
            {confirmDirect
              ? `Переписка с «${confirm?.title}» будет удалена у вас и у собеседника без возможности восстановления.`
              : `Вы больше не будете получать сообщения из «${confirm?.title}».`}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(null)}>Отмена</Button>
          <Button onClick={() => setArchived(confirm, true)} startIcon={<ArchiveOutlinedIcon />}>В архив</Button>
          <Button color="error" onClick={runConfirm}>{confirmDirect ? 'Удалить у обоих' : 'Покинуть'}</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={!!error} autoHideDuration={5000} onClose={() => setError('')} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity="error" onClose={() => setError('')} sx={{ borderRadius: 4 }}>{error}</Alert>
      </Snackbar>
    </>
  );
}
