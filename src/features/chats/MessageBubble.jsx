import StickerMessage from '../stickers/StickerMessage';
import VideoNoteMessage from '../videonote/VideoNoteMessage';
import { saveTrackFromUrl } from '../music/musicLib';
import LibraryAddRoundedIcon from '@mui/icons-material/LibraryAddRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import { usePlayer, ChatAudioCtx, isAudioFile, trackFromMessage } from '../player/PlayerContext';

// mp3 и другие аудиофайлы: нажали — играет в плеере, дальше идут остальные треки чата
function AudioFileCard({ message, mine, textSize }) {
  const player = usePlayer();
  const list = useContext(ChatAudioCtx);
  const current = player?.track?.id === message.id;
  const tr = trackFromMessage(message);
  const [saved, setSaved] = useState('idle'); // idle | busy | done | error
  async function save() {
    setSaved('busy');
    try { await saveTrackFromUrl(message.attachment_url, message.attachment_name); setSaved('done'); } catch { setSaved('error'); }
  }
  return (
    <Stack direction="row" alignItems="center" spacing={1.25} sx={{ minWidth: 200 }}>
      <IconButton
        aria-label={current && player.playing ? 'Пауза' : 'Играть трек'} onClick={() => player?.play(tr, list.length ? list : [tr])}
        sx={{ bgcolor: mine ? 'rgba(255,255,255,0.22)' : 'primary.main', color: mine ? 'inherit' : 'primary.contrastText', '&:hover': { bgcolor: mine ? 'rgba(255,255,255,0.32)' : 'primary.dark' } }}
      >
        {current && player.playing ? <PauseRoundedIcon /> : <PlayArrowRoundedIcon />}
      </IconButton>
      <Stack sx={{ minWidth: 0, flex: 1 }}>
        <Typography noWrap sx={{ fontSize: textSize, fontWeight: 600 }}>{tr.title}</Typography>
        <Typography noWrap variant="labelSmall" sx={{ opacity: 0.8 }}>{tr.artist} · {formatSize(message.attachment_size)}</Typography>
      </Stack>
      <IconButton size="small" aria-label="В Мою музыку" title={saved === 'error' ? 'Не удалось сохранить' : 'Сохранить в Мою музыку'} disabled={saved === 'busy' || saved === 'done'} onClick={save} sx={{ color: 'inherit', opacity: 0.85 }}>{saved === 'done' ? <CheckRoundedIcon fontSize="small" /> : <LibraryAddRoundedIcon fontSize="small" />}</IconButton>
      <IconButton size="small" aria-label="Скачать" onClick={() => downloadUrl(message.attachment_url, message.attachment_name)} sx={{ color: 'inherit', opacity: 0.8 }}><InsertDriveFileRoundedIcon fontSize="small" /></IconButton>
    </Stack>
  );
}
import { useContext, useRef, useState } from 'react';
import {
  Box,
  Typography,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  IconButton,
  TextField,
  Divider,
  ButtonBase,
} from '@mui/material';
import ShortcutRoundedIcon from '@mui/icons-material/ShortcutRounded';
import BookmarkAddOutlinedIcon from '@mui/icons-material/BookmarkAddOutlined';
import ReplyRoundedIcon from '@mui/icons-material/ReplyRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import DeleteRoundedIcon from '@mui/icons-material/DeleteRounded';
import DeleteForeverRoundedIcon from '@mui/icons-material/DeleteForeverRounded';
import GavelRoundedIcon from '@mui/icons-material/GavelRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import PauseRoundedIcon from '@mui/icons-material/PauseRounded';
import InsertDriveFileRoundedIcon from '@mui/icons-material/InsertDriveFileRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import DoneRoundedIcon from '@mui/icons-material/DoneRounded';
import DoneAllRoundedIcon from '@mui/icons-material/DoneAllRounded';
import Waveform from '../../components/common/Waveform';
import VideoMessagePlayer from './VideoMessagePlayer';
import SwipeToReply from '../../components/common/SwipeToReply';
import VerifiedBadge from '../../components/common/VerifiedBadge';
import useBubbleSx from '../../theme/useBubble';
import { colorFromString } from '../../theme/tokens';
import { RichText } from '../../lib/richText';
import { copyText } from '../../lib/clipboard';
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import { downloadUrl } from '../../native';

