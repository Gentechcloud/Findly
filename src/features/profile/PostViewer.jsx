import { useState } from 'react';
import {
  Dialog, Box, Typography, IconButton, ButtonBase, Button, DialogTitle, DialogContent, DialogActions, useMediaQuery, Alert, Tooltip,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import ArrowUpwardRoundedIcon from '@mui/icons-material/ArrowUpwardRounded';
import ArrowDownwardRoundedIcon from '@mui/icons-material/ArrowDownwardRounded';
import ChatBubbleOutlineRoundedIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import { supabase } from '../../lib/supabaseClient';
import FindlyAvatar from '../../components/common/FindlyAvatar';
import VerifiedBadge from '../../components/common/VerifiedBadge';
import VideoMessagePlayer from '../chats/VideoMessagePlayer';
import CommentsPanel from '../chats/CommentsPanel';
import Stack from '../../components/common/Stack';
import { useBackHandler } from '../../native';

// Просмотр публикации: лайк/дизлайк (одна реакция на человека), комментарии с ответами, удаление своей
export default function PostViewer({ open, posts, index, onIndex, onClose, owner, myId, isAdmin, onChanged }) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  useBackHandler(open && !commentsOpen, onClose);

  const post = posts[index];
  if (!open || !post) return null;
  const isOwn = post.user_id === myId;

  async function react(value) {
    setError('');
    const { error: err } = await supabase.rpc('react_to_profile_post', { p_post: post.id, p_value: value });
    if (err) { setError(err.message); return; }
    onChanged?.();
  }

  async function removePost() {
    setConfirmDelete(false);
    const { error: err } = await supabase.from('profile_posts').delete().eq('id', post.id);
    if (err) { setError(err.message); return; }
    const marker = '/object/public/posts/';
    const i = post.media_url.indexOf(marker);
    if (i >= 0) supabase.storage.from('posts').remove([decodeURIComponent(post.media_url.slice(i + marker.length).split('?')[0])]);
    onChanged?.();
    if (posts.length <= 1) onClose(); else onIndex(Math.max(0, index - 1));
  }

  const pill = (active) => ({
    display: 'flex', alignItems: 'center', gap: 0.6, px: 1.4, py: 0.6, borderRadius: 999,
    border: '1px solid', borderColor: active ? 'transparent' : 'divider', bgcolor: active ? 'action.selected' : 'transparent',
  });

  return (
    <>
      <Dialog open={open} onClose={onClose} fullScreen={!isDesktop} fullWidth maxWidth="sm" slotProps={{ paper: { sx: { height: isDesktop ? '90vh' : '100%' } } }}>
        <Stack direction="row" alignItems="center" spacing={1.25} sx={{ px: 1.5, pt: 'calc(env(safe-area-inset-top, 0px) + 8px)', pb: 1, borderBottom: '0.5px solid', borderColor: 'divider' }}>
          <FindlyAvatar src={owner?.avatar_url} name={`${owner?.first_name || ''} ${owner?.last_name || ''}`} seed={owner?.username} size={36} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography noWrap sx={{ fontWeight: 600, fontSize: 15 }}>
              {owner?.first_name} {owner?.last_name}{owner?.is_verified && <VerifiedBadge size={14} />}
            </Typography>
            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
              {new Date(post.created_at).toLocaleString([], { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
            </Typography>
          </Box>
          {(isOwn || isAdmin) && (
            <Tooltip title="Удалить публикацию">
              <IconButton onClick={() => setConfirmDelete(true)} aria-label="Удалить публикацию"><DeleteOutlineRoundedIcon /></IconButton>
            </Tooltip>
          )}
          <IconButton onClick={onClose} aria-label="Закрыть"><CloseRoundedIcon /></IconButton>
        </Stack>

        <Box sx={{ flex: 1, overflowY: 'auto' }}>
          <Box sx={{ position: 'relative', bgcolor: '#000', display: 'flex', justifyContent: 'center' }}>
            {post.media_type === 'video'
              ? <VideoMessagePlayer key={post.id} src={post.media_url} width="100%" />
              : <Box component="img" src={post.media_url} alt="" sx={{ width: '100%', maxHeight: '62vh', objectFit: 'contain' }} />}
            {index > 0 && (
              <IconButton onClick={() => onIndex(index - 1)} aria-label="Предыдущая" sx={{ position: 'absolute', left: 4, top: '45%', bgcolor: 'rgba(0,0,0,0.35)', color: '#fff', '&:hover': { bgcolor: 'rgba(0,0,0,0.5)' } }}>
                <ChevronLeftRoundedIcon />
              </IconButton>
            )}
            {index < posts.length - 1 && (
              <IconButton onClick={() => onIndex(index + 1)} aria-label="Следующая" sx={{ position: 'absolute', right: 4, top: '45%', bgcolor: 'rgba(0,0,0,0.35)', color: '#fff', '&:hover': { bgcolor: 'rgba(0,0,0,0.5)' } }}>
                <ChevronRightRoundedIcon />
              </IconButton>
            )}
          </Box>

          <Box sx={{ p: 2 }}>
            {error && <Alert severity="error" sx={{ mb: 1.5, borderRadius: 3 }} onClose={() => setError('')}>{error}</Alert>}
            <Stack direction="row" alignItems="center" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
              <Tooltip title={isOwn ? 'Нельзя оценивать свои публикации' : ''}>
                <span>
                  <ButtonBase onClick={() => react(1)} disabled={isOwn} aria-label="Нравится" sx={pill(post.my_value === 1)}>
                    <ArrowUpwardRoundedIcon sx={{ fontSize: 22, color: 'success.main' }} />
                    <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>{post.up_count}</Typography>
                  </ButtonBase>
                </span>
              </Tooltip>
              <Tooltip title={isOwn ? 'Нельзя оценивать свои публикации' : ''}>
                <span>
                  <ButtonBase onClick={() => react(-1)} disabled={isOwn} aria-label="Не нравится" sx={pill(post.my_value === -1)}>
                    <ArrowDownwardRoundedIcon sx={{ fontSize: 22, color: 'error.main' }} />
                    <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>{post.down_count}</Typography>
                  </ButtonBase>
                </span>
              </Tooltip>
              <Box sx={{ flex: 1 }} />
              <ButtonBase onClick={() => setCommentsOpen(true)} aria-label="Комментарии" sx={{ ...pill(false), color: 'primary.main' }}>
                <ChatBubbleOutlineRoundedIcon sx={{ fontSize: 20 }} />
                <Typography sx={{ fontSize: 14 }}>{post.comment_count > 0 ? `Комментарии · ${post.comment_count}` : 'Комментировать'}</Typography>
              </ButtonBase>
            </Stack>
            {post.caption && <Typography sx={{ mt: 1.5, fontSize: 15, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{post.caption}</Typography>}
          </Box>
        </Box>
      </Dialog>

      <CommentsPanel
        open={commentsOpen} onClose={() => { setCommentsOpen(false); onChanged?.(); }} title="Комментарии" myId={myId}
        canModerate={isOwn || isAdmin}
        load={async () => {
          const { data } = await supabase.from('profile_post_comments').select('id, user_id, content, created_at, reply_to_id')
            .eq('post_id', post.id).order('created_at', { ascending: true });
          return data || [];
        }}
        subscribe={(onChange) => {
          const ch = supabase.channel(`pcomments:${post.id}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'profile_post_comments', filter: `post_id=eq.${post.id}` }, onChange)
            .subscribe();
          return () => supabase.removeChannel(ch);
        }}
        add={(text, replyTo) => supabase.rpc('add_profile_post_comment', { p_post: post.id, p_content: text, p_reply_to: replyTo })}
        remove={(id) => supabase.rpc('delete_profile_post_comment', { p_comment: id })}
      />

      <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)}>
        <DialogTitle>Удалить публикацию?</DialogTitle>
        <DialogContent><Typography variant="bodyMedium">Лайки и комментарии под ней тоже исчезнут, а рейтинг пересчитается.</Typography></DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDelete(false)}>Отмена</Button>
          <Button color="error" onClick={removePost}>Удалить</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
