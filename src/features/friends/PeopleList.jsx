import { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Typography, Button, ButtonBase, CircularProgress, InputBase, Alert } from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import PublicRoundedIcon from '@mui/icons-material/PublicRounded';
import { supabase } from '../../lib/supabaseClient';
import FindlyAvatar from '../../components/common/FindlyAvatar';
import VerifiedBadge from '../../components/common/VerifiedBadge';
import ProfileViewDialog from '../../components/common/ProfileViewDialog';
import Stack from '../../components/common/Stack';

const PAGE = 30;

// Вкладка «Люди»: все, кто включил «Публичность». Видна только тем, кто тоже включил её.
export default function PeopleList({ myId, isPublic, onEnablePublic, onOpenChat, onFriendsChanged, onError, ios }) {
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [enabling, setEnabling] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [error, setError] = useState('');
  const reqId = useRef(0);

  const load = useCallback(async (q, offset = 0) => {
    const id = ++reqId.current;
    setLoading(true);
    const { data, error: err } = await supabase.rpc('list_public_people', { p_search: q || null, p_limit: PAGE, p_offset: offset });
    if (id !== reqId.current) return;
    setLoading(false);
    if (err) { setError(err.message); return; }
    setError('');
    setTotal(data?.[0]?.total_count ?? 0);
    setPeople((prev) => (offset === 0 ? (data || []) : [...prev, ...(data || [])]));
  }, []);

  useEffect(() => {
    if (!isPublic) return undefined;
    const t = setTimeout(() => load(query.trim(), 0), query ? 300 : 0);
    return () => clearTimeout(t);
  }, [isPublic, query, load]);

  async function enable() {
    setEnabling(true);
    await onEnablePublic?.();
    setEnabling(false);
  }

  async function sendRequest(p) {
    setBusyId(p.id);
    const { error: err } = await supabase.rpc('send_friend_request', { target_username: p.username });
    setBusyId(null);
    if (err) { onError?.(err.message); return; }
    setPeople((prev) => prev.map((x) => (x.id === p.id ? { ...x, relationship: 'pending_outgoing' } : x)));
    onFriendsChanged?.();
  }

  async function message(p) {
    const { data, error: err } = await supabase.rpc('start_direct_chat', { other_username: p.username });
    if (err) { onError?.(err.message); return; }
    onOpenChat?.({ id: data, type: 'direct', profile: p });
  }

  if (!isPublic) {
    return (
      <Box sx={{ p: { xs: 2, sm: 4 }, textAlign: 'center', maxWidth: 420, mx: 'auto' }}>
        <Box sx={{ width: 64, height: 64, borderRadius: '50%', mx: 'auto', mb: 2, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'primary.container', color: 'primary.onContainer' }}>
          <PublicRoundedIcon sx={{ fontSize: 32 }} />
        </Box>
        <Typography variant="titleMedium" gutterBottom>Люди рядом на Findly</Typography>
        <Typography variant="bodyMedium" color="text.secondary" sx={{ mb: 2.5 }}>
          Включите «Публичность» — и вы сможете смотреть профили и ленты других публичных людей и отправлять им запросы.
          Вас тоже смогут найти в этом списке. Выключить можно в любой момент: Настройки → Приватность.
        </Typography>
        <Button variant="contained" onClick={enable} disabled={enabling}>{enabling ? 'Включаем…' : 'Включить публичность'}</Button>
      </Box>
    );
  }

  const action = (p) => {
    if (p.relationship === 'friends') return <Button size="small" variant="contained" onClick={() => message(p)}>Написать</Button>;
    if (p.relationship === 'pending_outgoing') return <Button size="small" disabled>Запрос отправлен</Button>;
    if (p.relationship === 'pending_incoming') return <Typography variant="labelSmall" color="text.secondary" sx={{ textAlign: 'right', maxWidth: 90 }}>Запрос вам — в Mail</Typography>;
    return <Button size="small" variant="outlined" disabled={busyId === p.id} onClick={() => sendRequest(p)}>Добавить</Button>;
  };

  return (
    <Box sx={{ width: '100%', maxWidth: 560, mx: 'auto', minWidth: 0 }}>
      <Box sx={{ px: ios ? 1.5 : 0, pb: 1 }}>
        <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 1.5, height: 40, borderRadius: ios ? '10px' : 999, bgcolor: (t) => t.m3.surfaceVariant }}>
          <SearchRoundedIcon fontSize="small" sx={{ color: 'text.secondary' }} />
          <InputBase fullWidth placeholder="Поиск среди людей" value={query} onChange={(e) => setQuery(e.target.value)} sx={{ fontSize: 15 }} />
        </Stack>
      </Box>

      {error && <Alert severity="error" sx={{ mx: ios ? 1.5 : 0, mb: 1, borderRadius: 3 }} onClose={() => setError('')}>{error}</Alert>}

      {loading && people.length === 0 ? (
        <Box sx={{ p: 4, display: 'flex', justifyContent: 'center' }}><CircularProgress size={24} /></Box>
      ) : people.length === 0 ? (
        <Box sx={{ p: 4, textAlign: 'center' }}>
          <Typography variant="bodyMedium" color="text.secondary">
            {query ? 'Никого не нашли.' : 'Пока здесь никого нет — публичных аккаунтов ещё не появилось.'}
          </Typography>
        </Box>
      ) : (
        <Stack spacing={0.5} sx={{ px: ios ? 0.5 : 0 }}>
          {people.map((p) => (
            <Stack key={p.id} direction="row" alignItems="center" spacing={1.5} sx={{ p: 1, borderRadius: '16px', '&:hover': { bgcolor: 'action.hover' } }}>
              <ButtonBase onClick={() => setViewing(p)} sx={{ flex: 1, minWidth: 0, justifyContent: 'flex-start', gap: 1.5, textAlign: 'left', borderRadius: '12px' }} aria-label={`Профиль ${p.username}`}>
                <FindlyAvatar src={p.avatar_url} name={`${p.first_name || ''} ${p.last_name || ''}`} seed={p.username} size={48} />
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography noWrap sx={{ fontSize: 16, fontWeight: 600 }}>{p.first_name} {p.last_name}{p.is_verified && <VerifiedBadge badge={p.badge} size={14} />}</Typography>
                  <Typography noWrap sx={{ fontSize: 13.5, color: 'text.secondary' }}>@{p.username}{p.bio ? ` · ${p.bio}` : ''}</Typography>
                </Box>
              </ButtonBase>
              {action(p)}
            </Stack>
          ))}
          {people.length < total && (
            <Button onClick={() => load(query.trim(), people.length)} disabled={loading} sx={{ alignSelf: 'center' }}>Показать ещё</Button>
          )}
        </Stack>
      )}

      <ProfileViewDialog open={!!viewing} onClose={() => setViewing(null)} profile={viewing} myId={myId} />
    </Box>
  );
}