import Stack from '../../components/common/Stack';
function formatSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

function VoicePlayer({ url, duration, levels, mine }) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  function toggle() {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) audio.pause(); else audio.play();
  }

  return (
    <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 190 }}>
      <IconButton
        size="small" onClick={toggle}
        sx={{ bgcolor: mine ? 'rgba(255,255,255,0.25)' : 'primary.main', color: mine ? 'inherit' : 'primary.contrastText', '&:hover': { bgcolor: mine ? 'rgba(255,255,255,0.35)' : 'primary.main' } }}
      >
        {playing ? <PauseRoundedIcon fontSize="small" /> : <PlayArrowRoundedIcon fontSize="small" />}
      </IconButton>
      <Box sx={{ flex: 1 }}>
        <Waveform levels={levels || []} height={26} progress={progress} color={mine ? 'currentColor' : undefined} />
      </Box>
      <Typography variant="labelSmall" sx={{ minWidth: 32 }}>
        {Math.floor(duration / 60)}:{String(duration % 60).padStart(2, '0')}
      </Typography>
      <audio
        ref={audioRef} src={url} preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setProgress(0); }}
        onTimeUpdate={(e) => setProgress(e.target.duration ? e.target.currentTime / e.target.duration : 0)}
      />
    </Stack>
  );
}

// Содержимое сообщения по типу (используется и в пузыре, и в публикации канала)
export function MessageContent({ message, mine, textSize }) {
  if (message.message_type === 'sticker') return <StickerMessage message={message} />;
  if (message.message_type === 'video_note') return <VideoNoteMessage message={message} />;
  if (message.message_type === 'voice') {
    return <VoicePlayer url={message.attachment_url} duration={message.duration_seconds || 0} levels={message.waveform_levels} mine={mine} />;
  }
  if (message.message_type === 'image') {
    return <Box component="img" src={message.attachment_url} alt="" sx={{ maxWidth: '100%', width: 260, maxHeight: 340, objectFit: 'cover', borderRadius: '12px', display: 'block' }} />;
  }
  if (message.message_type === 'video') return <VideoMessagePlayer src={message.attachment_url} />;
  if (isAudioFile(message)) return <AudioFileCard message={message} mine={mine} textSize={textSize} />;
  if (message.message_type === 'file') {
    return (
      <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 200 }} data-testid="file-card">
        <InsertDriveFileRoundedIcon />
        <Stack sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="bodyMedium" noWrap sx={{ fontSize: textSize }}>{message.attachment_name}</Typography>
          <Typography variant="labelSmall" sx={{ opacity: 0.8 }}>{formatSize(message.attachment_size)}</Typography>
        </Stack>
        <IconButton size="small" aria-label="Скачать файл" data-testid="file-download" onClick={() => downloadUrl(message.attachment_url, message.attachment_name)} sx={{ color: 'inherit', bgcolor: 'rgba(128,128,128,0.2)' }}><DownloadRoundedIcon fontSize="small" /></IconButton>
      </Stack>
    );
  }
  return <Typography sx={{ wordBreak: 'break-word', whiteSpace: 'pre-wrap', fontSize: textSize, lineHeight: 1.35 }}><RichText text={message.content} linkify /></Typography>;
}

