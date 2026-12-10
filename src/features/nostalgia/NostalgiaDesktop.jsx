import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Box, Typography, ButtonBase, IconButton, Tooltip } from '@mui/material';
import { useTheme, createTheme, ThemeProvider } from '@mui/material/styles';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import MinimizeRoundedIcon from '@mui/icons-material/MinimizeRounded';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import ForumRoundedIcon from '@mui/icons-material/ForumRounded';
import PeopleAltRoundedIcon from '@mui/icons-material/PeopleAltRounded';
import AppsRoundedIcon from '@mui/icons-material/AppsRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import ChatBubbleRoundedIcon from '@mui/icons-material/ChatBubbleRounded';
import MailRoundedIcon from '@mui/icons-material/MailRounded';
import LibraryMusicRoundedIcon from '@mui/icons-material/LibraryMusicRounded';
import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import RssFeedRoundedIcon from '@mui/icons-material/RssFeedRounded';
import StorefrontRoundedIcon from '@mui/icons-material/StorefrontRounded';
import DesktopWindowsRoundedIcon from '@mui/icons-material/DesktopWindowsRounded';
import SwapHorizRoundedIcon from '@mui/icons-material/SwapHorizRounded';
import FindlyAvatar from '../../components/common/FindlyAvatar';
import ChatWindow from '../chats/ChatWindow';
import { PlayerBar, PlayerOverlays } from '../player/PlayerUI';
import { nostalgiaWallpaper } from '../../theme/nostalgiaTokens';
import { MailInbox } from '../friends/MailCenter';
import WalletDialog from '../wallet/WalletDialog';
import MyMusicDialog from '../music/MyMusicDialog';
import MarketDialog from '../market/MarketDialog';
import RssPanel from '../rss/RssPanel';
import ServicesTab from '../services/ServicesTab';

// Оформление окон и шапки под виды обоев
const LOOKS = {
  aqua: {
    banner: 'linear-gradient(180deg, #d9f3ff 0%, #6cc8f6 46%, #1c9be0 50%, #5fc2f3 100%)', bannerText: '#04365f',
    titleBar: 'linear-gradient(180deg,#e2f6ff 0%,#8ad3f8 46%,#2aa2e6 50%,#8fd8fb 100%)', titleText: '#06365F', titleShadow: '0 1px 0 rgba(255,255,255,0.8)',
    frame: '#58b4ea', frameBorder: '#1f86c8', radius: '10px 10px 4px 4px', close: 'linear-gradient(180deg,#ffb4a8,#e5432e 55%,#c42a16)', btn: 'linear-gradient(180deg,#ffffff,#bfe6fb 50%,#8fd0f5)',
    navActive: 'linear-gradient(180deg,#ffffff,#b9e5fb)', navText: '#06365F',
  },
  aero: {
    banner: 'linear-gradient(180deg, rgba(255,255,255,0.7) 0%, rgba(150,220,240,0.55) 48%, rgba(70,170,215,0.6) 52%, rgba(160,235,245,0.7) 100%)', bannerText: '#05324f',
    titleBar: 'linear-gradient(180deg, rgba(255,255,255,0.8) 0%, rgba(190,232,248,0.55) 48%, rgba(120,205,238,0.5) 52%, rgba(200,242,252,0.7) 100%)', titleText: '#052b45', titleShadow: '0 0 8px #fff, 0 0 3px #fff',
    frame: 'rgba(170,225,245,0.62)', frameBorder: 'rgba(255,255,255,0.85)', radius: '8px 8px 3px 3px', close: 'linear-gradient(180deg,#f8b3a4,#d9412b 50%,#a8210f)', btn: 'linear-gradient(180deg,rgba(255,255,255,0.85),rgba(170,220,240,0.6))',
    navActive: 'linear-gradient(180deg,rgba(255,255,255,0.95),rgba(190,235,250,0.8))', navText: '#052b45',
  },
  xp: {
    banner: 'linear-gradient(180deg, #5f9cf2 0%, #2a6fd6 50%, #1f56b8 100%)', bannerText: '#ffffff',
    titleBar: 'linear-gradient(180deg,#3d95ff 0%,#0a64e8 10%,#0553d6 55%,#0a50cf 88%,#003fb8 100%)', titleText: '#ffffff', titleShadow: '1px 1px 0 #0a2a7a',
    frame: '#0553d6', frameBorder: '#0838a8', radius: '8px 8px 0 0', close: 'linear-gradient(180deg,#e9876b,#d5421f 60%,#b92e0f)', btn: 'linear-gradient(180deg,#5b94f0,#2a63d8)',
    navActive: 'linear-gradient(180deg,#fffbe0,#ffe68a)', navText: '#13357a',
  },
};
LOOKS.wm = { ...LOOKS.xp, banner: 'linear-gradient(180deg, #3fae3f 0%, #1c8a1c 50%, #0e6a10 100%)', titleBar: 'linear-gradient(180deg,#58c458,#1c8a1c 55%,#0e6a10)', frame: '#0e6a10', frameBorder: '#084d0b', navText: '#0a3d0c' };

