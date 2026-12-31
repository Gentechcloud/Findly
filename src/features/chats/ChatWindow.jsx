import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Typography,
  IconButton,
  TextField,
  InputBase,
  CircularProgress,
  Tooltip,
  Snackbar,
  Alert,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  ButtonBase,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import BookmarkRoundedIcon from '@mui/icons-material/BookmarkRounded';
import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined';
import AttachFileRoundedIcon from '@mui/icons-material/AttachFileRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import MoreVertRoundedIcon from '@mui/icons-material/MoreVertRounded';
import BlockRoundedIcon from '@mui/icons-material/BlockRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import DeleteForeverRoundedIcon from '@mui/icons-material/DeleteForeverRounded';
import { supabase } from '../../lib/supabaseClient';
import FindlyAvatar from '../../components/common/FindlyAvatar';
import ProfileViewDialog from '../../components/common/ProfileViewDialog';
import { IosHeader, IosBackButton } from '../../components/ios/IosKit';
import MessageBubble from './MessageBubble';
import VoiceRecorder, { extForMime } from './VoiceRecorder';
import VideoNoteRecorder from '../videonote/VideoNoteRecorder';
import VideocamOutlinedIcon from '@mui/icons-material/VideocamOutlined';
import CallOutlinedIcon from '@mui/icons-material/CallOutlined';
import { useCall } from '../calls/CallProvider';
import CommentsPanel from './CommentsPanel';
import { VotePill, CommentChip } from '../../components/common/ReactionBar';
import FEdit from '../fedit/FEdit';
import { ChatAudioCtx, isAudioFile, trackFromMessage } from '../player/PlayerContext';
import { isMediaFile, isImageFile, isVideoFile, withType } from '../../lib/mediaKind';
import AttachSheet from './AttachSheet';
import { storagePathOf } from '../../lib/clipboard';
import Composer, { PlusOrb, usePanelSx } from './Composer';
import ForwardDialog from './ForwardDialog';
import { forwardTo, saveToFavorites } from './forwardLib';
import MusicSendDialog, { trackFileName } from '../music/MusicSendDialog';
import MediaTray from './MediaTray';
import StickerPicker from '../stickers/StickerPicker';
import StickersManager from '../stickers/StickersManager';
import { useStickerPacks } from '../stickers/stickerLib';
import EmojiEmotionsOutlinedIcon from '@mui/icons-material/EmojiEmotionsOutlined';
import VerifiedBadge from '../../components/common/VerifiedBadge';
import { formatLastSeen, isOnline, messageSnippet } from '../../lib/format';
import GroupInfoPanel from '../groups/GroupInfoPanel';
import { saveText } from '../../native';

import Stack from '../../components/common/Stack';
const RANK = { owner: 4, admin: 3, moderator: 2, member: 1 };
const barBg = (t) => t.m3.glass?.bar || (t.palette.mode === 'dark' ? 'rgba(28,28,30,0.82)' : 'rgba(249,249,249,0.86)');

function attachmentTypeFor(file) {
  if (isImageFile(file)) return 'image';
  if (isVideoFile(file)) return 'video';
  return 'file';
}

function dayKey(iso) { const d = new Date(iso); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; }
function dayLabel(iso) {
  const d = new Date(iso);
  const today = new Date();
  const yest = new Date(); yest.setDate(today.getDate() - 1);
  if (dayKey(iso) === dayKey(today.toISOString())) return 'Сегодня';
  if (dayKey(iso) === dayKey(yest.toISOString())) return 'Вчера';
  return d.toLocaleDateString([], { day: 'numeric', month: 'long' });
}
function slowLabel(sec) {
  if (sec >= 3600) return `${Math.round(sec / 3600)} ч`;
  if (sec >= 60) return `${Math.round(sec / 60)} мин`;
  return `${sec} сек`;
}

function DayChip({ iso }) {
  return (
    <Box sx={{ alignSelf: 'center', my: 0.75, px: 1.25, py: 0.25, borderRadius: 999, bgcolor: 'rgba(0,0,0,0.32)', color: '#fff', fontSize: 12, fontWeight: 500 }}>
      {dayLabel(iso)}
    </Box>
  );
}

function Banner({ children }) {
  return (
    <Box sx={{ p: 1.75, pb: 'calc(env(safe-area-inset-bottom, 0px) + 14px)', textAlign: 'center', borderTop: '0.5px solid', borderColor: 'divider', bgcolor: barBg }}>
      <Typography variant="bodyMedium" color="text.secondary">{children}</Typography>
    </Box>
  );
}

// Реакции и комментарии под публикацией канала
function PostFooter({ up, down, mine, onReact, commentsEnabled, commentCount, onOpenComments }) {
  return (
    <Stack direction="row" alignItems="center" spacing={1}>
      <VotePill up={up} down={down} mine={mine} onReact={onReact} />
      <Box sx={{ flex: 1 }} />
      {commentsEnabled && <CommentChip count={commentCount} onClick={onOpenComments} />}
    </Stack>
  );
}

