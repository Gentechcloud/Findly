import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dialog, Box, Typography, IconButton, TextField, Tabs, Tab, Button, ButtonBase, Chip, Alert, CircularProgress,
  Select, MenuItem, Switch, FormControlLabel, Divider, DialogTitle, DialogContent, DialogActions, useMediaQuery,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import CampaignRoundedIcon from '@mui/icons-material/CampaignRounded';
import ChatBubbleOutlineRoundedIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import { supabase } from '../../lib/supabaseClient';
import FindlyAvatar from '../../components/common/FindlyAvatar';
import VerifiedBadge from '../../components/common/VerifiedBadge';
import Stack from '../../components/common/Stack';
import { useBackHandler } from '../../native';
import { formatLastSeen } from '../../lib/format';
import AdminBroadcast from './AdminBroadcast';
import AdminEconomy from './AdminEconomy';
import AdminSault from './AdminSault';
import AdminItems from './AdminItems';
import AdminTreasury from './AdminTreasury';
import AdminForum from './AdminForum';

const BAN_OPTIONS = [
  { minutes: 30, label: '30 минут' }, { minutes: 60, label: '1 час' }, { minutes: 1440, label: '24 часа' },
  { minutes: 4320, label: '3 дня' }, { minutes: 10080, label: '7 дней' }, { minutes: 43200, label: '30 дней' },
  { minutes: 0, label: 'Свой срок (в минутах)…' },
];
const ROLE_LABEL = { owner: 'владелец', admin: 'админ', moderator: 'модератор', member: 'участник' };
const dt = (iso) => new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function auditText(e) {
  const a = e.admin_name || 'Админ';
  const t = e.target_name || 'аккаунт';
  switch (e.action) {
    case 'activate': return `${a} активировал(а) панель разработчика`;
    case 'verify': return `${a} выдал(а) галочку: ${t}`;
    case 'unverify': return `${a} снял(а) галочку: ${t}`;
    case 'ban': return `${a} заблокировал(а) ${t} (${e.details || ''})`;
    case 'unban': return `${a} снял(а) блокировку: ${t}`;
    case 'delete_user': return `${a} удалил(а) аккаунт ${e.details || ''}`;
    case 'broadcast': return `${a} написал(а) всем аккаунтам (${e.details || ''})`;
    case 'admin_message': return `${a} написал(а) аккаунту ${t}`;
    case 'rating': return `${a} изменил(а) рейтинг ${t}: ${e.details || ''}`;
    case 'badge': return `${a} сменил(а) значок ${t}: ${e.details || ''}`;
    case 'grant_sault': return `${a} начислил(а) Sault ${t}: ${e.details || ''}`;
    case 'debit_sault': return `${a} списал(а) Sault у ${t}: ${e.details || ''}`;
    case 'create_item': return `${a} создал(а) предмет: ${e.details || ''}`;
    case 'forum_delete': return `${a} удалил(а) на форуме (${e.details || ''}) у ${t}`;
    case 'forum_close': return `${a} закрыл(а) на форуме (${e.details || ''}) ${t}`;
    case 'forum_open': return `${a} открыл(а) на форуме (${e.details || ''}) ${t}`;
    case 'staff': return `${a} ${e.details || ''} модератора ${t}`;
    case 'treasury_payout': return `${a} выплатил(а) из казны ${t}: ${e.details || ''}`;
    case 'add_to_chat': return `${a} добавил(а) аккаунты в чат: ${e.details || ''}`;
    default: return `${a}: ${e.action}`;
  }
}