// Окна рабочего стола: положение и размер по умолчанию
const WIN_DEFS = {
  chats: { title: 'Сообщения', icon: <ForumRoundedIcon fontSize="small" />, x: 14, y: 12, w: 340, h: 540, open: true },
  wallet: { title: 'Кошелёк Walt', icon: <AccountBalanceWalletRoundedIcon fontSize="small" />, x: 368, y: 12, w: 430, h: 440, open: true },
  news: { title: 'Новости (RSS)', icon: <RssFeedRoundedIcon fontSize="small" />, x: 812, y: 12, w: 380, h: 440, open: true },
  music: { title: 'Музыка', icon: <LibraryMusicRoundedIcon fontSize="small" />, x: 368, y: 466, w: 430, h: 310, open: true },
  mail: { title: 'Mail', icon: <MailRoundedIcon fontSize="small" />, x: 812, y: 466, w: 380, h: 310, open: true },
  services: { title: 'Сервисы', icon: <AppsRoundedIcon fontSize="small" />, x: 60, y: 60, w: 460, h: 340, open: false },
  friends: { title: 'Друзья', icon: <PeopleAltRoundedIcon fontSize="small" />, x: 100, y: 80, w: 460, h: 520, open: false },
  market: { title: 'Торговая площадка', icon: <StorefrontRoundedIcon fontSize="small" />, x: 120, y: 40, w: 820, h: 600, open: false },
};
const LAYOUT_KEY = 'findly-nost-layout';
const TITLE_H = 30;

function loadLayout() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) || '{}'); } catch { /* ignore */ }
  return Object.fromEntries(Object.entries(WIN_DEFS).map(([id, d]) => [id, { x: d.x, y: d.y, open: d.open, min: false, z: 1, ...(saved[id] || {}) }]));
}

const chatTitle = (c) => (c.type === 'saved' ? 'Избранное' : c.title || [c.profile?.first_name, c.profile?.last_name].filter(Boolean).join(' ') || (c.profile?.username ? `@${c.profile.username}` : 'Чат'));

// Диалоги внутри окна: «Музыка», «Mail», «Кошелёк», «Торговая площадка» рисуются прямо в окне, а не поверх всего экрана
function Embed({ children }) {
  const outer = useTheme();
  const [el, setEl] = useState(null);
  const theme = useMemo(() => createTheme(outer, {
    components: {
      MuiDialog: {
        defaultProps: { container: el, hideBackdrop: true, disableEnforceFocus: true, disableScrollLock: true },
        styleOverrides: { root: { position: 'absolute !important' }, paper: { margin: '0 !important', width: '100% !important', height: '100% !important', maxWidth: '100% !important', maxHeight: '100% !important', borderRadius: '0 !important', boxShadow: 'none !important' } },
      },
    },
  }), [outer, el]);
  return (
    <Box ref={setEl} sx={{ position: 'relative', flex: 1, minHeight: 0, overflow: 'hidden' }}>
      <ThemeProvider theme={theme}>{el && children}</ThemeProvider>
    </Box>
  );
}