export default function ChatWindow({ chat, myId, onBack, isDesktop, onChatsChanged, onLeft }) {
  const theme = useTheme();
  const panelSx = usePanelSx();
  const ios = theme.appearance.ios && !isDesktop;
  const isSaved = chat.type === 'saved';
  const [fwdMsg, setFwdMsg] = useState(null);
  const [notice, setNotice] = useState('');
  const wallpaper = theme.appearance.wallpaperCss;
  const chatId = chat.id;
  const isDirect = chat.type === 'direct';
  const isChannel = chat.type === 'channel';
  const otherProfile = chat.profile;
  const callApi = useCall();
  const peerForCall = otherProfile?.id ? { id: otherProfile.id, username: otherProfile.username, name: `${otherProfile.first_name || ''} ${otherProfile.last_name || ''}`.trim() || otherProfile.username, avatar_url: otherProfile.avatar_url } : null;
  const callButtons = isDirect && peerForCall && callApi ? (
    <>
      <IconButton aria-label="Позвонить" disabled={callApi.busy} onClick={() => callApi.startCall(peerForCall, false)}><CallOutlinedIcon sx={{ color: 'primary.main' }} /></IconButton>
      <IconButton aria-label="Видеозвонок" disabled={callApi.busy} onClick={() => callApi.startCall(peerForCall, true)}><VideocamOutlinedIcon sx={{ color: 'primary.main' }} /></IconButton>
    </>
  ) : null;

  const [meta, setMeta] = useState(chat);
  const [messages, setMessages] = useState([]);
  const audioTracks = useMemo(() => messages.filter(isAudioFile).map(trackFromMessage), [messages]);
  const [hiddenIds, setHiddenIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const draftRef = useRef(null);
  const [draftFocus, setDraftFocus] = useState(false);
  const [replyingTo, setReplyingTo] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [attachAnchor, setAttachAnchor] = useState(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [trayFiles, setTrayFiles] = useState(null);
  const galleryRef = useRef(null);
  const photoRef = useRef(null);
  const videoRef = useRef(null);
  const cameraRef = useRef(null);
  const videoCamRef = useRef(null);
  const [musicOpen, setMusicOpen] = useState(false);
  const [stickerAnchor, setStickerAnchor] = useState(null);
  const [stickersOpen, setStickersOpen] = useState(false);
  const [stickersUsed, setStickersUsed] = useState(false);
  const stickerData = useStickerPacks(myId, stickersUsed);
  const [editingFile, setEditingFile] = useState(null); // фото/видео, открытое в fEdit перед отправкой
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState('');
  const [isBlocked, setIsBlocked] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [members, setMembers] = useState([]);
  const [removed, setRemoved] = useState(false);
  const [extraProfiles, setExtraProfiles] = useState({});
  const [reactions, setReactions] = useState([]);
  const [commentCounts, setCommentCounts] = useState({});
  const [commentsPost, setCommentsPost] = useState(null);
  const [readState, setReadState] = useState([]);            // кто до какого момента прочитал чат
  const [lastSeen, setLastSeen] = useState(undefined);       // undefined — грузится, null — скрыто/неизвестно
  const [highlightId, setHighlightId] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [, setClock] = useState(0);
  const bottomRef = useRef(null);
  const verifyRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => { setMeta(chat); }, [chat]);

  // ---------- участники (группы и каналы) ----------
  const loadMembers = useCallback(async () => {
    if (isDirect) return;
    const { data, error: err } = await supabase.rpc('get_chat_members', { p_chat: chatId });
    if (err) { setRemoved(true); return; }
    setRemoved(false);
    setMembers(data || []);
  }, [chatId, isDirect]);

  const reloadMeta = useCallback(async () => {
    if (isDirect) return;
    const { data } = await supabase
      .from('chats').select('id, type, title, avatar_url, description, slow_mode_seconds, comments_enabled, is_public, share_code')
      .eq('id', chatId).maybeSingle();
    if (data) setMeta((prev) => ({ ...prev, ...data }));
  }, [chatId, isDirect]);

  useEffect(() => { loadMembers(); }, [loadMembers]);

  const membersById = useMemo(() => Object.fromEntries(members.map((m) => [m.user_id, m])), [members]);
  const myMember = membersById[myId];
  const myRole = myMember?.role;
  const isStaff = !!myRole && RANK[myRole] >= 2;
  const mutedUntil = myMember?.muted_until && new Date(myMember.muted_until) > new Date() ? new Date(myMember.muted_until) : null;

  // ---------- сообщения ----------
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      const { data: msgs } = await supabase.from('messages').select('*').eq('chat_id', chatId).order('created_at', { ascending: true });
      const { data: hidden } = await supabase.from('message_hidden').select('message_id').eq('user_id', myId);
      if (!cancelled) {
        setMessages(msgs || []);
        setHiddenIds(new Set((hidden || []).map((h) => h.message_id)));
        setLoading(false);
      }
    })();

    const channel = supabase
      .channel(`messages:${chatId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `chat_id=eq.${chatId}` }, (payload) => {
        setMessages((prev) => (prev.some((m) => m.id === payload.new.id) ? prev : [...prev, payload.new]));
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `chat_id=eq.${chatId}` }, (payload) => {
        setMessages((prev) => prev.map((m) => (m.id === payload.new.id ? payload.new : m)));
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, () => { verifyRef.current?.(); })
      .subscribe();
    return () => { cancelled = true; supabase.removeChannel(channel); };
  }, [chatId, myId]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages.length]);

  // Профили отправителей, которых нет среди участников (вышли из группы)
  useEffect(() => {
    if (isDirect) return;
    const unknown = [...new Set(messages.map((m) => m.sender_id))].filter((id) => id && !membersById[id] && !extraProfiles[id]);
    if (!unknown.length) return;
    supabase.from('profiles').select('id, username, first_name, last_name, avatar_url, is_verified, badge').in('id', unknown)
      .then(({ data }) => setExtraProfiles((prev) => ({ ...prev, ...Object.fromEntries((data || []).map((p) => [p.id, p])) })));
  }, [messages, membersById]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- реакции и комментарии (каналы) ----------
  const loadChannelData = useCallback(async () => {
    if (!isChannel) return;
    const { data: r } = await supabase.from('post_reactions').select('message_id, user_id, value').eq('chat_id', chatId);
    setReactions(r || []);
    const { data: c } = await supabase.from('post_comments').select('post_id').eq('chat_id', chatId);
    const counts = {};
    (c || []).forEach((x) => { counts[x.post_id] = (counts[x.post_id] || 0) + 1; });
    setCommentCounts(counts);
  }, [chatId, isChannel]);

  useEffect(() => {
    if (!isChannel) return undefined;
    loadChannelData();
    const channel = supabase
      .channel(`channel-data:${chatId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'post_reactions', filter: `chat_id=eq.${chatId}` }, () => loadChannelData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'post_comments', filter: `chat_id=eq.${chatId}` }, () => loadChannelData())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [chatId, isChannel, loadChannelData]);

  function reactionInfo(messageId) {
    let up = 0; let down = 0; let mine = 0;
    reactions.forEach((r) => {
      if (r.message_id !== messageId) return;
      if (r.value === 1) up += 1; else down += 1;
      if (r.user_id === myId) mine = r.value;
    });
    return { up, down, mine };
  }

  async function react(messageId, value) {
    const { error: err } = await supabase.rpc('react_to_post', { p_message: messageId, p_value: value });
    if (err) setError(err.message); else loadChannelData();
  }

  // ---------- статусы прочтения (✓ отправлено, ✓✓ прочитано) ----------
  const loadReadState = useCallback(async () => {
    if (isChannel) return;
    const { data } = await supabase.from('chat_participants').select('user_id, last_read_at').eq('chat_id', chatId);
    setReadState(data || []);
  }, [chatId, isChannel]);

  useEffect(() => {
    if (isChannel) return undefined;
    loadReadState();
    const channel = supabase
      .channel(`read:${chatId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_participants', filter: `chat_id=eq.${chatId}` }, (payload) => {
        setReadState((prev) => [...prev.filter((r) => r.user_id !== payload.new.user_id), { user_id: payload.new.user_id, last_read_at: payload.new.last_read_at }]);
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [chatId, isChannel, loadReadState]);

  // Пока чат открыт и окно активно — отмечаем сообщения прочитанными
  const markRead = useMemo(() => {
    let timer;
    return () => {
      if (isChannel) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (document.visibilityState === 'visible') supabase.rpc('mark_chat_read', { p_chat: chatId });
      }, 400);
    };
  }, [chatId, isChannel]);
  useEffect(() => { if (!loading) markRead(); }, [loading, messages.length, markRead]);
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') markRead(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => { document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('focus', onVisible); };
  }, [markRead]);

  function statusOf(m) {
    if (m.sender_id !== myId || isChannel) return null;
    const readAt = readState.filter((r) => r.user_id !== myId)
      .reduce((mx, r) => Math.max(mx, new Date(r.last_read_at).getTime()), 0);
    return readAt >= new Date(m.created_at).getTime() ? 'read' : 'sent';
  }

  // ---------- «был в сети» (личные чаты) ----------
  const loadLastSeen = useCallback(async () => {
    if (!isDirect || !otherProfile?.id) return;
    const { data } = await supabase.from('user_presence').select('last_seen_at').eq('user_id', otherProfile.id).maybeSingle();
    setLastSeen(data ? data.last_seen_at : null);
  }, [isDirect, otherProfile?.id]);

  useEffect(() => {
    if (!isDirect) return undefined;
    loadLastSeen();
    const timer = setInterval(() => { loadLastSeen(); setClock((k) => k + 1); }, 30000);
    return () => clearInterval(timer);
  }, [isDirect, loadLastSeen]);

  // ---------- чат удалён собеседником ----------
  verifyRef.current = async () => {
    if (!isDirect) return;
    const { data } = await supabase.from('chats').select('id').eq('id', chatId).maybeSingle();
    if (!data) { setError('Этот чат был удалён'); onLeft?.(); }
  };
  useEffect(() => {
    if (!isDirect) return undefined;
    const timer = setInterval(() => verifyRef.current?.(), 20000);
    const onVisible = () => { if (document.visibilityState === 'visible') verifyRef.current?.(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [isDirect, chatId]);

  // ---------- блокировка (личные чаты) ----------
  useEffect(() => {
    if (!isDirect || !otherProfile?.id) { setIsBlocked(false); return undefined; }
    let cancelled = false;
    supabase.from('blocked_users').select('blocker_id')
      .or(`and(blocker_id.eq.${myId},blocked_id.eq.${otherProfile.id}),and(blocker_id.eq.${otherProfile.id},blocked_id.eq.${myId})`)
      .then(({ data }) => { if (!cancelled) setIsBlocked((data || []).length > 0); });
    return () => { cancelled = true; };
  }, [otherProfile?.id, myId, isDirect]);

  async function archiveChat() {
    setMenuAnchor(null); setConfirmDelete(false);
    const { error: err } = await supabase.rpc('set_chat_archived', { p_chat: chatId, p_archived: true });
    if (err) { setError(err.message); return; }
    onChatsChanged?.(); onLeft?.();
  }

  async function handleBlock() {
    if (!otherProfile?.id) return;
    await supabase.from('blocked_users').insert({ blocker_id: myId, blocked_id: otherProfile.id });
    setIsBlocked(true);
    setMenuAnchor(null);
    setProfileOpen(false);
    onChatsChanged?.();
  }

  // ---------- отправка ----------
  const visibleMessages = messages.filter((m) => !hiddenIds.has(m.id));
  const byId = Object.fromEntries(messages.map((m) => [m.id, m]));

  async function sendMessage(fields) {
    const { error: sendErr } = await supabase.from('messages').insert({
      chat_id: chatId, sender_id: myId,
      content: fields.content || '',
      message_type: fields.message_type || 'text',
      attachment_url: fields.attachment_url || null,
      attachment_name: fields.attachment_name || null,
      attachment_size: fields.attachment_size || null,
      duration_seconds: fields.duration_seconds || null,
      waveform_levels: fields.waveform_levels || null,
      sticker_id: fields.sticker_id || null,
      sticker_sound_url: fields.sticker_sound_url || null,
      sticker_sound_start: fields.sticker_sound_start ?? null,
      reply_to_id: replyingTo?.id || null,
    });
    if (sendErr) { setError(sendErr.message); if (!isDirect) loadMembers(); }
    setReplyingTo(null);
  }

  async function handleSendText(e) {
    e?.preventDefault?.();
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    await sendMessage({ content: text, message_type: 'text' });
  }

  async function uploadAndSend(path, fileOrBlob, contentType, fields) {
    setUploading(true);
    const { error: upErr } = await supabase.storage.from('attachments').upload(path, fileOrBlob, { contentType });
    setUploading(false);
    if (upErr) { setError('Не удалось загрузить: ' + upErr.message); return; }
    const { data: pub } = supabase.storage.from('attachments').getPublicUrl(path);
    await sendMessage({ ...fields, attachment_url: pub.publicUrl });
  }

  function handleVoiceRecorded(blob, durationSeconds, levels, mime = 'audio/webm') {
    return uploadAndSend(`${myId}/${chatId}/${crypto.randomUUID()}.${extForMime(mime)}`, blob, mime, {
      message_type: 'voice', content: '[голосовое сообщение]', duration_seconds: durationSeconds, waveform_levels: levels,
    });
  }

  // Любой выбор (галерея, камера, файлы): фото и видео — в fEdit (одно) или в лоток (несколько), остальное уходит файлами
  async function handleFilePicked(e) {
    const picked = Array.from(e.target.files || []).map(withType);
    e.target.value = '';
    if (!picked.length) return;
    // Большие ВИДЕО можно выбрать — их придётся обрезать в fEdit; остальное тяжелее 50 МБ не принимается (лимит бесплатного Supabase)
    const tooBig = picked.find((f) => f.size > 50 * 1024 * 1024 && !isVideoFile(f));
    if (tooBig) {
      setError('Пока лимит — 50 МБ на файл (бесплатный тариф Supabase). Файл «' + tooBig.name + '» не отправлен. Видео больше 50 МБ можно выбрать — оно обрежется в редакторе.');
    }
    const files = picked.filter((f) => f.size <= 50 * 1024 * 1024 || isVideoFile(f));
    const media = files.filter(isMediaFile);
    const other = files.filter((f) => !media.includes(f));
    if (media.length === 1) setEditingFile(media[0]);
    else if (media.length > 1) setTrayFiles(media);
    for (const f of other) await sendFile(f);
  }

  function sendFile(file) {
    return uploadAndSend(`${myId}/${chatId}/${crypto.randomUUID()}-${file.name}`, file, file.type, {
      message_type: attachmentTypeFor(file), content: `[файл] ${file.name}`, attachment_name: file.name, attachment_size: file.size,
    });
  }

  async function handleEdit(messageId, newContent) {
    const { error: err } = await supabase.from('messages').update({ content: newContent, edited_at: new Date().toISOString() }).eq('id', messageId);
    if (err) setError(err.message);
  }
  async function handleDeleteForEveryone(messageId) {
    // Сначала стираем файл вложения из хранилища (если он наш), потом сообщение: текст база стирает сама
    const msg = messages.find((x) => x.id === messageId);
    for (const u of [msg?.attachment_url, msg?.sticker_sound_url]) {
      const f = storagePathOf(u);
      if (f) { try { await supabase.storage.from(f.bucket).remove([f.path]); } catch { /* сервер всё равно скроет файл */ } }
    }
    const { error: err } = await supabase.from('messages').update({ deleted_for_everyone: true }).eq('id', messageId);
    if (err) setError(err.message);
  }
  async function handleModDelete(messageId) {
    const { error: err } = await supabase.rpc('moderator_delete_message', { p_message: messageId });
    if (err) setError(err.message);
  }
  async function handleDeleteForMe(messageId) {
    await supabase.from('message_hidden').insert({ message_id: messageId, user_id: myId });
    setHiddenIds((prev) => new Set(prev).add(messageId));
  }
  function handleDownloadTxt(message) {
    saveText(`message-${message.id.slice(0, 8)}.txt`, `${new Date(message.created_at).toLocaleString()}\n\n${message.content}`);
  }

  function jumpTo(id) {
    const el = document.getElementById(`msg-${id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightId(id);
    setTimeout(() => setHighlightId((cur) => (cur === id ? null : cur)), 1500);
  }

  async function deleteDirectChat() {
    setConfirmDelete(false);
    const { error: err } = await supabase.rpc('delete_direct_chat', { p_chat: chatId });
    if (err) { setError(err.message); return; }
    onChatsChanged?.();
    onLeft?.();
  }

  async function panelChanged() {
    await Promise.all([loadMembers(), reloadMeta()]);
    onChatsChanged?.();
  }

  // ---------- шапка ----------
  const title = isSaved ? 'Избранное' : isDirect ? (otherProfile ? `${otherProfile.first_name || ''} ${otherProfile.last_name || ''}`.trim() : '...') : meta.title;
  const online = isDirect && lastSeen !== undefined && lastSeen !== null && isOnline(lastSeen);
  const subtitle = isSaved ? 'Сообщения для себя' : isDirect
    ? (lastSeen === undefined ? `@${otherProfile?.username || ''}` : formatLastSeen(lastSeen))
    : `${isChannel ? 'Канал' : 'Группа'}${members.length ? ` · ${members.length} ${isChannel ? 'подписчиков' : 'участников'}` : ''}`;
  const headerAvatar = (size) => (isSaved
    ? <Box sx={{ width: size, height: size, borderRadius: '50%', bgcolor: 'primary.main', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><BookmarkRoundedIcon sx={{ fontSize: size * 0.5 }} /></Box>
    : isDirect
    ? <FindlyAvatar src={otherProfile?.avatar_url} name={title} seed={otherProfile?.username} size={size} />
    : <FindlyAvatar src={meta.avatar_url} name={meta.title || 'Чат'} seed={chatId} size={size} />);
  const titleNode = <>{title}{isDirect && otherProfile?.is_verified && <VerifiedBadge badge={otherProfile?.badge} size={15} />}</>;
  const openHeaderTarget = () => { if (isSaved) return; if (isDirect) setProfileOpen(true); else setInfoOpen(true); };

  // ---------- права на отправку ----------
  let composerState = 'ok';
  if (isDirect && isBlocked) composerState = 'blocked';
  else if (!isDirect && removed) composerState = 'removed';
  else if (isChannel && members.length && myRole !== 'owner' && myRole !== 'admin') composerState = 'readonly';
  else if (!isDirect && mutedUntil) composerState = 'muted';

  const showAttach = !(isDirect && otherProfile?.restrict_media);
  const showMic = !(isDirect && otherProfile?.restrict_voice);
  const slowHint = !isDirect && !isChannel && meta.slow_mode_seconds > 0 && myRole === 'member'
    ? `Медленный режим: одно сообщение в ${slowLabel(meta.slow_mode_seconds)}` : null;

  const senderName = (id) => {
    if (id === myId) return 'Вы';
    if (isDirect) return title;
    const p = membersById[id] || extraProfiles[id];
    return p ? `${p.first_name || ''} ${p.last_name || ''}`.trim() || p.username : 'Пользователь';
  };

  const personLabel = (id) => {
    const p = membersById[id] || extraProfiles[id];
    return p ? `${p.first_name || ''} ${p.last_name || ''}`.trim() || p.username : 'Пользователь';
  };

  return (
    <ChatAudioCtx.Provider value={audioTracks}>
    <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, height: '100%', minHeight: 0, bgcolor: 'background.default' }}>
      {/* ---- Шапка ---- */}
      {ios ? (
        <IosHeader
          title={titleNode} subtitle={subtitle} subtitleHighlight={online}
          left={<IosBackButton label="Чаты" onClick={onBack} />}
          right={(
            <>
              {callButtons}
              {isDirect && otherProfile?.id && (
                <IconButton onClick={(e) => setMenuAnchor(e.currentTarget)} aria-label="Меню чата"><MoreVertRoundedIcon sx={{ color: 'primary.main' }} /></IconButton>
              )}
              <ButtonBase onClick={openHeaderTarget} sx={{ borderRadius: '50%', mr: 0.5 }}>{headerAvatar(36)}</ButtonBase>
            </>
          )}
          onTitleClick={openHeaderTarget}
        />
      ) : (
        <Stack direction="row" alignItems="center" spacing={1.5} sx={{ p: 1.5, pt: isDesktop ? 1.5 : 'calc(env(safe-area-inset-top, 0px) + 12px)', borderBottom: '1px solid', borderColor: 'divider' }}>
          {!isDesktop && <IconButton onClick={onBack}><ArrowBackRoundedIcon /></IconButton>}
          <ButtonBase onClick={openHeaderTarget} sx={{ gap: 1.5, borderRadius: 2, textAlign: 'left', minWidth: 0 }}>
            {headerAvatar(40)}
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="titleMedium" noWrap>{titleNode}</Typography>
              <Typography variant="labelSmall" color={online ? 'primary.main' : 'text.secondary'} noWrap sx={{ display: 'block' }}>{subtitle}</Typography>
            </Box>
          </ButtonBase>
          <Box sx={{ flex: 1 }} />
          {callButtons}
          {isDirect && otherProfile?.id && (
            <IconButton onClick={(e) => setMenuAnchor(e.currentTarget)} aria-label="Меню чата"><MoreVertRoundedIcon /></IconButton>
          )}
          {!isDirect && !isSaved && <IconButton onClick={() => setInfoOpen(true)}><InfoOutlinedIcon /></IconButton>}
        </Stack>
      )}

      {/* ---- Сообщения ---- */}
      <Box
        sx={{
          flex: 1, overflowY: 'auto', minHeight: 0, p: ios ? 1 : 2, display: 'flex', flexDirection: 'column', gap: ios ? 0.5 : 1,
          ...(wallpaper ? { background: wallpaper } : {}),
        }}
      >
        {loading ? (
          <Box sx={{ m: 'auto' }}><CircularProgress size={28} /></Box>
        ) : visibleMessages.length === 0 ? (
          <Typography variant="bodyMedium" color="text.secondary" sx={{ m: 'auto', textAlign: 'center', px: 3 }}>
            {isChannel ? 'В канале пока нет публикаций.' : 'Сообщений пока нет — напишите первым!'}
          </Typography>
        ) : (
          visibleMessages.map((m, idx) => {
            const prev = visibleMessages[idx - 1];
            const showDay = !prev || dayKey(prev.created_at) !== dayKey(m.created_at);
            const mine = m.sender_id === myId;
            const showName = !isDirect && !isChannel && !mine && (showDay || prev?.sender_id !== m.sender_id);
            const senderRole = membersById[m.sender_id]?.role || 'member';
            const canModerate = !isDirect && isStaff && !mine && RANK[myRole] > RANK[senderRole];
            const common = {
              message: m, mine,
              reply: m.reply_to_id ? {
                id: m.reply_to_id,
                name: byId[m.reply_to_id] ? senderName(byId[m.reply_to_id].sender_id) : 'Сообщение',
                text: byId[m.reply_to_id] ? messageSnippet(byId[m.reply_to_id]) : 'удалено',
              } : null,
              onJumpTo: jumpTo, status: statusOf(m), highlight: highlightId === m.id,
              senderVerified: !!(membersById[m.sender_id]?.is_verified || extraProfiles[m.sender_id]?.is_verified),
              senderBadge: membersById[m.sender_id]?.badge || extraProfiles[m.sender_id]?.badge,
              senderName: showName ? personLabel(m.sender_id) : null,
              senderSeed: m.sender_id,
              canModerate,
              onReply: setReplyingTo, onEdit: handleEdit,
              onDeleteForMe: handleDeleteForMe, onDeleteForEveryone: handleDeleteForEveryone,
              onModDelete: handleModDelete, onDownloadTxt: handleDownloadTxt,
              onForward: setFwdMsg,
              onSaveFavorite: async (msg) => { const err = await saveToFavorites(msg, myId); if (err) setError(err); else setNotice('Добавлено в Избранное'); },
            };
            const info = isChannel ? reactionInfo(m.id) : null;
            return (
              <Fragment key={m.id}>
                {showDay && <DayChip iso={m.created_at} />}
                {isChannel ? (
                  <MessageBubble
                    {...common} variant="post" canReply={false} senderName={null}
                    footer={!m.deleted_for_everyone && (
                      <PostFooter
                        up={info.up} down={info.down} mine={info.mine}
                        onReact={(v) => react(m.id, v)}
                        commentsEnabled={meta.comments_enabled !== false}
                        commentCount={commentCounts[m.id] || 0}
                        onOpenComments={() => setCommentsPost(m)}
                      />
                    )}
                  />
                ) : (
                  <MessageBubble {...common} />
                )}
              </Fragment>
            );
          })
        )}
        <div ref={bottomRef} />
      </Box>

      {/* ---- Ввод ---- */}
      {composerState === 'blocked' && <Banner>Переписка недоступна — пользователь заблокирован.</Banner>}
      {composerState === 'removed' && <Banner>Вы больше не участник этого чата.</Banner>}
      {composerState === 'readonly' && <Banner>Публиковать в канале могут только администраторы.</Banner>}
      {composerState === 'muted' && (
        <Banner>Вы заглушены до {mutedUntil.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Banner>
      )}

      {composerState === 'ok' && (
        <Box sx={{ borderTop: '0.5px solid', borderColor: 'divider', bgcolor: ios ? barBg : 'transparent', backdropFilter: ios ? 'blur(30px) saturate(190%)' : undefined, WebkitBackdropFilter: ios ? 'blur(30px) saturate(190%)' : undefined }}>
          {replyingTo && (
            <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 2, py: 0.75, bgcolor: 'action.hover' }}>
              <Box sx={{ width: 3, alignSelf: 'stretch', bgcolor: 'primary.main', borderRadius: 1 }} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography noWrap sx={{ fontSize: 12.5, fontWeight: 600, color: 'primary.main' }}>Ответ: {senderName(replyingTo.sender_id)}</Typography>
                <Typography noWrap sx={{ fontSize: 13, color: 'text.secondary' }}>{messageSnippet(replyingTo)}</Typography>
              </Box>
              <IconButton size="small" onClick={() => setReplyingTo(null)}><CloseRoundedIcon fontSize="small" /></IconButton>
            </Stack>
          )}
          {slowHint && (
            <Typography sx={{ fontSize: 12, color: 'text.secondary', px: 2, pt: 0.75 }}>{slowHint}</Typography>
          )}

          <Box component="form" onSubmit={handleSendText} sx={{ pb: !isDesktop ? 'calc(env(safe-area-inset-bottom, 0px) + 8px)' : 1 }}>
            <input ref={fileInputRef} type="file" multiple hidden onChange={handleFilePicked} />
            <input ref={galleryRef} type="file" accept="image/*,video/*" multiple hidden onChange={handleFilePicked} data-testid="gallery-input" />
            <input ref={photoRef} type="file" accept="image/*" multiple hidden onChange={handleFilePicked} data-testid="photo-input" />
            <input ref={videoRef} type="file" accept="video/*" multiple hidden onChange={handleFilePicked} data-testid="video-input" />
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={handleFilePicked} />
            <input ref={videoCamRef} type="file" accept="video/*" capture="environment" hidden onChange={handleFilePicked} />
            <AttachSheet
              open={!!attachAnchor} anchorEl={attachAnchor} isDesktop={isDesktop} onClose={() => setAttachAnchor(null)}
              onGallery={() => galleryRef.current?.click()} onPhoto={() => photoRef.current?.click()} onVideo={() => videoRef.current?.click()}
              onCamera={() => cameraRef.current?.click()} onVideoCamera={() => videoCamRef.current?.click()}
              onFiles={() => fileInputRef.current?.click()} onMusic={() => setMusicOpen(true)}
            />
            <MusicSendDialog
              open={musicOpen} onClose={() => setMusicOpen(false)}
              onSend={async (list) => {
                for (const t of list) {
                  const name = trackFileName(t);
                  await sendMessage({ message_type: 'file', content: `[файл] ${name}`, attachment_url: t.url, attachment_name: name });
                }
              }}
            />
            <MediaTray
              files={trayFiles} onCancel={() => setTrayFiles(null)}
              onSend={async (list) => { setTrayFiles(null); for (const f of list) await sendFile(f); }}
            />
            <StickerPicker
              open={!!stickerAnchor} anchorEl={stickerAnchor} isDesktop={isDesktop} packs={stickerData.packs} loading={stickerData.loading}
              onClose={() => setStickerAnchor(null)} onManage={() => setStickersOpen(true)}
              onPick={(st) => sendMessage({
                message_type: 'sticker', content: `[стикер] ${st.emoji || ''}`.trim(), attachment_url: st.image_url,
                sticker_id: st.id, sticker_sound_url: st.sound_url, sticker_sound_start: st.sound_start,
              })}
            />
            <VideoNoteRecorder
              open={noteOpen} onClose={() => setNoteOpen(false)}
              onRecorded={(blob, secs, type) => uploadAndSend(`${myId}/${chatId}/${crypto.randomUUID()}.${type.includes('mp4') ? 'mp4' : 'webm'}`, blob, type, { message_type: 'video_note', content: '[видеосообщение]', duration_seconds: secs })}
            />
            <StickersManager open={stickersOpen} onClose={() => { setStickersOpen(false); stickerData.reload(); }} myId={myId} />
            <FEdit
              open={!!editingFile} file={editingFile} doneLabel="Отправить" maxVideoSeconds={90}
              onCancel={() => setEditingFile(null)}
              onDone={(r) => { setEditingFile(null); sendFile(r.file); }}
            />
            <Composer
              toolsTop={theme.appearance.toolsPosition === 'top'} recording={recording}
              field={(
                <>
                  <InputBase
                    inputRef={draftRef} onFocus={() => setDraftFocus(true)} onBlur={() => setDraftFocus(false)}
                    value={draft} onChange={(e) => setDraft(e.target.value)} multiline maxRows={5} fullWidth
                    placeholder={uploading ? 'Загрузка вложения...' : (panelSx.style === 'ios' ? 'Сообщение' : 'Написать сообщение...')} disabled={uploading} inputProps={{ 'aria-label': 'Сообщение' }}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && isDesktop) { e.preventDefault(); handleSendText(); } }}
                    sx={{ flex: 1, ...panelSx.field }}
                  />
                  <IconButton
                    type="submit" aria-label="Отправить" disabled={!draft.trim() || uploading}
                    sx={{
                      bgcolor: 'primary.main', color: 'primary.contrastText', width: 38, height: 38, '&:hover': { bgcolor: 'primary.main', filter: 'brightness(1.1)' },
                      '&.Mui-disabled': { bgcolor: 'action.disabledBackground', color: 'action.disabled' },
                      ...(panelSx.style === 'nostalgia' ? { borderRadius: '5px', border: '1px solid #1d6aa6', backgroundImage: 'linear-gradient(180deg, #8fd5fb, #2f94dc 52%, #1b7fd1)' } : {}),
                    }}
                  >
                    <SendRoundedIcon fontSize="small" />
                  </IconButton>
                </>
              )}
              tools={(
                <>
                  {!recording && showAttach && <PlusOrb onClick={(e) => setAttachAnchor(e.currentTarget)} disabled={uploading} />}
                  {!recording && showAttach && (
                    <Tooltip title="Стикеры">
                      <span>
                        <IconButton aria-label="Стикеры" disabled={uploading} sx={{ color: 'text.secondary' }} onClick={(e) => { setStickersUsed(true); setStickerAnchor(e.currentTarget); }}>
                          <EmojiEmotionsOutlinedIcon />
                        </IconButton>
                      </span>
                    </Tooltip>
                  )}
                  {!recording && showMic && (
                    <Tooltip title="Видеосообщение">
                      <IconButton aria-label="Видеосообщение" onClick={() => setNoteOpen(true)} disabled={uploading} sx={{ color: 'text.secondary' }}><VideocamOutlinedIcon /></IconButton>
                    </Tooltip>
                  )}
                  {showMic && <VoiceRecorder onRecorded={handleVoiceRecorded} onRecordingChange={setRecording} onError={setError} />}
                </>
              )}
            />
          </Box>
        </Box>
      )}

      {isDirect && (
        <ProfileViewDialog
          open={profileOpen} onClose={() => setProfileOpen(false)} profile={otherProfile} myId={myId}
          onBlock={handleBlock} blocked={isBlocked}
        />
      )}
      {!isDirect && !isSaved && (
        <GroupInfoPanel
          open={infoOpen} onClose={() => setInfoOpen(false)} chat={meta} members={members} myId={myId}
          onChanged={panelChanged} onLeft={() => { setInfoOpen(false); onChatsChanged?.(); onLeft?.(); }}
        />
      )}
      {isChannel && commentsPost && (
        <CommentsPanel
          open onClose={() => setCommentsPost(null)} title="Комментарии" myId={myId} membersById={membersById}
          canModerate={isStaff} enabled={meta.comments_enabled !== false}
          load={async () => {
            const { data } = await supabase.from('post_comments').select('id, user_id, content, created_at, reply_to_id')
              .eq('post_id', commentsPost.id).order('created_at', { ascending: true });
            return data || [];
          }}
          subscribe={(onChange) => {
            const ch = supabase.channel(`comments:${commentsPost.id}`)
              .on('postgres_changes', { event: '*', schema: 'public', table: 'post_comments', filter: `post_id=eq.${commentsPost.id}` }, onChange)
              .subscribe();
            return () => supabase.removeChannel(ch);
          }}
          add={(text, replyTo) => supabase.rpc('add_post_comment', { p_post: commentsPost.id, p_content: text, p_reply_to: replyTo })}
          remove={(id) => supabase.rpc('delete_post_comment', { p_comment: id })}
        />
      )}

      {isDirect && otherProfile?.id && (
        <>
          <Menu anchorEl={menuAnchor} open={!!menuAnchor} onClose={() => setMenuAnchor(null)}>
            <MenuItem onClick={() => { setMenuAnchor(null); setProfileOpen(true); }}>
              <ListItemIcon><PersonRoundedIcon fontSize="small" /></ListItemIcon>
              <ListItemText>Профиль</ListItemText>
            </MenuItem>
            <MenuItem onClick={handleBlock} sx={{ color: 'error.main' }} disabled={isBlocked}>
              <ListItemIcon><BlockRoundedIcon fontSize="small" color="error" /></ListItemIcon>
              <ListItemText>{isBlocked ? 'Уже заблокирован' : 'Заблокировать'}</ListItemText>
            </MenuItem>
            <MenuItem onClick={archiveChat}>
              <ListItemIcon><ArchiveOutlinedIcon fontSize="small" /></ListItemIcon>
              <ListItemText>В архив</ListItemText>
            </MenuItem>
            <MenuItem onClick={() => { setMenuAnchor(null); setConfirmDelete(true); }} sx={{ color: 'error.main' }}>
              <ListItemIcon><DeleteForeverRoundedIcon fontSize="small" color="error" /></ListItemIcon>
              <ListItemText>Удалить чат</ListItemText>
            </MenuItem>
          </Menu>
          <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)}>
            <DialogTitle>Удалить чат?</DialogTitle>
            <DialogContent>
              <Typography variant="bodyMedium">
                Переписка с «{title}» будет удалена у вас и у собеседника без возможности восстановления.
              </Typography>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setConfirmDelete(false)}>Отмена</Button>
              <Button onClick={archiveChat} startIcon={<ArchiveOutlinedIcon />}>В архив</Button>
              <Button color="error" onClick={deleteDirectChat}>Удалить у обоих</Button>
            </DialogActions>
          </Dialog>
        </>
      )}

      <ForwardDialog
        open={!!fwdMsg} onClose={() => setFwdMsg(null)} myId={myId}
        onForward={async (ids) => { const err = await forwardTo(ids, fwdMsg, myId); if (err) setError(err); else setNotice('Сообщение переслано'); }}
      />
      <Snackbar open={!!notice} autoHideDuration={2500} onClose={() => setNotice('')} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity="success" onClose={() => setNotice('')} sx={{ borderRadius: 4 }}>{notice}</Alert>
      </Snackbar>
      <Snackbar open={!!error} autoHideDuration={6000} onClose={() => setError('')} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity="error" onClose={() => setError('')} sx={{ borderRadius: 4 }}>{error}</Alert>
      </Snackbar>
    </Box>
    </ChatAudioCtx.Provider>
  );
}