function UserDetail({ user, onClose, onChanged }) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  const [chats, setChats] = useState(null);
  const [banChoice, setBanChoice] = useState(1440);
  const [customMinutes, setCustomMinutes] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [typed, setTyped] = useState('');
  const [verified, setVerified] = useState(user.is_verified);
  const [bannedUntil, setBannedUntil] = useState(user.banned_until);
  const [msg, setMsg] = useState('');
  useBackHandler(true, onClose);

  useEffect(() => {
    let cancelled = false;
    supabase.rpc('admin_get_user_chats', { p_user: user.user_id }).then(({ data, error: err }) => {
      if (cancelled) return;
      if (err) setError(err.message); else setChats(data || []);
    });
    return () => { cancelled = true; };
  }, [user.user_id]);

  const isBanned = bannedUntil && new Date(bannedUntil) > new Date();

  async function act(fn, okText) {
    setBusy(true); setError(''); setInfo('');
    const { error: err } = await fn();
    setBusy(false);
    if (err) { setError(err.message); return false; }
    if (okText) setInfo(okText);
    onChanged?.();
    return true;
  }

  async function toggleVerified(value) {
    if (await act(() => supabase.rpc('admin_set_verified', { p_user: user.user_id, p_value: value }), value ? 'Галочка выдана' : 'Галочка снята')) setVerified(value);
  }

  async function ban() {
    const minutes = banChoice === 0 ? parseInt(customMinutes, 10) : banChoice;
    if (!minutes || minutes <= 0) { setError('Укажите срок блокировки в минутах.'); return; }
    if (await act(() => supabase.rpc('admin_ban_user', { p_user: user.user_id, p_minutes: minutes, p_reason: reason || null }), 'Аккаунт заблокирован. После окончания срока владелец должен будет сменить пароль.')) {
      setBannedUntil(new Date(Date.now() + minutes * 60000).toISOString());
    }
  }

  async function unban() {
    if (await act(() => supabase.rpc('admin_unban_user', { p_user: user.user_id }), 'Блокировка снята (смена пароля владельцем всё равно потребуется)')) setBannedUntil(null);
  }

  async function sendDirect() {
    const text = msg.trim();
    if (!text) return;
    if (await act(() => supabase.rpc('admin_send_message', { p_user: user.user_id, p_text: text }), 'Сообщение отправлено в личный чат')) setMsg('');
  }

  async function removeAccount() {
    setConfirmDelete(false);
    if (await act(() => supabase.rpc('admin_delete_user', { p_user: user.user_id }))) onClose();
  }

  const chatTitle = (c) => (c.chat_type === 'direct' ? `Личный чат: ${c.partner_name || '—'}${c.partner_username ? ` (@${c.partner_username})` : ''}` : c.title);

  return (
    <Dialog open onClose={onClose} fullScreen={!isDesktop} fullWidth maxWidth="sm">
      <Stack direction="row" alignItems="center" sx={{ px: 1, pt: 'calc(env(safe-area-inset-top, 0px) + 6px)', pb: 0.5 }}>
        <IconButton onClick={onClose} aria-label="Назад"><ArrowBackRoundedIcon /></IconButton>
        <Typography variant="titleMedium" sx={{ flex: 1 }}>Аккаунт</Typography>
      </Stack>
      <Box sx={{ flex: 1, overflowY: 'auto', p: 2, pb: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}>
        <Stack alignItems="center" spacing={0.75} sx={{ textAlign: 'center', mb: 2 }}>
          <FindlyAvatar src={user.avatar_url} name={`${user.first_name || ''} ${user.last_name || ''}`} seed={user.username} size={80} />
          <Typography sx={{ fontSize: 20, fontWeight: 700 }}>
            {user.first_name} {user.last_name}{verified && <VerifiedBadge size={18} />}
          </Typography>
          <Typography sx={{ color: 'text.secondary' }}>@{user.username}</Typography>
          <Stack direction="row" spacing={0.75} flexWrap="wrap" justifyContent="center">
            {user.is_admin && <Chip size="small" label="Разработчик" color="primary" />}
            {isBanned && <Chip size="small" color="error" label={`Заблокирован до ${dt(bannedUntil)}`} />}
          </Stack>
        </Stack>

        {error && <Alert severity="error" sx={{ mb: 1.5, borderRadius: 3 }} onClose={() => setError('')}>{error}</Alert>}
        {info && <Alert severity="success" sx={{ mb: 1.5, borderRadius: 3 }} onClose={() => setInfo('')}>{info}</Alert>}

        <Box sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider', p: 2, mb: 2 }}>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Почта</Typography>
          <Typography sx={{ mb: 1.25, wordBreak: 'break-all' }} data-testid="admin-email">{user.email}</Typography>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Зарегистрирован</Typography>
          <Typography sx={{ mb: 1.25 }}>{dt(user.created_at)}</Typography>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Последний раз в сети</Typography>
          <Typography>{user.last_seen_at ? formatLastSeen(user.last_seen_at) : 'нет данных'}</Typography>
        </Box>

        <Box sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider', p: 2, mb: 2 }}>
          <FormControlLabel
            control={<Switch checked={!!verified} disabled={busy} onChange={(e) => toggleVerified(e.target.checked)} />}
            label="Официальный аккаунт (галочка)"
          />
        </Box>

        <Box sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider', p: 2, mb: 2 }}>
          <Typography sx={{ fontWeight: 600, mb: 1 }}>Написать этому аккаунту</Typography>
          <Stack spacing={1}>
            <TextField size="small" multiline maxRows={5} placeholder="Сообщение (без заявки в друзья)" value={msg} onChange={(e) => setMsg(e.target.value.slice(0, 4000))} />
            <Button variant="outlined" onClick={sendDirect} disabled={busy || !msg.trim()} sx={{ alignSelf: 'flex-start' }}>Отправить</Button>
          </Stack>
        </Box>

        <AdminEconomy user={user} onChanged={onChanged} />

        {!user.is_admin && (
          <Box sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider', p: 2, mb: 2 }}>
            <Typography sx={{ fontWeight: 600, mb: 1 }}>Блокировка аккаунта</Typography>
            {isBanned ? (
              <Button variant="outlined" onClick={unban} disabled={busy}>Снять блокировку</Button>
            ) : (
              <Stack spacing={1.25}>
                <Typography variant="bodySmall" color="text.secondary">
                  На выбранный срок войти в аккаунт будет невозможно. После окончания срока владелец обязан сам сменить пароль.
                </Typography>
                <Select size="small" value={banChoice} onChange={(e) => setBanChoice(Number(e.target.value))} fullWidth>
                  {BAN_OPTIONS.map((o) => <MenuItem key={o.minutes} value={o.minutes}>{o.label}</MenuItem>)}
                </Select>
                {banChoice === 0 && (
                  <TextField size="small" label="Срок в минутах" type="number" value={customMinutes} onChange={(e) => setCustomMinutes(e.target.value)} />
                )}
                <TextField size="small" label="Причина (для журнала)" value={reason} onChange={(e) => setReason(e.target.value)} multiline maxRows={3} />
                <Button color="error" variant="contained" onClick={ban} disabled={busy}>Заблокировать</Button>
              </Stack>
            )}
          </Box>
        )}

        <Box sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider', p: 2, mb: 2 }}>
          <Typography sx={{ fontWeight: 600, mb: 1 }}>Состоит в чатах{chats ? ` · ${chats.length}` : ''}</Typography>
          {chats === null ? <CircularProgress size={20} /> : chats.length === 0 ? (
            <Typography variant="bodyMedium" color="text.secondary">Ни в одном чате.</Typography>
          ) : (
            <Stack spacing={1}>
              {chats.map((c) => (
                <Stack key={c.chat_id} direction="row" alignItems="center" spacing={1.25}>
                  {c.chat_type === 'channel' ? <CampaignRoundedIcon fontSize="small" /> : c.chat_type === 'group' ? <GroupsRoundedIcon fontSize="small" /> : <ChatBubbleOutlineRoundedIcon fontSize="small" />}
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography noWrap sx={{ fontSize: 15 }}>{chatTitle(c)}</Typography>
                    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                      {c.chat_type === 'direct' ? 'личный' : `${ROLE_LABEL[c.role] || c.role} · ${c.members_count} участников`}
                    </Typography>
                  </Box>
                </Stack>
              ))}
            </Stack>
          )}
          <Typography variant="bodySmall" color="text.secondary" sx={{ mt: 1.25, display: 'block' }}>
            Показывается только факт участия — переписку админ не читает.
          </Typography>
        </Box>

        {!user.is_admin && (
          <Button color="error" variant="outlined" fullWidth onClick={() => { setTyped(''); setConfirmDelete(true); }} disabled={busy}>
            Удалить аккаунт
          </Button>
        )}
      </Box>

      <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)}>
        <DialogTitle>Удалить аккаунт @{user.username}?</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5}>
            <Typography variant="bodyMedium">
              Аккаунт, его сообщения, публикации и личные чаты будут удалены безвозвратно. Чтобы подтвердить, введите ник: <b>{user.username}</b>
            </Typography>
            <TextField size="small" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={user.username} autoFocus />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDelete(false)}>Отмена</Button>
          <Button color="error" disabled={typed.trim() !== user.username} onClick={removeAccount}>Удалить навсегда</Button>
        </DialogActions>
      </Dialog>
    </Dialog>
  );
}