// Окно: тянется за заголовок, меняет размер за угол, сворачивается в полоску заголовка, закрывается
function Win({ id, title, icon, look, pos, size, z, min, focused, onFocus, onMove, onClose, onMin, onTitleTap, children, testId }) {
  const drag = useRef(null);
  const onDown = (e) => {
    if (e.target.closest('[data-winbtn]')) return;
    drag.current = { sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onMoveEv = (e) => {
    const d = drag.current; if (!d) return;
    onMove({ x: Math.max(-size.w + 90, d.ox + e.clientX - d.sx), y: Math.max(0, d.oy + e.clientY - d.sy) });
  };
  const onUp = () => { drag.current = null; };
  const ctl = (icn, label, onClick, bg) => (
    <Box component="button" type="button" data-winbtn aria-label={label} onClick={onClick}
      sx={{ width: 24, height: 22, p: 0, border: '1px solid rgba(0,0,0,0.45)', borderRadius: '4px', background: bg, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.6)', '& svg': { fontSize: 15 }, '&:hover': { filter: 'brightness(1.15)' } }}>
      {icn}
    </Box>
  );
  return (
    <Box
      onPointerDown={onFocus} data-testid={testId || 'window'} data-win={id} role="dialog" aria-label={title}
      style={min ? { height: TITLE_H + 6 } : undefined}
      sx={{
        position: 'absolute', left: pos.x, top: pos.y, width: size.w, height: size.h, minWidth: 260, minHeight: min ? 0 : 200, maxWidth: '100%', zIndex: z,
        display: 'flex', flexDirection: 'column', resize: min ? 'none' : 'both', overflow: 'hidden',
        borderRadius: look.radius, border: `1px solid ${look.frameBorder}`, background: look.frame, p: '0 4px 4px',
        boxShadow: focused ? '0 12px 40px rgba(0,30,80,0.55)' : '0 6px 20px rgba(0,30,80,0.35)', backdropFilter: 'blur(8px)', opacity: focused ? 1 : 0.95,
      }}
    >
      <Box
        onPointerDown={onDown} onPointerMove={onMoveEv} onPointerUp={onUp} onClick={onTitleTap} onDoubleClick={onMin}
        sx={{ display: 'flex', alignItems: 'center', gap: 0.75, height: TITLE_H, mx: '-4px', px: 1, background: look.titleBar, cursor: 'move', userSelect: 'none', touchAction: 'none', flexShrink: 0, color: look.titleText }}
      >
        {icon}
        <Typography noWrap sx={{ flex: 1, fontSize: 13, fontWeight: 700, color: look.titleText, textShadow: look.titleShadow }}>{title}</Typography>
        {ctl(<MinimizeRoundedIcon />, 'Свернуть', onMin, look.btn)}
        {ctl(<CloseRoundedIcon />, 'Закрыть', onClose, look.close)}
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, display: min ? 'none' : 'flex', flexDirection: 'column', overflow: 'hidden', bgcolor: (t) => (t.palette.mode === 'dark' ? '#0B2238' : '#F3FAFF'), border: '1px solid rgba(0,0,0,0.25)' }}>
        {children}
      </Box>
    </Box>
  );
}

// Рабочий стол форума Frutiger Aero: мини-окна «Сообщения», «Музыка», «Mail», «Кошелёк», «Новости»; чаты открываются отдельными окнами
export default function NostalgiaDesktop({
  nav, setNav, myId, profile, username, fullName, onLogout, onOpenAccounts,
  chatListEl, friendsEl, settingsEl, profileEl, findlineEl, plusEl, bellUnread,
  activeChat, onActiveHandled, onChatsChanged, onChatsTitleTap, onVerify, userId, walletName, topEl,
}) {
  const theme = useTheme();
  const wall = theme.appearance.nostalgiaWallpaper || 'aqua';
  const look = LOOKS[wall] || LOOKS.aqua;
  const [layout, setLayout] = useState(loadLayout);
  const [chatWins, setChatWins] = useState([]); // { id, chat, title, pos, min }
  const [focusId, setFocusId] = useState(null);
  const zRef = useRef(10);
  const deskRef = useRef(null);

  useEffect(() => { try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout)); } catch { /* ignore */ } }, [layout]);

  const bump = () => { zRef.current += 1; return zRef.current; };
  const patch = (id, p) => setLayout((l) => ({ ...l, [id]: { ...l[id], ...p } }));
  const focus = (id) => { setFocusId(id); const z = bump(); if (id.startsWith('chat:')) setChatWins((ws) => ws.map((w) => (w.id === id ? { ...w, z } : w))); else patch(id, { z }); };
  const openWin = (id) => { setFocusId(id); patch(id, { open: true, min: false, z: bump() }); };
  const toggleWin = (id) => { if (layout[id].open) patch(id, { open: false }); else openWin(id); };
  const resetLayout = () => { try { localStorage.removeItem(LAYOUT_KEY); } catch { /* ignore */ } setLayout(loadLayout()); setChatWins([]); };

  const openChatWin = useCallback((chat) => {
    const id = `chat:${chat.id}`;
    const z = bump(); setFocusId(id);
    setChatWins((ws) => {
      if (ws.some((w) => w.id === id)) return ws.map((w) => (w.id === id ? { ...w, chat: { ...w.chat, ...chat }, z, min: false } : w));
      const n = ws.length;
      return [...ws.slice(-5), { id, chat, title: chatTitle(chat), pos: { x: 420 + (n % 6) * 34, y: 40 + (n % 6) * 30 }, z, min: false }];
    });
  }, []);
  useEffect(() => { if (activeChat) { openChatWin(activeChat); onActiveHandled?.(); } }, [activeChat, openChatWin, onActiveHandled]);

  const closeChat = (id) => setChatWins((ws) => ws.filter((w) => w.id !== id));
  const patchChat = (id, p) => setChatWins((ws) => ws.map((w) => (w.id === id ? { ...w, ...p } : w)));

  const wins = {
    chats: chatListEl,
    wallet: <Embed><WalletDialog open onClose={() => patch('wallet', { open: false })} name={walletName} /></Embed>,
    news: <RssPanel userId={userId} />,
    music: <Embed><MyMusicDialog open onClose={() => patch('music', { open: false })} /></Embed>,
    mail: <Embed><MailInbox open onClose={() => patch('mail', { open: false })} myId={myId} profile={profile} onVerify={onVerify} /></Embed>,
    services: <Box sx={{ overflowY: 'auto', p: 1.5 }}><ServicesTab compact userId={userId} onOpen={(sid) => openWin(sid)} /></Box>,
    friends: <Box sx={{ overflowY: 'auto', flex: 1 }}>{friendsEl}</Box>,
    market: <Embed><MarketDialog open onClose={() => patch('market', { open: false })} /></Embed>,
  };
  const sizeOf = (id) => ({ w: WIN_DEFS[id].w, h: WIN_DEFS[id].h });

  const page = nav === 3 ? settingsEl : nav === 4 ? profileEl : null;
  const board = (title, body) => (
    <Box sx={{ maxWidth: 900, mx: 'auto', m: 2, borderRadius: '8px', overflow: 'hidden', border: `1px solid ${look.frameBorder}`, boxShadow: '0 4px 16px rgba(0,50,110,0.35)', bgcolor: (t) => t.m3.glass.card, backdropFilter: 'blur(10px)' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', px: 1.5, height: 30, background: look.titleBar }}>
        <Typography sx={{ fontSize: 13, fontWeight: 700, color: look.titleText, textShadow: look.titleShadow }}>Findly › {title}</Typography>
      </Box>
      <Box sx={{ p: 2 }}>{body}</Box>
    </Box>
  );

  return (
    <Box sx={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: nostalgiaWallpaper(wall), backgroundSize: 'cover', backgroundPosition: 'center', overflow: 'hidden', fontFamily: theme.typography.fontFamily }} data-testid="nostalgia-desktop">
      {topEl}
      {/* Шапка форума */}
      <Box sx={{ flexShrink: 0, background: look.banner, borderBottom: `1px solid ${look.frameBorder}`, boxShadow: '0 3px 12px rgba(0,50,110,0.35)', backdropFilter: 'blur(10px)', zIndex: 3 }}>
        <Box sx={{ px: 2, py: 0.5, display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Box sx={{ mr: 1 }}>
            <Typography sx={{ fontSize: 26, fontWeight: 800, letterSpacing: -0.5, lineHeight: 1, color: look.bannerText, textShadow: wall === 'xp' || wall === 'wm' ? '2px 2px 0 #123a8a' : '0 1px 0 rgba(255,255,255,0.9), 0 0 12px rgba(255,255,255,0.6)', fontStyle: 'italic' }}>Findly</Typography>
            <Typography sx={{ fontSize: 10.5, color: look.bannerText, opacity: 0.85 }}>форум · общение как раньше</Typography>
          </Box>
          <Box sx={{ flex: 1 }} />
          {/* Findline: старое квадратное поле поиска в углу */}
          <Box data-testid="findline-corner" sx={{ width: 250, '& .MuiOutlinedInput-root': { borderRadius: 0, bgcolor: '#fff', height: 30, fontSize: 13 }, '& .MuiOutlinedInput-notchedOutline': { borderColor: '#5a8fbf', borderRadius: 0 } }}>
            <Typography sx={{ fontSize: 10.5, fontWeight: 700, color: look.bannerText, lineHeight: 1.1 }}>Findline</Typography>
            {findlineEl}
          </Box>
          {plusEl}
          <ButtonBase onClick={() => setNav(4)} aria-label="Открыть профиль" sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1, py: 0.25, borderRadius: '6px', '&:hover': { bgcolor: 'rgba(255,255,255,0.35)' } }}>
            <FindlyAvatar src={profile?.avatar_url} name={fullName} seed={username} size={28} />
            <Typography noWrap sx={{ maxWidth: 140, fontSize: 13, fontWeight: 700, color: look.bannerText }}>{fullName || username}</Typography>
          </ButtonBase>
          <Tooltip title="Аккаунты"><IconButton onClick={onOpenAccounts} aria-label="Аккаунты"><SwapHorizRoundedIcon sx={{ color: look.bannerText }} /></IconButton></Tooltip>
          <Tooltip title="Выйти из аккаунта"><IconButton onClick={onLogout} aria-label="Выйти"><LogoutRoundedIcon sx={{ color: look.bannerText }} /></IconButton></Tooltip>
        </Box>
        {/* Разделы: рабочий стол, настройки и профиль — отдельные страницы */}
        <Box sx={{ px: 2, display: 'flex', gap: 0.5, alignItems: 'flex-end', flexWrap: 'wrap' }} component="nav">
          {[{ i: 0, label: 'Рабочий стол', icon: <DesktopWindowsRoundedIcon fontSize="small" /> }, { i: 3, label: 'Настройки', icon: <SettingsRoundedIcon fontSize="small" /> }, { i: 4, label: 'Мой профиль', icon: <PersonRoundedIcon fontSize="small" /> }].map((item) => (
            <ButtonBase key={item.i} onClick={() => setNav(item.i)} aria-label={item.label} aria-current={nav === item.i ? 'page' : undefined}
              sx={{ display: 'flex', alignItems: 'center', gap: 0.75, px: 1.75, height: 28, borderRadius: '7px 7px 0 0', fontSize: 13, fontWeight: 700, color: nav === item.i ? look.navText : look.bannerText, background: nav === item.i ? look.navActive : 'transparent', border: nav === item.i ? `1px solid ${look.frameBorder}` : '1px solid transparent', borderBottom: 'none', '&:hover': { background: nav === item.i ? look.navActive : 'rgba(255,255,255,0.3)' } }}>
              {item.icon}{item.label}
            </ButtonBase>
          ))}
          <Box sx={{ flex: 1 }} />
          {nav === 0 && (
            <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center', pb: 0.4, flexWrap: 'wrap' }} data-testid="launcher">
              {Object.entries(WIN_DEFS).map(([id, d]) => (
                <Tooltip key={id} title={layout[id].open ? `Закрыть: ${d.title}` : `Открыть: ${d.title}`}>
                  <ButtonBase onClick={() => toggleWin(id)} aria-label={`Окно: ${d.title}`} aria-pressed={layout[id].open}
                    sx={{ display: 'flex', alignItems: 'center', gap: 0.5, px: 1, height: 24, borderRadius: '4px', fontSize: 12, fontWeight: 600, color: look.bannerText, border: '1px solid rgba(0,40,100,0.4)', background: layout[id].open ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.18)' }}>
                    {d.icon}{d.title}
                  </ButtonBase>
                </Tooltip>
              ))}
              <Button2 onClick={resetLayout} look={look} />
            </Box>
          )}
        </Box>
      </Box>

      <PlayerBar />
      <PlayerOverlays />

      {nav === 0 ? (
        <Box ref={deskRef} sx={{ position: 'relative', flex: 1, minHeight: 0, overflow: 'auto' }} data-testid="desk">
          {Object.entries(WIN_DEFS).map(([id, d]) => layout[id].open && (
            <Win key={id} id={id} title={d.title} icon={d.icon} look={look} pos={layout[id]} size={sizeOf(id)} z={layout[id].z} min={layout[id].min} focused={focusId === id}
              onFocus={() => focusId !== id && focus(id)} onMove={(p) => patch(id, p)} onClose={() => patch(id, { open: false })} onMin={() => patch(id, { min: !layout[id].min })}
              onTitleTap={id === 'chats' ? onChatsTitleTap : undefined} testId={`win-${id}`}>
              {wins[id]}
            </Win>
          ))}
          {chatWins.map((w) => (
            <Win key={w.id} id={w.id} title={w.title} icon={<ChatBubbleRoundedIcon sx={{ fontSize: 16 }} />} look={look} pos={w.pos} size={{ w: 480, h: 620 }} z={w.z} min={w.min} focused={focusId === w.id}
              onFocus={() => focusId !== w.id && focus(w.id)} onMove={(p) => patchChat(w.id, { pos: p })} onClose={() => closeChat(w.id)} onMin={() => patchChat(w.id, { min: !w.min })} testId="chat-window">
              <ChatWindow chat={w.chat} myId={myId} isDesktop onBack={() => closeChat(w.id)} onChatsChanged={onChatsChanged} onLeft={() => { closeChat(w.id); onChatsChanged?.(); }} />
            </Win>
          ))}
        </Box>
      ) : (
        <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>{board(nav === 3 ? 'Настройки' : 'Мой профиль', page)}</Box>
      )}
    </Box>
  );
}

function Button2({ onClick, look }) {
  return (
    <ButtonBase onClick={onClick} aria-label="Упорядочить окна" sx={{ px: 1, height: 24, borderRadius: '4px', fontSize: 12, fontWeight: 600, color: look.bannerText, border: '1px dashed rgba(0,40,100,0.5)' }}>Упорядочить</ButtonBase>
  );
}