export default function MessageBubble({
  message, mine, reply, onJumpTo, status, highlight, senderName, senderVerified, senderBadge, senderSeed, variant = 'bubble', footer,
  canReply = true, canModerate = false,
  onReply, onEdit, onDeleteForMe, onDeleteForEveryone, onModDelete, onDownloadTxt, onForward, onSaveFavorite,
}) {
  const bubbleSx = useBubbleSx(mine);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(message.content);
  const longPressTimer = useRef(null);
  const isPost = variant === 'post';

  const openMenuAt = (x, y) => setMenuAnchor({ top: y, left: x });
  const closeMenu = () => setMenuAnchor(null);

  function saveEdit() {
    if (editValue.trim() && editValue !== message.content) onEdit(message.id, editValue.trim());
    setEditing(false);
  }

  const wrapSx = isPost
    ? { alignSelf: 'flex-start', width: 'min(100%, 540px)' }
    : { alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '80%' };

  if (message.deleted_for_everyone) {
    return (
      <Box sx={wrapSx}>
        <Box sx={{ ...bubbleSx, bgcolor: 'action.hover', color: 'text.secondary', px: 1.75, py: 1, fontStyle: 'italic', fontSize: 14 }}>
          Сообщение удалено
        </Box>
      </Box>
    );
  }

  const isSticker = message.message_type === 'sticker' || message.message_type === 'video_note';
  const containerSx = isSticker
    ? { ...bubbleSx, bgcolor: 'transparent', backgroundImage: 'none', border: 'none', boxShadow: 'none', backdropFilter: 'none', WebkitBackdropFilter: 'none', p: 0 }
    : isPost
    ? { ...bubbleSx, borderRadius: `${Math.min(bubbleSx.borderTopLeftRadius, 22)}px`, p: 1.5 }
    : { ...bubbleSx, px: 1.75, py: 1 };

  return (
    <Box id={`msg-${message.id}`} sx={wrapSx}>
      <SwipeToReply disabled={!canReply || editing} onReply={() => onReply?.(message)}>
      <Box
        className={mine ? 'findly-bubble findly-mine' : 'findly-bubble findly-theirs'}
        onContextMenu={(e) => { e.preventDefault(); openMenuAt(e.clientX, e.clientY); }}
        onTouchStart={(e) => {
          const t = e.touches[0];
          longPressTimer.current = setTimeout(() => openMenuAt(t.clientX, t.clientY), 480);
        }}
        onTouchEnd={() => clearTimeout(longPressTimer.current)}
        onTouchMove={() => clearTimeout(longPressTimer.current)}
        onDoubleClick={() => canReply && onReply?.(message)}
        sx={{
          ...containerSx, cursor: 'pointer', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none',
          transition: 'transform .12s ease', '&:active': { transform: 'scale(0.992)' },
          ...(highlight ? { animation: 'findly-flash 1.4s ease', '@keyframes findly-flash': { '0%': { filter: 'brightness(1.45)' }, '100%': { filter: 'brightness(1)' } } } : {}),
        }}
      >
        {senderName && (
          <Typography sx={{ fontSize: 13, fontWeight: 600, color: isPost ? 'text.primary' : colorFromString(senderSeed || senderName), mb: 0.25 }}>
            {senderName}{senderVerified && <VerifiedBadge badge={senderBadge} size={14} />}
          </Typography>
        )}

        {message.fwd_from_name && (
          <Typography data-testid="fwd-label" sx={{ fontSize: 12.5, fontWeight: 600, fontStyle: 'italic', mb: 0.5, color: mine ? 'inherit' : 'primary.main', opacity: 0.95 }}>
            ↪ Переслано от {message.fwd_from_name}
          </Typography>
        )}

        {reply && (
          <Box
            onClick={(e) => { e.stopPropagation(); onJumpTo?.(reply.id); }}
            sx={{ borderLeft: '3px solid', borderColor: mine ? 'rgba(255,255,255,0.75)' : 'primary.main', pl: 1, mb: 0.75, cursor: 'pointer', minWidth: 0 }}
          >
            <Typography noWrap sx={{ fontSize: 12.5, fontWeight: 600, color: mine ? 'inherit' : 'primary.main' }}>{reply.name}</Typography>
            <Typography noWrap sx={{ fontSize: 13, opacity: 0.85 }}>{reply.text}</Typography>
          </Box>
        )}

        {editing ? (
          <Stack direction="row" spacing={0.5} alignItems="center">
            <TextField
              value={editValue} onChange={(e) => setEditValue(e.target.value)}
              size="small" autoFocus multiline maxRows={4}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); saveEdit(); } }}
              sx={{ minWidth: 180, '& .MuiInputBase-root': { color: 'inherit' } }}
            />
            <IconButton size="small" onClick={saveEdit} sx={{ color: 'inherit' }}><CheckRoundedIcon fontSize="small" /></IconButton>
            <IconButton size="small" onClick={() => setEditing(false)} sx={{ color: 'inherit' }}><CloseRoundedIcon fontSize="small" /></IconButton>
          </Stack>
        ) : (
          <MessageContent message={message} mine={mine} textSize={bubbleSx.fontSize} />
        )}

        <Stack direction="row" alignItems="center" justifyContent="flex-end" spacing={0.4} sx={{ mt: 0.25, opacity: 0.75 }}>
          <Typography sx={{ fontSize: 11 }}>
            {message.edited_at ? 'изменено · ' : ''}
            {new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </Typography>
          {mine && status === 'read' && <DoneAllRoundedIcon data-testid="tick-read" sx={{ fontSize: 16, opacity: 1 }} />}
          {mine && status === 'sent' && <DoneRoundedIcon data-testid="tick-sent" sx={{ fontSize: 16 }} />}
        </Stack>

        {footer && <Box onClick={(e) => e.stopPropagation()} sx={{ mt: 0.5, cursor: 'default' }}>{footer}</Box>}
      </Box>
      </SwipeToReply>

      <Menu
        open={!!menuAnchor} onClose={closeMenu}
        anchorReference="anchorPosition" anchorPosition={menuAnchor || undefined}
        slotProps={{ backdrop: { sx: { backdropFilter: { xs: 'blur(4px)', md: 'none' } } } }}
      >
        {canReply && (
          <MenuItem onClick={() => { onReply?.(message); closeMenu(); }}>
            <ListItemIcon><ReplyRoundedIcon fontSize="small" /></ListItemIcon>
            <ListItemText>Ответить</ListItemText>
          </MenuItem>
        )}
        {!message.deleted_for_everyone && message.content && (
          <MenuItem onClick={() => { copyText(message.content); closeMenu(); }} data-testid="msg-copy">
            <ListItemIcon><ContentCopyRoundedIcon fontSize="small" /></ListItemIcon>
            <ListItemText>Копировать</ListItemText>
          </MenuItem>
        )}
        <MenuItem onClick={() => { onForward?.(message); closeMenu(); }}>
          <ListItemIcon><ShortcutRoundedIcon fontSize="small" /></ListItemIcon>
          <ListItemText>Переслать</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => { onSaveFavorite?.(message); closeMenu(); }}>
          <ListItemIcon><BookmarkAddOutlinedIcon fontSize="small" /></ListItemIcon>
          <ListItemText>В избранное</ListItemText>
        </MenuItem>
        {mine && message.message_type === 'text' && (
          <MenuItem onClick={() => { setEditValue(message.content); setEditing(true); closeMenu(); }}>
            <ListItemIcon><EditRoundedIcon fontSize="small" /></ListItemIcon>
            <ListItemText>Редактировать</ListItemText>
          </MenuItem>
        )}
        {message.message_type === 'text' && (
          <MenuItem onClick={() => { onDownloadTxt?.(message); closeMenu(); }}>
            <ListItemIcon><DownloadRoundedIcon fontSize="small" /></ListItemIcon>
            <ListItemText>Скачать .txt</ListItemText>
          </MenuItem>
        )}
        {['image', 'video', 'file'].includes(message.message_type) && (
          <MenuItem onClick={() => { downloadUrl(message.attachment_url, message.attachment_name); closeMenu(); }}>
            <ListItemIcon><DownloadRoundedIcon fontSize="small" /></ListItemIcon>
            <ListItemText>Скачать</ListItemText>
          </MenuItem>
        )}
        <Divider />
        <MenuItem onClick={() => { onDeleteForMe?.(message.id); closeMenu(); }}>
          <ListItemIcon><DeleteRoundedIcon fontSize="small" /></ListItemIcon>
          <ListItemText>Удалить у себя</ListItemText>
        </MenuItem>
        {mine && (
          <MenuItem onClick={() => { onDeleteForEveryone?.(message.id); closeMenu(); }} sx={{ color: 'error.main' }}>
            <ListItemIcon><DeleteForeverRoundedIcon fontSize="small" color="error" /></ListItemIcon>
            <ListItemText>Удалить у всех</ListItemText>
          </MenuItem>
        )}
        {!mine && canModerate && (
          <MenuItem onClick={() => { onModDelete?.(message.id); closeMenu(); }} sx={{ color: 'error.main' }}>
            <ListItemIcon><GavelRoundedIcon fontSize="small" color="error" /></ListItemIcon>
            <ListItemText>Удалить (модерация)</ListItemText>
          </MenuItem>
        )}
      </Menu>
    </Box>
  );
}
