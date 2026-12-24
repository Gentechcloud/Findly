import { useCallback, useEffect, useState } from 'react';
import { Box, Typography, Button, ButtonBase, CircularProgress } from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import LockRoundedIcon from '@mui/icons-material/LockRounded';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import { supabase } from '../../lib/supabaseClient';
import FindlyAvatar from '../../components/common/FindlyAvatar';
import VerifiedBadge from '../../components/common/VerifiedBadge';
import RatingChip from '../../components/common/RatingChip';
import WalletDialog from '../wallet/WalletDialog';
import MyMusicDialog from '../music/MyMusicDialog';
import LibraryMusicRoundedIcon from '@mui/icons-material/LibraryMusicRounded';
import { useWallet, formatSault } from '../wallet/walletLib';
import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import Stack from '../../components/common/Stack';
import PublishPostDialog from './PublishPostDialog';
import PostViewer from './PostViewer';
import ItemTiles from '../market/ItemTiles';
import { Tabs, Tab } from '@mui/material';

function Stat({ value, label }) {
  return (
    <Box sx={{ textAlign: 'center', minWidth: 72 }}>
      <Typography sx={{ fontSize: 18, fontWeight: 700 }}>{value}</Typography>
      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{label}</Typography>
    </Box>
  );
}

// Страница аккаунта в стиле Instagram: шапка, рейтинг, сетка публикаций.
// Для своей страницы есть кнопки «Редактировать» и «Опубликовать».
export default function ProfileView({ userId, myId, isAdmin, onEdit, refreshKey = 0, avatarOverride }) {
  const isMe = userId === myId;
  const [prof, setProf] = useState(null);
  const [summary, setSummary] = useState(null);
  const [posts, setPosts] = useState([]);
  const [rel, setRel] = useState(null);
  const [loading, setLoading] = useState(true);
  const [walletOpen, setWalletOpen] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const { wallet, reload: reloadWallet } = useWallet(isMe);
  const [publishOpen, setPublishOpen] = useState(false);
  const [viewIndex, setViewIndex] = useState(null);
  const [tab, setTab] = useState('posts'); // posts | items
  const [items, setItems] = useState(null);

  const load = useCallback(async () => {
    const [{ data: p }, { data: s }, { data: ps }] = await Promise.all([
      supabase.from('profiles').select('id, username, first_name, last_name, avatar_url, bio, is_verified, badge, avatar_visibility, banner_url, epaulette_color').eq('id', userId).maybeSingle(),
      supabase.rpc('get_profile_summary', { p_user: userId }),
      supabase.rpc('get_profile_posts', { p_user: userId }),
    ]);
    setProf(p || null);
    setSummary(Array.isArray(s) ? (s[0] || null) : s);
    setPosts(ps || []);
    if (p && userId !== myId) {
      const { data: r } = await supabase.rpc('relationship_status', { other_username: p.username });
      setRel(r);
    }
    setLoading(false);
  }, [userId, myId]);

  useEffect(() => { setLoading(true); load(); }, [load, refreshKey]);

  // Предметы, купленные в магазине или на рынке, показываются на вкладке «Предметы»
  useEffect(() => {
    if (tab !== 'items' || !prof) return;
    const req = isMe ? supabase.rpc('my_inventory') : supabase.rpc('user_inventory', { p_username: prof.username });
    req.then(({ data }) => setItems(data || []));
  }, [tab, prof, isMe, refreshKey]);

  if (loading && !prof) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress size={26} /></Box>;
  }
  if (!prof) {
    return <Typography color="text.secondary" sx={{ textAlign: 'center', py: 6 }}>Профиль не найден</Typography>;
  }

  const canView = isMe || summary?.can_view !== false;
  const avatarHidden = !isMe && (prof.avatar_visibility === 'none' || (prof.avatar_visibility === 'friends' && rel !== 'friends'));
  const avatarSrc = avatarHidden ? null : (avatarOverride || prof.avatar_url);

  return (
    <Box sx={{ width: '100%' }}>
      {/* Баннер (фото/гиф) на слое ниже, аватар — в правом углу, звание и рейтинг — на баннере */}
      <Box sx={{ position: 'relative', mb: '52px' }} data-testid="profile-header">
        <Box sx={{ height: { xs: 132, sm: 170 }, borderRadius: '20px', overflow: 'hidden', position: 'relative', background: (t) => `linear-gradient(135deg, ${t.palette.primary.main}, ${t.palette.primary.container || t.palette.primary.dark})` }}>
          {prof.banner_url && <Box component="img" src={prof.banner_url} alt="" data-testid="profile-banner" sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
          <Box sx={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,0) 40%, rgba(0,0,0,0.45))' }} />
        </Box>
        {canView && summary && (
          <Box sx={{ position: 'absolute', left: 12, bottom: 10 }}>
            <RatingChip rating={summary.rating} customColor={prof.epaulette_color} large />
          </Box>
        )}
        <Box sx={{ position: 'absolute', right: 16, bottom: -44, borderRadius: '50%', p: '4px', bgcolor: 'background.default' }}>
          <FindlyAvatar src={avatarSrc} name={`${prof.first_name || ''} ${prof.last_name || ''}`} seed={prof.username} size={92} />
        </Box>
      </Box>

      <Stack alignItems="flex-start" spacing={1.25} sx={{ textAlign: 'left', mb: 2, pr: '8px' }}>
        <Box sx={{ pr: '112px' }}>
          <Typography sx={{ fontSize: 22, fontWeight: 700 }}>
            {prof.first_name} {prof.last_name}{prof.is_verified && <VerifiedBadge badge={prof.badge} size={20} />}
          </Typography>
          <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>@{prof.username}</Typography>
        </Box>

        {canView && summary && (
          <>
            <ButtonBase
              onClick={() => setMusicOpen(true)} aria-label={isMe ? 'Моя музыка' : 'Музыка'} data-testid="music-row"
              sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, px: 1.5, height: 32, borderRadius: 999, bgcolor: (t) => t.m3.surface2, fontWeight: 700, fontSize: 14 }}
            >
              <LibraryMusicRoundedIcon sx={{ fontSize: 18, color: 'primary.main' }} />
              {isMe ? 'Моя музыка' : 'Музыка'}
            </ButtonBase>
            {isMe && (
              <ButtonBase
                onClick={() => setWalletOpen(true)} aria-label="Walt" data-testid="wallet-row"
                sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, px: 1.5, height: 32, borderRadius: 999, bgcolor: (t) => t.m3.surface2, fontWeight: 700, fontSize: 14 }}
              >
                <AccountBalanceWalletRoundedIcon sx={{ fontSize: 18, color: wallet?.color || 'primary.main' }} />
                {wallet ? `${formatSault(wallet.balance)} Sault` : 'Walt'}
              </ButtonBase>
            )}
            <Stack direction="row" spacing={2.5} sx={{ pt: 0.5 }}>
              <Stat value={summary.post_count} label="публикаций" />
              <Stat value={summary.likes} label="лайков" />
              <Stat value={summary.dislikes} label="дизлайков" />
            </Stack>
          </>
        )}

        {canView && prof.bio && <Typography sx={{ fontSize: 15, maxWidth: 420, whiteSpace: 'pre-wrap' }}>{prof.bio}</Typography>}

        {isMe && (
          <Stack direction="row" spacing={1} sx={{ pt: 0.5 }}>
            <Button variant="outlined" startIcon={<EditRoundedIcon />} onClick={onEdit}>Редактировать</Button>
            <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setPublishOpen(true)}>Опубликовать</Button>
          </Stack>
        )}
      </Stack>

      {!canView ? (
        <Stack alignItems="center" spacing={1} sx={{ py: 5, textAlign: 'center', color: 'text.secondary' }}>
          <LockRoundedIcon sx={{ fontSize: 40, opacity: 0.6 }} />
          <Typography sx={{ fontWeight: 600 }}>Профиль скрыт</Typography>
          <Typography sx={{ fontSize: 14 }}>Публикации доступны только друзьям.</Typography>
        </Stack>
      ) : (
        <>
          <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="fullWidth" sx={{ mb: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Tab value="posts" label="Публикации" data-testid="tab-posts" />
            <Tab value="items" label="Предметы" data-testid="tab-items" />
          </Tabs>
          {tab === 'posts' && (posts.length === 0 ? (
            <Typography sx={{ textAlign: 'center', color: 'text.secondary', py: 4 }}>
              {isMe ? 'Публикаций пока нет — нажмите «Опубликовать», чтобы добавить фото или видео.' : 'Публикаций пока нет.'}
            </Typography>
          ) : (
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '2px' }} data-testid="post-grid">
              {posts.map((p, i) => (
                <ButtonBase key={p.id} onClick={() => setViewIndex(i)} aria-label="Открыть публикацию" sx={{ position: 'relative', aspectRatio: '1 / 1', overflow: 'hidden', bgcolor: 'action.hover', borderRadius: 0 }}>
                  {p.media_type === 'video'
                    ? <Box component="video" src={`${p.media_url}#t=0.1`} preload="metadata" muted playsInline sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    : <Box component="img" src={p.media_url} alt="" loading="lazy" sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
                  {p.media_type === 'video' && (
                    <Box sx={{ position: 'absolute', right: 4, top: 4, display: 'flex', alignItems: 'center', color: '#fff', bgcolor: 'rgba(0,0,0,0.45)', borderRadius: 999, px: 0.5 }}>
                      <PlayArrowRoundedIcon sx={{ fontSize: 16 }} />
                      <Typography sx={{ fontSize: 11 }}>{p.duration_seconds ? `0:${String(p.duration_seconds).padStart(2, '0')}` : ''}</Typography>
                    </Box>
                  )}
                </ButtonBase>
              ))}
            </Box>
          ))}
          {tab === 'items' && (
            items === null ? <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={24} /></Box>
              : items.length === 0 ? <Typography sx={{ textAlign: 'center', color: 'text.secondary', py: 4 }}>{isMe ? 'Предметов пока нет — загляните в Сервисы → Торговая площадка.' : 'Предметов пока нет.'}</Typography>
                : <Box data-testid="item-grid"><ItemTiles items={items} /></Box>
          )}
        </>
      )}

      {isMe && <PublishPostDialog open={publishOpen} onClose={() => setPublishOpen(false)} myId={myId} onPublished={load} />}
      <PostViewer
        open={viewIndex !== null} posts={posts} index={viewIndex ?? 0} onIndex={setViewIndex}
        onClose={() => setViewIndex(null)} owner={prof} myId={myId} isAdmin={isAdmin} onChanged={load}
      />
      <MyMusicDialog open={musicOpen} onClose={() => setMusicOpen(false)} userId={isMe ? undefined : prof.id} />
      {isMe && <WalletDialog open={walletOpen} onClose={() => setWalletOpen(false)} name={`${prof.first_name || ''} ${prof.last_name || ''}`.trim()} onChanged={reloadWallet} />}
    </Box>
  );
}
