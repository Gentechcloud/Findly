import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Box,
  AppBar,
  Toolbar,
  Typography,
  IconButton,
  Paper,
  BottomNavigation,
  BottomNavigationAction,
  useMediaQuery,
  Tooltip,
  Snackbar,
  Alert,
  Fade,
  Dialog,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import NotificationsRoundedIcon from '@mui/icons-material/NotificationsRounded';
import NotificationsNoneRoundedIcon from '@mui/icons-material/NotificationsNoneRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import CampaignRoundedIcon from '@mui/icons-material/CampaignRounded';
import ChatBubbleRoundedIcon from '@mui/icons-material/ChatBubbleRounded';
import ChatBubbleOutlineRoundedIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import GroupRoundedIcon from '@mui/icons-material/GroupRounded';
import PeopleOutlineRoundedIcon from '@mui/icons-material/PeopleOutlineRounded';
import AppsRoundedIcon from '@mui/icons-material/AppsRounded';
import AppsOutlinedIcon from '@mui/icons-material/AppsOutlined';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import { supabase } from './lib/supabaseClient';
import FindlyAvatar from './components/common/FindlyAvatar';
import { IosHeader, IosSearchField, IosTabBar } from './components/ios/IosKit';
import Findline from './features/chats/Findline';
import ChatList from './features/chats/ChatList';
import ChatWindow from './features/chats/ChatWindow';
import FriendsHub from './features/friends/FriendsHub';
import StaffPanel from './features/admin/StaffPanel';
import DeepLinkHandler from './features/links/DeepLinkHandler';
import { PlayerBar, PlayerOverlays } from './features/player/PlayerUI';
import NotificationPrompt from './features/notifications/NotificationPrompt';
import { useMessageNotifications } from './features/notifications/notify';
import MailCenter from './features/friends/MailCenter';
import CreateChatDialog from './features/groups/CreateChatDialog';
import ActivationCodeDialog from './features/admin/ActivationCodeDialog';
import AdminPanel from './features/admin/AdminPanel';
import SettingsTab from './features/settings/SettingsTab';
import IosSettings from './features/settings/IosSettings';
import ProfileTab from './features/profile/ProfileTab';
import ServicesTab from './features/services/ServicesTab';
import NostalgiaDesktop from './features/nostalgia/NostalgiaDesktop';
import WinMobile from './features/nostalgia/WinMobile';
import AccountSwitcher from './features/accounts/AccountSwitcher';
import { VerifyBanner, VerifyEmailDialog } from './features/auth/VerifyEmail';
import { makeTripleTap } from './lib/tripleTap';
import ForumPage from './features/forum/ForumPage';
import { takePendingForumLink } from './lib/appLinks';
import CallsTab from './features/calls/CallsTab';
import FeedPage from './features/feed/FeedPage';
import ThemeGuard from './features/themes/ThemeGuard';
import { TrialBanner } from './features/themes/TryTheme';
import { NAV_META, visibleTabs } from './lib/navTabs';
import { registerBackButton, useBackHandler } from './native';

import Stack from './components/common/Stack';
const CHAT_FIELDS = 'id, type, title, avatar_url, description, slow_mode_seconds, comments_enabled';

