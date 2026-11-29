import { useEffect, useState } from 'react';
import {
  Box, Typography, TextField, Button, Alert, CircularProgress, ButtonBase, Checkbox, ToggleButton, ToggleButtonGroup,
  Dialog, DialogTitle, DialogContent, DialogActions, Chip,
} from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import CampaignRoundedIcon from '@mui/icons-material/CampaignRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import { supabase } from '../../lib/supabaseClient';
import FindlyAvatar from '../../components/common/FindlyAvatar';
import Stack from '../../components/common/Stack';

const card = { borderRadius: '12px', border: '1px solid', borderColor: 'divider', p: 2, mb: 2, minWidth: 0 };

// «Написать всем» — без заявок в друзья; сообщение приходит в личный чат от админа
function BroadcastCard() {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  async function send() {
    setConfirm(false); setBusy(true); setError(''); setResult(null);
    const { data, error: err } = await supabase.rpc('admin_broadcast', { p_text: text });
    setBusy(false);
    if (err) { setError(err.message); return; }
    const row = Array.isArray(data) ? data[0] : data;
    setResult(row || { sent: 0, skipped: 0 });
    setText('');
  }

  return (
    <Box sx={card}>
      <Typography sx={{ fontWeight: 600, mb: 0.5 }}>Написать всем аккаунтам</Typography>
      <Typography variant="bodySmall" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
        Сообщение придёт каждому в личный чат от вашего имени — заявка в друзья не нужна. Получатели смогут ответить.
      </Typography>
      {error && <Alert severity="error" sx={{ mb: 1.5, borderRadius: 3 }} onClose={() => setError('')}>{error}</Alert>}
      {result && (
        <Alert severity="success" sx={{ mb: 1.5, borderRadius: 3 }} onClose={() => setResult(null)}>
          Отправлено: {result.sent}{result.skipped ? ` · пропущено: ${result.skipped}` : ''}
        </Alert>
      )}
      <TextField
        multiline minRows={3} maxRows={8} fullWidth placeholder="Текст сообщения" value={text}
        onChange={(e) => setText(e.target.value.slice(0, 4000))} disabled={busy}
        helperText={`${text.length}/4000`}
      />
      <Button variant="contained" sx={{ mt: 1.5 }} disabled={!text.trim() || busy} onClick={() => setConfirm(true)}>
        {busy ? 'Отправляем…' : 'Отправить всем'}
      </Button>

      <Dialog open={confirm} onClose={() => setConfirm(false)}>
        <DialogTitle>Отправить всем?</DialogTitle>
        <DialogContent>
          <Typography variant="bodyMedium">Сообщение получат все зарегистрированные аккаунты. Отменить рассылку после отправки нельзя.</Typography>
          <Box sx={{ mt: 1.5, p: 1.5, borderRadius: 2, bgcolor: 'action.hover', whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 14 }}>{text}</Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(false)}>Отмена</Button>
          <Button variant="contained" onClick={send}>Отправить</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

// Добавить аккаунты в группу или канал без приглашений
function AddToChatCard() {
  const [chatSearch, setChatSearch] = useState('');
  const [chats, setChats] = useState(null);
  const [chat, setChat] = useState(null);
  const [audience, setAudience] = useState('pick'); // 'pick' | 'all'
  const [userSearch, setUserSearch] = useState('');
  const [users, setUsers] = useState([]);
  const [picked, setPicked] = useState({});
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const t = setTimeout(async () => {
      const { data, error: err } = await supabase.rpc('admin_list_chats', { p_search: chatSearch || null, p_limit: 30 });
      if (err) setError(err.message); else setChats(data || []);
    }, chatSearch ? 300 : 0);
    return () => clearTimeout(t);
  }, [chatSearch]);

  useEffect(() => {
    if (audience !== 'pick') return undefined;
    const t = setTimeout(async () => {
      const { data, error: err } = await supabase.rpc('admin_list_users', { p_search: userSearch || null, p_limit: 30, p_offset: 0 });
      if (err) setError(err.message); else setUsers(data || []);
    }, userSearch ? 300 : 0);
    return () => clearTimeout(t);
  }, [audience, userSearch]);

  const pickedIds = Object.keys(picked);
  const ready = chat && (audience === 'all' || pickedIds.length > 0);

  async function run() {
    setConfirm(false); setBusy(true); setError(''); setResult(null);
    const { data, error: err } = await supabase.rpc('admin_add_to_chat', {
      p_chat: chat.chat_id, p_users: audience === 'all' ? null : pickedIds, p_all: audience === 'all',
    });
    setBusy(false);
    if (err) { setError(err.message); return; }
    const row = Array.isArray(data) ? data[0] : data;
    setResult(row || { added: 0, skipped: 0 });
    setPicked({});
    supabase.rpc('admin_list_chats', { p_search: chatSearch || null, p_limit: 30 }).then(({ data: d }) => d && setChats(d));
  }

  const togglePick = (u) => setPicked((prev) => {
    const next = { ...prev };
    if (next[u.user_id]) delete next[u.user_id]; else next[u.user_id] = u;
    return next;
  });

  return (
    <Box sx={card}>
      <Typography sx={{ fontWeight: 600, mb: 0.5 }}>Добавить в чат или канал</Typography>
      <Typography variant="bodySmall" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
        Аккаунты попадут в группу или канал сразу, без приглашений. Тем, кто уже там или заблокирован в этом чате, ничего не произойдёт.
      </Typography>
      {error && <Alert severity="error" sx={{ mb: 1.5, borderRadius: 3 }} onClose={() => setError('')}>{error}</Alert>}
      {result && (
        <Alert severity="success" sx={{ mb: 1.5, borderRadius: 3 }} onClose={() => setResult(null)}>
          Добавлено: {result.added}{result.skipped ? ` · уже были или заблокированы: ${result.skipped}` : ''}
        </Alert>
      )}

      <Typography sx={{ fontSize: 13, color: 'text.secondary', mb: 0.5 }}>1. Куда добавить</Typography>
      <TextField
        size="small" fullWidth placeholder="Поиск по названию" value={chatSearch} onChange={(e) => setChatSearch(e.target.value)}
        slotProps={{ input: { startAdornment: <SearchRoundedIcon fontSize="small" sx={{ mr: 1, color: 'text.secondary' }} /> } }} sx={{ mb: 1 }}
      />
      <Box sx={{ maxHeight: 190, overflowY: 'auto', mb: 2 }}>
        {chats === null ? <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}><CircularProgress size={20} /></Box>
          : chats.length === 0 ? <Typography variant="bodyMedium" color="text.secondary" sx={{ py: 1 }}>Групп и каналов не найдено.</Typography>
            : chats.map((c) => (
              <ButtonBase
                key={c.chat_id} onClick={() => setChat(c)}
                sx={{ display: 'flex', width: '100%', justifyContent: 'flex-start', gap: 1.25, p: 1, borderRadius: 2, textAlign: 'left', bgcolor: chat?.chat_id === c.chat_id ? 'primary.container' : 'transparent' }}
              >
                {c.chat_type === 'channel' ? <CampaignRoundedIcon fontSize="small" /> : <GroupsRoundedIcon fontSize="small" />}
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography noWrap sx={{ fontSize: 15 }}>{c.title || 'Без названия'}</Typography>
                  <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{c.chat_type === 'channel' ? 'канал' : 'группа'} · {c.members_count} участников</Typography>
                </Box>
                {chat?.chat_id === c.chat_id && <CheckCircleRoundedIcon fontSize="small" color="primary" />}
              </ButtonBase>
            ))}
      </Box>

      <Typography sx={{ fontSize: 13, color: 'text.secondary', mb: 0.5 }}>2. Кого добавить</Typography>
      <ToggleButtonGroup exclusive fullWidth size="small" value={audience} onChange={(_, v) => v && setAudience(v)} sx={{ mb: 1 }}>
        <ToggleButton value="pick">Выбрать аккаунты</ToggleButton>
        <ToggleButton value="all">Всех</ToggleButton>
      </ToggleButtonGroup>

      {audience === 'pick' && (
        <>
          <TextField
            size="small" fullWidth placeholder="Поиск по нику, имени или почте" value={userSearch} onChange={(e) => setUserSearch(e.target.value)}
            slotProps={{ input: { startAdornment: <SearchRoundedIcon fontSize="small" sx={{ mr: 1, color: 'text.secondary' }} /> } }} sx={{ mb: 1 }}
          />
          {pickedIds.length > 0 && (
            <Stack direction="row" flexWrap="wrap" sx={{ gap: 0.5, mb: 1 }}>
              {Object.values(picked).map((u) => <Chip key={u.user_id} size="small" label={`@${u.username}`} onDelete={() => togglePick(u)} />)}
            </Stack>
          )}
          <Box sx={{ maxHeight: 220, overflowY: 'auto' }}>
            {users.map((u) => (
              <ButtonBase
                key={u.user_id} onClick={() => togglePick(u)}
                sx={{ display: 'flex', width: '100%', justifyContent: 'flex-start', gap: 1, p: 0.5, pr: 1, borderRadius: 2, textAlign: 'left' }}
              >
                <Checkbox checked={!!picked[u.user_id]} tabIndex={-1} disableRipple size="small" />
                <FindlyAvatar src={u.avatar_url} name={`${u.first_name || ''} ${u.last_name || ''}`} seed={u.username} size={32} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography noWrap sx={{ fontSize: 14.5 }}>{u.first_name} {u.last_name}</Typography>
                  <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary' }}>@{u.username}</Typography>
                </Box>
              </ButtonBase>
            ))}
          </Box>
        </>
      )}

      <Button variant="contained" sx={{ mt: 1.5 }} disabled={!ready || busy} onClick={() => setConfirm(true)}>
        {busy ? 'Добавляем…' : audience === 'all' ? 'Добавить всех' : `Добавить${pickedIds.length ? ` (${pickedIds.length})` : ''}`}
      </Button>

      <Dialog open={confirm} onClose={() => setConfirm(false)}>
        <DialogTitle>Добавить в «{chat?.title || 'чат'}»?</DialogTitle>
        <DialogContent>
          <Typography variant="bodyMedium">
            {audience === 'all' ? 'В чат будут добавлены все зарегистрированные аккаунты.' : `В чат будут добавлены выбранные аккаунты: ${pickedIds.length}.`}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(false)}>Отмена</Button>
          <Button variant="contained" onClick={run}>Добавить</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default function AdminBroadcast() {
  return (
    <Box>
      <BroadcastCard />
      <AddToChatCard />
    </Box>
  );
}