// Панель разработчика: аккаунты, галочки, блокировки, удаление, журнал
export default function AdminPanel({ open, onClose, myId }) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  const [tab, setTab] = useState(0);
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [audit, setAudit] = useState(null);
  const timer = useRef(null);
  useBackHandler(open && !selected, onClose);

  const load = useCallback(async (q, offset = 0) => {
    setLoading(true);
    const { data, error: err } = await supabase.rpc('admin_list_users', { p_search: q || null, p_limit: 50, p_offset: offset });
    setLoading(false);
    if (err) { setError(err.message); return; }
    setError('');
    setTotal(data?.[0]?.total_count ?? 0);
    setUsers((prev) => (offset === 0 ? (data || []) : [...prev, ...(data || [])]));
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => load(search, 0), search ? 350 : 0);
    return () => clearTimeout(timer.current);
  }, [open, search, load]);

  useEffect(() => {
    if (!open || tab !== 6) return;
    supabase.rpc('admin_get_audit', { p_limit: 80 }).then(({ data, error: err }) => {
      if (err) setError(err.message); else setAudit(data || []);
    });
  }, [open, tab]);

  return (
    <Dialog open={open} onClose={onClose} fullScreen={!isDesktop} fullWidth maxWidth="sm" slotProps={{ paper: { sx: { height: isDesktop ? '90vh' : '100%' } } }}>
      <Stack direction="row" alignItems="center" sx={{ px: 1.5, pt: 'calc(env(safe-area-inset-top, 0px) + 8px)', pb: 0.5 }}>
        <Typography variant="titleMedium" sx={{ flex: 1 }}>Панель разработчика</Typography>
        <IconButton onClick={onClose} aria-label="Закрыть"><CloseRoundedIcon /></IconButton>
      </Stack>
      <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="fullWidth" sx={{ borderBottom: '0.5px solid', borderColor: 'divider' }}>
        <Tab label={`Аккаунты${total ? ` · ${total}` : ''}`} />
        <Tab label="Рассылка" />
        <Tab label="Sault" />
        <Tab label="Предметы" />
        <Tab label="Казна" />
        <Tab label="Форум" />
        <Tab label="Журнал" />
      </Tabs>

      <Box sx={{ flex: 1, overflowY: 'auto', p: 2 }}>
        {error && <Alert severity="error" sx={{ mb: 1.5, borderRadius: 3 }} onClose={() => setError('')}>{error}</Alert>}

        {tab === 0 && (
          <>
            <TextField
              size="small" fullWidth placeholder="Поиск по нику, имени или почте" value={search} onChange={(e) => setSearch(e.target.value)}
              slotProps={{ input: { startAdornment: <SearchRoundedIcon fontSize="small" sx={{ mr: 1, color: 'text.secondary' }} /> } }}
              sx={{ mb: 1.5 }}
            />
            {loading && users.length === 0 ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={24} /></Box>
            ) : users.length === 0 ? (
              <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>Ничего не найдено.</Typography>
            ) : (
              <Stack spacing={0.5}>
                {users.map((u) => {
                  const banned = u.banned_until && new Date(u.banned_until) > new Date();
                  return (
                    <ButtonBase
                      key={u.user_id} onClick={() => setSelected(u)}
                      sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1, borderRadius: 2, textAlign: 'left', width: '100%', justifyContent: 'flex-start' }}
                    >
                      <FindlyAvatar src={u.avatar_url} name={`${u.first_name || ''} ${u.last_name || ''}`} seed={u.username} size={44} />
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography noWrap sx={{ fontWeight: 600 }}>
                          {u.first_name} {u.last_name}{u.is_verified && <VerifiedBadge badge={u.badge} size={14} />}
                        </Typography>
                        <Typography noWrap sx={{ fontSize: 13, color: 'text.secondary' }}>@{u.username} · {u.email}</Typography>
                      </Box>
                      {u.is_admin && <Chip size="small" label="Разработчик" color="primary" variant="outlined" />}
                      {banned && <Chip size="small" label="Блок" color="error" />}
                    </ButtonBase>
                  );
                })}
                {users.length < total && (
                  <Button onClick={() => load(search, users.length)} disabled={loading} sx={{ alignSelf: 'center' }}>Показать ещё</Button>
                )}
              </Stack>
            )}
          </>
        )}

        {tab === 1 && <AdminBroadcast />}
        {tab === 2 && <AdminSault />}
        {tab === 3 && <AdminItems />}
        {tab === 4 && <AdminTreasury />}
        {tab === 5 && <AdminForum myId={myId} />}

        {tab === 6 && (
          audit === null ? <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={24} /></Box>
            : audit.length === 0 ? <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>Пока пусто.</Typography>
              : (
                <Stack spacing={1.25} divider={<Divider />}>
                  {audit.map((e, i) => (
                    <Box key={i}>
                      <Typography sx={{ fontSize: 14 }}>{auditText(e)}</Typography>
                      <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>{dt(e.created_at)}</Typography>
                    </Box>
                  ))}
                </Stack>
              )
        )}
      </Box>

      {selected && (
        <UserDetail
          key={selected.user_id} user={selected} onClose={() => setSelected(null)}
          onChanged={() => { load(search, 0); setAudit(null); }}
        />
      )}
    </Dialog>
  );
}