function NavRail({ value, onChange, tabs }) {
  const theme = useTheme();
  const skin = theme.appearance.skin;
  const ant = theme.appearance.ant || !!skin;
  const icons = skin?.navIcons || {};
  if (ant) {
    // Ant: широкая боковая панель с подписями и засечками в имени, как в Claude
    return (
      <Stack component="nav" sx={{ width: 232, flexShrink: 0, py: 2.5, px: 1.5, gap: 0.25, borderRight: '1px solid', borderColor: 'divider', bgcolor: (t) => t.m3.surface1 }} data-testid="ant-sidebar">
        <Typography className="ant-serif" sx={{ fontSize: skin ? 15 : 26, px: 1.5, pb: 2, color: 'text.primary' }}>{skin ? skin.brand : 'Findly'}</Typography>
        {tabs.map((id) => {
          const item = NAV_META[id]; const active = value === item.nav;
          return (
            <Stack key={id} direction="row" alignItems="center" spacing={1.5} onClick={() => onChange(item.nav)}
              sx={{ cursor: 'pointer', px: 1.5, py: 1, borderRadius: '10px', color: active ? 'text.primary' : 'text.secondary', bgcolor: active ? 'action.selected' : 'transparent', fontWeight: active ? 600 : 400, '&:hover': { bgcolor: 'action.hover' } }}>
              {icons[id] ? <span style={{ fontSize: 22 }}>{icons[id]}</span> : item.icon}<Typography sx={{ fontSize: 15, fontWeight: 'inherit' }}>{item.label}</Typography>
            </Stack>
          );
        })}
        <Box sx={{ flex: 1 }} />
        <Typography sx={{ fontSize: 11, color: 'text.secondary', px: 1.5, lineHeight: 1.4 }}>{skin ? `Тема: ${skin.name}` : 'Стиль Ant · создан Claude, Anthropic'}</Typography>
      </Stack>
    );
  }
  return (
    <Stack component="nav" sx={{ width: 88, flexShrink: 0, py: 3, gap: 1, alignItems: 'center', borderRight: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
      {tabs.map((id) => {
        const item = NAV_META[id];
        return (
          <Tooltip title={item.label} placement="right" key={id}>
            <Stack
              onClick={() => onChange(item.nav)} alignItems="center" spacing={0.5}
              sx={{
                cursor: 'pointer', px: 2, py: 1, borderRadius: 999,
                bgcolor: value === item.nav ? 'primary.container' : 'transparent',
                color: value === item.nav ? 'primary.onContainer' : 'text.secondary',
                transition: 'background-color .15s ease, transform .15s ease',
                '&:hover': { bgcolor: value === item.nav ? 'primary.container' : 'action.hover' },
                '&:active': { transform: 'scale(0.94)' },
              }}
            >
              {item.icon}
            </Stack>
          </Tooltip>
        );
      })}
    </Stack>
  );
}

export default function MainShell({ session, profile, onLogout, onProfileRefresh, accounts = [], onSwitchAccount, onAddAccount, onLogoutAccount }) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  const theme = useTheme();
  const iosMobile = theme.appearance.ios && !isDesktop;
  const tabs = visibleTabs(theme.appearance.navOrder, theme.appearance.navHidden);
  const skinIcons = theme.appearance.skin?.navIcons || {};
  const navIcon = (id, outline) => (skinIcons[id] ? <span style={{ fontSize: 22, lineHeight: 1 }}>{skinIcons[id]}</span> : outline ? NAV_META[id].outline : NAV_META[id].icon);
  const myId = session.user.id;
  const username = profile?.username || session?.user?.user_metadata?.username || session?.user?.email;
  const fullName = `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim();

  const [nav, setNav] = useState(0);
  useMessageNotifications(session.user.id, profile);
  const [activeChat, setActiveChat] = useState(null);
  const [chatListRefresh, setChatListRefresh] = useState(0);
  const [friendsRefresh, setFriendsRefresh] = useState(0);
  const [snackbar, setSnackbar] = useState('');
  const [mailAnchor, setMailAnchor] = useState(null);
  const [plusAnchor, setPlusAnchor] = useState(null);
  const [hasUnread, setHasUnread] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [createKind, setCreateKind] = useState(null); // null | 'group' | 'channel'
  const [isAdmin, setIsAdmin] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [isStaff, setIsStaff] = useState(false);
  const [staffOpen, setStaffOpen] = useState(false);
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [mailFull, setMailFull] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  // Архив скрыт: открывается тремя быстрыми нажатиями на «Чаты»
  const tap3 = useRef(makeTripleTap(() => setArchiveOpen((v) => !v))).current;
  const tabIndex = tabs.findIndex((id) => NAV_META[id].nav === nav); // -1, если раздел открыт не с панели (например, профиль по аватарке)
  const changeNav = (i) => { if (i === 0) tap3(); setNav(i); };

  const checkAdmin = useCallback(async () => {
    const { data } = await supabase.rpc('is_admin');
    setIsAdmin(data === true);
    const { data: st } = await supabase.rpc('is_staff');
    setIsStaff(st === true);
  }, []);
  useEffect(() => { checkAdmin(); }, [checkAdmin, myId]);

  // «Был в сети»: пока приложение открыто, отмечаемся раз в минуту
  useEffect(() => {
    const ping = () => { if (document.visibilityState === 'visible') supabase.rpc('touch_presence'); };
    ping();
    const timer = setInterval(ping, 60000);
    document.addEventListener('visibilitychange', ping);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', ping); };
  }, [myId]);

  useBackHandler(searchOpen, () => setSearchOpen(false));

  // ---------- индикатор непрочитанного (Mail) ----------
  const checkUnread = useCallback(async () => {
    const head = { count: 'exact', head: true };
    const [a, b, c, d] = await Promise.all([
      supabase.from('friend_requests').select('id', head).eq('to_user', myId).eq('status', 'pending').eq('seen_by_recipient', false),
      supabase.from('friend_requests').select('id', head).eq('from_user', myId).eq('seen_by_sender', false).neq('status', 'pending'),
      supabase.from('notifications').select('id', head).eq('user_id', myId).eq('seen', false),
      supabase.from('chat_invites').select('id', head).eq('to_user', myId).eq('status', 'pending'),
    ]);
    setHasUnread(((a.count || 0) + (b.count || 0) + (c.count || 0) + (d.count || 0)) > 0);
  }, [myId]);

  useEffect(() => { checkUnread(); }, [checkUnread]);

  // Заявки, приглашения и уведомления приходят «вживую»
  useEffect(() => {
    const channel = supabase
      .channel(`mail:${myId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friend_requests' }, () => { checkUnread(); setFriendsRefresh((k) => k + 1); setChatListRefresh((k) => k + 1); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_invites' }, () => checkUnread())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => checkUnread())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [myId, checkUnread]);

  // ---------- открытие чатов ----------
  const [forumOpen, setForumOpen] = useState(false);
  const [forumTarget, setForumTarget] = useState(null);
  useEffect(() => {
    const h = (e) => { setForumTarget(e.detail || null); setForumOpen(true); };
    window.addEventListener('findly:open-forum', h);
    return () => window.removeEventListener('findly:open-forum', h);
  }, []);
  // Пришли по ссылке /forum/thread/17 (из браузера или приложения) — после входа открываем нужное место форума
  useEffect(() => {
    const consume = () => {
      const pending = takePendingForumLink();
      if (!pending) return;
      supabase.rpc('forum_resolve', { p_kind: pending.kind, p_num: pending.num }).then(({ data }) => {
        const r = Array.isArray(data) ? data[0] : data;
        if (r) window.dispatchEvent(new CustomEvent('findly:open-forum', { detail: { topicId: r.topic_id, threadId: r.thread_id, postId: r.post_id } }));
      });
    };
    consume();
    window.addEventListener('findly:pending-forum', consume);
    return () => window.removeEventListener('findly:pending-forum', consume);
  }, []);
  const openChat = useCallback((chat) => { setActiveChat(chat); setNav(0); }, []);

  async function openChatById(chatId) {
    const { data: c } = await supabase.from('chats').select(CHAT_FIELDS).eq('id', chatId).maybeSingle();
    if (!c) return;
    if (c.type !== 'direct') { openChat(c); return; }
    const { data: participant } = await supabase
      .from('chat_participants').select('user_id').eq('chat_id', chatId).neq('user_id', myId).maybeSingle();
    let other = null;
    if (participant?.user_id) {
      const { data: prof } = await supabase
        .from('profiles').select('id, username, first_name, last_name, avatar_url, is_verified, badge, restrict_voice, restrict_media')
        .eq('id', participant.user_id).maybeSingle();
      other = prof;
    }
    openChat({ id: chatId, type: 'direct', profile: other });
  }
  // Время в приложении: раз в минуту, пока оно открыто и на экране; 30 минут за сутки дают Soult по званию
  useEffect(() => {
    const beat = () => { if (!document.hidden) supabase.rpc('activity_heartbeat', { p_seconds: 60 }); };
    const t = setInterval(beat, 60000);
    return () => clearInterval(t);
  }, []);

  // Нажатие на уведомление (Android) открывает нужный чат
  const openByIdRef = useRef(null);
  openByIdRef.current = openChatById;
  useEffect(() => {
    const h = (e) => openByIdRef.current?.(e.detail?.chatId);
    window.addEventListener('findly:open-chat', h);
    return () => window.removeEventListener('findly:open-chat', h);
  }, []);

  function openChatFromFindline(chatId, otherProfile) {
    if (otherProfile) openChat({ id: chatId, type: 'direct', profile: otherProfile });
    else openChatById(chatId);
  }

  const bumpChats = () => setChatListRefresh((k) => k + 1);
  const friendsChanged = () => { checkUnread(); bumpChats(); setFriendsRefresh((k) => k + 1); };

  // ---------- кнопка «Назад» (Android) ----------
  const backState = useRef({});
  backState.current = { activeChat, nav };
  useEffect(() => registerBackButton(() => {
    const s = backState.current;
    if (s.activeChat) { setActiveChat(null); return true; }
    if (s.nav !== 0) { setNav(0); return true; }
    return false;
  }), []);

  // ---------- общие элементы ----------
  const openMail = (e) => { setMailAnchor(e.currentTarget); setHasUnread(false); };

  const bell = (size) => (
    <IconButton onClick={openMail} aria-label="Mail">
      <Box sx={{ position: 'relative', display: 'flex' }}>
        {iosMobile ? <NotificationsNoneRoundedIcon sx={{ fontSize: size, color: 'primary.main' }} /> : <NotificationsRoundedIcon sx={{ fontSize: size }} />}
        {hasUnread && <Box sx={{ position: 'absolute', top: -1, right: -1, width: 9, height: 9, borderRadius: '50%', bgcolor: 'error.main', border: '1.5px solid', borderColor: 'background.paper' }} />}
      </Box>
    </IconButton>
  );
  const plusButton = (
    <IconButton onClick={(e) => setPlusAnchor(e.currentTarget)} aria-label="Создать">
      <AddRoundedIcon sx={{ color: iosMobile ? 'primary.main' : undefined }} />
    </IconButton>
  );

  const chatListEl = (
    <ChatList
      myId={myId} activeChatId={activeChat?.id} onOpenChat={openChat} refreshKey={chatListRefresh} ios={iosMobile}
      archive={archiveOpen} onArchiveBack={() => setArchiveOpen(false)} myProfile={profile}
      onChatRemoved={(id) => setActiveChat((cur) => (cur?.id === id ? null : cur))}
    />
  );
  const chatWindowEl = activeChat && (
    <ChatWindow
      key={activeChat.id} chat={activeChat} myId={myId} isDesktop={isDesktop}
      onBack={() => setActiveChat(null)} onChatsChanged={bumpChats}
      onLeft={() => { setActiveChat(null); bumpChats(); }}
    />
  );
  const friendsEl = (
    <FriendsHub
      myId={myId} profile={profile} onProfileRefresh={onProfileRefresh} onOpenChat={openChat} refreshKey={friendsRefresh}
      ios={iosMobile} onError={setSnackbar} onFriendsChanged={friendsChanged}
    />
  );
  const profileEl = (
    <ProfileTab profile={profile} username={username} onProfileRefresh={onProfileRefresh} myId={myId} isAdmin={isAdmin} />
  );

  const verifyBanner = <VerifyBanner profile={profile} onMore={() => setMailFull(true)} />;

  const forumInShell = !(theme.appearance.nostalgia && isDesktop);
  const dialogs = (
    <>
      <ThemeGuard />
      <TrialBanner />
      {forumInShell && <ForumPage open={forumOpen} onClose={() => setForumOpen(false)} myId={myId} openTarget={forumTarget} onTargetHandled={() => setForumTarget(null)} />}
      <MailCenter
        myId={myId} anchorEl={mailAnchor} onClose={() => setMailAnchor(null)} onFriendsChanged={friendsChanged}
        profile={profile} onVerify={() => setVerifyOpen(true)} fullOpen={mailFull} onFullClose={() => setMailFull(false)}
      />
      <VerifyEmailDialog open={verifyOpen} onClose={() => setVerifyOpen(false)} email={session.user.email} onVerified={onProfileRefresh} />
      <AccountSwitcher
        open={accountsOpen} onClose={() => setAccountsOpen(false)} accounts={accounts} currentId={myId}
        onSwitch={onSwitchAccount} onAdd={onAddAccount} onLogoutAccount={onLogoutAccount}
      />

      <Menu anchorEl={plusAnchor} open={!!plusAnchor} onClose={() => setPlusAnchor(null)}>
        <MenuItem onClick={() => { setPlusAnchor(null); setCreateKind('group'); }}>
          <ListItemIcon><GroupsRoundedIcon fontSize="small" /></ListItemIcon>
          <ListItemText>Создать группу</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => { setPlusAnchor(null); setCreateKind('channel'); }}>
          <ListItemIcon><CampaignRoundedIcon fontSize="small" /></ListItemIcon>
          <ListItemText>Создать канал</ListItemText>
        </MenuItem>
      </Menu>

      <CreateChatDialog
        open={!!createKind} kind={createKind || 'group'} onClose={() => setCreateKind(null)} myId={myId}
        onCreated={(chatId) => { bumpChats(); openChatById(chatId); }}
      />

      <Dialog fullScreen open={searchOpen} onClose={() => setSearchOpen(false)}>
        <Stack direction="row" alignItems="center" spacing={1} sx={{ p: 1.5, pt: 'calc(env(safe-area-inset-top, 0px) + 12px)', borderBottom: '0.5px solid', borderColor: 'divider' }}>
          <IconButton onClick={() => setSearchOpen(false)}><ArrowBackRoundedIcon /></IconButton>
          <Box sx={{ flex: 1 }}>
            <Findline
              myId={myId} autoFocus fullArea onError={setSnackbar} onFriendsChanged={friendsChanged}
              onOpenChat={(chatId, p) => { openChatFromFindline(chatId, p); setSearchOpen(false); }}
            />
          </Box>
        </Stack>
      </Dialog>

      <ActivationCodeDialog open={codeOpen} onClose={() => setCodeOpen(false)} isAdmin={isAdmin} onActivated={checkAdmin} />
      {isAdmin && <AdminPanel open={adminOpen} onClose={() => setAdminOpen(false)} myId={myId} />}
      {isStaff && !isAdmin && <StaffPanel open={staffOpen} onClose={() => setStaffOpen(false)} myId={myId} />}

      <Snackbar open={!!snackbar} autoHideDuration={5000} onClose={() => setSnackbar('')} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity="error" onClose={() => setSnackbar('')} sx={{ borderRadius: 4 }}>{snackbar}</Alert>
      </Snackbar>
    </>
  );

  const settingsEl = (
    <SettingsTab
      onLogout={onLogout} myId={myId} profile={profile} email={session.user.email} onOpenAccounts={() => setAccountsOpen(true)} accountCount={accounts.length}
      onProfileRefresh={onProfileRefresh} onOpenSearch={() => setSearchOpen(true)}
      isAdmin={isAdmin} isStaff={isStaff} onOpenStaff={() => setStaffOpen(true)} onOpenCode={() => setCodeOpen(true)} onOpenAdmin={() => setAdminOpen(true)}
    />
  );

  // ======================= Nostalgia на ПК: рабочий стол форума Frutiger Aero с мини-окнами =======================
  if (theme.appearance.nostalgia && isDesktop) {
    return (
      <>
        <NostalgiaDesktop
          nav={nav} setNav={setNav} myId={myId} userId={myId} profile={profile} username={username} fullName={fullName} onLogout={onLogout}
          onOpenAccounts={() => setAccountsOpen(true)} walletName={fullName}
          chatListEl={chatListEl} friendsEl={friendsEl} settingsEl={settingsEl} profileEl={profileEl}
          findlineEl={<Findline myId={myId} onOpenChat={openChatFromFindline} onFriendsChanged={friendsChanged} onError={setSnackbar} />}
          plusEl={<Tooltip title="Создать группу или канал">{plusButton}</Tooltip>}
          activeChat={activeChat} onActiveHandled={() => setActiveChat(null)} onChatsChanged={bumpChats}
          onChatsTitleTap={tap3} onVerify={() => setVerifyOpen(true)} topEl={verifyBanner}
        />
        {dialogs}
        <DeepLinkHandler onOpenChatById={openChatById} onChatsChanged={bumpChats} />
        <NotificationPrompt myId={myId} profile={profile} />
      </>
    );
  }

  // ======================= Nostalgia на телефоне: стиль Windows Mobile =======================
  if (theme.appearance.nostalgia && !isDesktop) {
    return (
      <>
        <WinMobile
          nav={nav} setNav={setNav} onChatsTitleTap={tap3} chatOpen={nav === 0 && !!activeChat} chatEl={chatWindowEl}
          sections={{
            0: chatListEl,
            1: friendsEl,
            2: <ServicesTab compact userId={myId} />,
            5: <CallsTab myId={myId} />,
            6: <FeedPage myId={myId} />,
            3: <IosSettings
              profile={profile} username={username} email={session.user.email} myId={myId}
              onProfileRefresh={onProfileRefresh} onLogout={onLogout} onOpenAccounts={() => setAccountsOpen(true)} accountCount={accounts.length}
              onOpenSearch={() => setSearchOpen(true)} onOpenProfile={() => setNav(4)}
              isAdmin={isAdmin} isStaff={isStaff} onOpenStaff={() => setStaffOpen(true)} onOpenCode={() => setCodeOpen(true)} onOpenAdmin={() => setAdminOpen(true)}
            />,
            4: <Box sx={{ p: 2 }}>{profileEl}</Box>,
          }}
          profile={profile} fullName={fullName} hasUnread={hasUnread} onOpenMail={() => setMailFull(true)}
          onOpenAccounts={() => setAccountsOpen(true)} accountCount={accounts.length} archiveOpen={archiveOpen} onToggleArchive={() => setArchiveOpen(false)} userId={myId}
        >
          {verifyBanner}
        </WinMobile>
        {dialogs}
        <DeepLinkHandler onOpenChatById={openChatById} onChatsChanged={bumpChats} />
        <NotificationPrompt myId={myId} profile={profile} />
      </>
    );
  }

  // ======================= iOS-раскладка (телефон) =======================
  if (iosMobile) {
    const chatOpen = nav === 0 && !!activeChat;
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', height: '100dvh', minWidth: 0, bgcolor: 'background.default', background: (t) => t.m3.glass?.backdrop, backgroundAttachment: 'fixed' }}>
        <Box sx={{ pt: 'env(safe-area-inset-top, 0px)', flexShrink: 0 }}><PlayerBar /></Box>
        {verifyBanner}
        <PlayerOverlays />
        {chatOpen ? chatWindowEl : (
          <>
            <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
              {nav === 0 && (
                <>
                  <IosHeader title="Чаты" right={<>{plusButton}{bell(26)}</>} />
                  <Box sx={{ flex: 1, overflowY: 'auto' }}>
                    <IosSearchField placeholder="Поиск" onClick={() => setSearchOpen(true)} />
                    {chatListEl}
                  </Box>
                </>
              )}
              {nav === 1 && (
                <>
                  <IosHeader title="Друзья" right={bell(26)} />
                  <Box sx={{ flex: 1, overflowY: 'auto' }}>
                    <IosSearchField placeholder="Найти по @нику" onClick={() => setSearchOpen(true)} />
                    {friendsEl}
                  </Box>
                </>
              )}
              {nav === 2 && (
                <>
                  <IosHeader title="Сервисы" right={bell(26)} />
                  <Box sx={{ flex: 1, overflowY: 'auto' }}><ServicesTab compact userId={myId} /></Box>
                </>
              )}
              {nav === 3 && (
                <IosSettings
                  profile={profile} username={username} email={session.user.email} myId={myId}
                  onProfileRefresh={onProfileRefresh} onLogout={onLogout} onOpenAccounts={() => setAccountsOpen(true)} accountCount={accounts.length}
                  onOpenSearch={() => setSearchOpen(true)} onOpenProfile={() => setNav(4)}
                  isAdmin={isAdmin} isStaff={isStaff} onOpenStaff={() => setStaffOpen(true)} onOpenCode={() => setCodeOpen(true)} onOpenAdmin={() => setAdminOpen(true)}
                />
              )}
              {nav === 6 && (
                <>
                  <IosHeader title="Лента" right={bell(26)} />
                  <Box sx={{ flex: 1, minHeight: 0, display: 'flex' }}><FeedPage myId={myId} /></Box>
                </>
              )}
              {nav === 5 && (
                <>
                  <IosHeader title="Звонки" right={bell(26)} />
                  <Box sx={{ flex: 1, overflowY: 'auto' }}><CallsTab myId={myId} /></Box>
                </>
              )}
              {nav === 4 && (
                <>
                  <IosHeader title="Профиль" />
                  <Box sx={{ flex: 1, overflowY: 'auto', p: 2, bgcolor: (t) => t.m3.groupedBg }}>{profileEl}</Box>
                </>
              )}
            </Box>
            <IosTabBar items={tabs.map((id) => ({ label: NAV_META[id].label, icon: navIcon(id, true), activeIcon: navIcon(id, false), ...(id === 'chats' && hasUnread ? { dot: true } : {}) }))} value={tabIndex} onChange={(i) => changeNav(NAV_META[tabs[i]].nav)} />
          </>
        )}
        {dialogs}
        <DeepLinkHandler onOpenChatById={openChatById} onChatsChanged={bumpChats} />
        <NotificationPrompt myId={myId} profile={profile} />
      </Box>
    );
  }

  // ======================= ПК и Material-раскладка =======================
  const hideBottomNav = !isDesktop && nav === 0 && !!activeChat;

  return (
    <Box sx={{ display: 'flex', height: '100dvh', bgcolor: 'background.default' }}>
      {isDesktop && <NavRail value={nav} onChange={changeNav} tabs={tabs} />}

      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {verifyBanner}
        <PlayerBar />
        <PlayerOverlays />
        {!(hideBottomNav) && (
          <AppBar position="static" elevation={0} sx={{ pt: isDesktop ? 0 : 'env(safe-area-inset-top, 0px)' }}>
            <Toolbar sx={{ gap: 1.5 }}>
              {isDesktop ? (
                <>
                  <Typography sx={{ fontFamily: theme.typography.fontFamily, fontWeight: 700, fontSize: 20, mr: 1 }}>Findly</Typography>
                  <Findline myId={myId} onOpenChat={openChatFromFindline} onFriendsChanged={friendsChanged} onError={setSnackbar} />
                  <Box sx={{ flex: 1 }} />
                  <Tooltip title="Создать группу или канал">{plusButton}</Tooltip>
                  <Tooltip title="Mail — центр уведомлений">{bell(24)}</Tooltip>
                  <FindlyAvatar src={profile?.avatar_url} name={fullName} seed={username} size={36} sx={{ ml: 0.5, cursor: 'pointer' }} onClick={() => setNav(4)} />
                </>
              ) : (
                <>
                  <Typography sx={{ fontFamily: theme.typography.fontFamily, fontWeight: 700, fontSize: 18 }}>Findly</Typography>
                  <Box sx={{ flex: 1 }} />
                  <Tooltip title="Findline — поиск"><IconButton onClick={() => setSearchOpen(true)}><SearchRoundedIcon /></IconButton></Tooltip>
                  <Tooltip title="Создать группу или канал">{plusButton}</Tooltip>
                  <Tooltip title="Mail — центр уведомлений">{bell(24)}</Tooltip>
                  <FindlyAvatar src={profile?.avatar_url} name={fullName} seed={username} size={32} sx={{ ml: 0.5, cursor: 'pointer' }} onClick={() => setNav(4)} />
                </>
              )}
            </Toolbar>
          </AppBar>
        )}

        <Fade in key={nav} timeout={280}>
          <Box sx={{ flex: 1, display: 'flex', minHeight: 0, minWidth: 0, maxWidth: '100%', ...(nav === 0 ? {} : { overflowX: 'hidden', overflowY: 'auto' }) }}>
            {nav === 0 && (
              <>
                {(isDesktop || !activeChat) && (
                  <Box sx={{ width: isDesktop ? 360 : '100%', flexShrink: 0, borderRight: isDesktop ? '1px solid' : 'none', borderColor: 'divider', overflowY: 'auto' }}>
                    {chatListEl}
                  </Box>
                )}
                {(isDesktop || activeChat) && (
                  activeChat ? chatWindowEl : (
                    <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Typography variant="bodyMedium" color="text.secondary">Выберите чат слева или найдите пользователя через Findline</Typography>
                    </Box>
                  )
                )}
              </>
            )}
            {nav === 1 && <Box sx={{ flex: 1, minWidth: 0, maxWidth: '100%', p: { xs: 1.5, sm: 2, md: 4 }, pb: isDesktop ? 4 : 2 }}>{friendsEl}</Box>}
            {nav === 2 && <Box sx={{ flex: 1, minWidth: 0, maxWidth: '100%', p: { xs: 1.5, sm: 2, md: 4 }, pb: isDesktop ? 4 : 2 }}><ServicesTab userId={myId} /></Box>}
            {nav === 3 && <Box sx={{ flex: 1, minWidth: 0, maxWidth: '100%', p: { xs: 1.5, sm: 2, md: 4 }, pb: isDesktop ? 4 : 2 }}>{settingsEl}</Box>}
            {nav === 6 && <Box sx={{ flex: 1, minWidth: 0, maxWidth: '100%', display: 'flex', minHeight: 0 }}><FeedPage myId={myId} /></Box>}
            {nav === 5 && <Box sx={{ flex: 1, minWidth: 0, maxWidth: '100%', p: { xs: 0.5, md: 4 } }}><CallsTab myId={myId} /></Box>}
            {nav === 4 && (
              <Box sx={{ flex: 1, minWidth: 0, maxWidth: '100%', p: { xs: 1.5, sm: 2, md: 4 }, pb: isDesktop ? 4 : 2, display: 'flex', alignItems: 'flex-start', justifyContent: 'center' }}>
                {profileEl}
              </Box>
            )}
          </Box>
        </Fade>

        {!isDesktop && !hideBottomNav && (
          // M3 Navigation bar: плоская панель, у активного пункта — «таблетка» под значком
          <Paper
            elevation={0} square
            sx={{ bgcolor: (t) => t.m3.surface2, pb: 'env(safe-area-inset-bottom, 0px)', borderTop: '1px solid', borderColor: 'divider', flexShrink: 0 }}
          >
            <BottomNavigation
              value={tabIndex} onChange={(e, v) => changeNav(NAV_META[tabs[v]].nav)} showLabels
              sx={{
                height: 72, bgcolor: 'transparent', alignItems: 'flex-start', pt: 1.25,
                '& .MuiBottomNavigationAction-root': { minWidth: 0, maxWidth: 'none', pt: 0, color: 'text.secondary', gap: 0.5 },
                '& .MuiBottomNavigationAction-label': { fontSize: 12, fontWeight: 500, opacity: 1, mt: 0.25 },
                '& .MuiSvgIcon-root': { boxSizing: 'content-box', fontSize: 24, px: '20px', py: '4px', borderRadius: '16px', transition: 'background-color .2s ease' },
                '& .Mui-selected': { color: 'text.primary' },
                '& .Mui-selected .MuiBottomNavigationAction-label': { fontWeight: 700 },
                '& .Mui-selected .MuiSvgIcon-root': { bgcolor: 'primary.container', color: 'primary.onContainer' },
              }}
            >
              {tabs.map((id) => <BottomNavigationAction key={id} label={NAV_META[id].label} icon={navIcon(id, false)} />)}
            </BottomNavigation>
          </Paper>
        )}
      </Box>

      {dialogs}
      <DeepLinkHandler onOpenChatById={openChatById} onChatsChanged={bumpChats} />
        <NotificationPrompt myId={myId} profile={profile} />
    </Box>
  );
}
