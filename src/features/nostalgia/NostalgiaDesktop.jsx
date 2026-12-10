import { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Typography, ButtonBase, IconButton, Tooltip } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import MinimizeRoundedIcon from '@mui/icons-material/MinimizeRounded';
import CropSquareRoundedIcon from '@mui/icons-material/CropSquareRounded';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import ForumRoundedIcon from '@mui/icons-material/ForumRounded';
import PeopleAltRoundedIcon from '@mui/icons-material/PeopleAltRounded';
import AppsRoundedIcon from '@mui/icons-material/AppsRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import ChatBubbleRoundedIcon from '@mui/icons-material/ChatBubbleRounded';
import FindlyAvatar from '../../components/common/FindlyAvatar';
import ChatWindow from '../chats/ChatWindow';
import { PlayerBar, PlayerOverlays } from '../player/PlayerUI';
import { nostalgiaWallpaper } from '../../theme/nostalgiaTokens';

const NAV = [
  { label: 'Чаты', icon: <ForumRoundedIcon fontSize="small" /> },
  { label: 'Друзья', icon: <PeopleAltRoundedIcon fontSize="small" /> },
  { label: 'Сервисы', icon: <AppsRoundedIcon fontSize="small" /> },
  { label: 'Настройки', icon: <SettingsRoundedIcon fontSize="small" /> },
  { label: 'Профиль', icon: <PersonRoundedIcon fontSize="small" /> },
];
const TASKBAR_H = 40;
const MAX_WINDOWS = 6;

// Оформление окон, шапки и панели задач под три вида обоев
const LOOKS = {
  aqua: {
    banner: 'linear-gradient(180deg, #d9f3ff 0%, #6cc8f6 46%, #1c9be0 50%, #5fc2f3 100%)', bannerText: '#04365f',
    titleBar: 'linear-gradient(180deg,#e2f6ff 0%,#8ad3f8 46%,#2aa2e6 50%,#8fd8fb 100%)', titleText: '#06365F', titleShadow: '0 1px 0 rgba(255,255,255,0.8)',
    frame: '#58b4ea', frameBorder: '#1f86c8', radius: '10px 10px 4px 4px',
    taskbar: 'linear-gradient(180deg,#9fdcfb 0%,#3cb0ee 48%,#1587d4 52%,#52b9f0 100%)', taskText: '#04294a',
    start: 'radial-gradient(circle at 35% 30%, #ffffff 0 12%, #7fe0ff 30%, #0a86d8 80%)', startLabel: 'Findly',
    close: 'linear-gradient(180deg,#ffb4a8,#e5432e 55%,#c42a16)', btn: 'linear-gradient(180deg,#ffffff,#bfe6fb 50%,#8fd0f5)',
    navActive: 'linear-gradient(180deg,#ffffff,#b9e5fb)', navText: '#06365F',
  },
  aero: {
    banner: 'linear-gradient(180deg, rgba(255,255,255,0.7) 0%, rgba(150,220,240,0.55) 48%, rgba(70,170,215,0.6) 52%, rgba(160,235,245,0.7) 100%)', bannerText: '#05324f',
    titleBar: 'linear-gradient(180deg, rgba(255,255,255,0.8) 0%, rgba(190,232,248,0.55) 48%, rgba(120,205,238,0.5) 52%, rgba(200,242,252,0.7) 100%)', titleText: '#052b45', titleShadow: '0 0 8px #fff, 0 0 3px #fff',
    frame: 'rgba(170,225,245,0.62)', frameBorder: 'rgba(255,255,255,0.85)', radius: '8px 8px 3px 3px',
    taskbar: 'linear-gradient(180deg, rgba(190,235,250,0.75) 0%, rgba(60,130,180,0.7) 50%, rgba(20,70,115,0.82) 100%)', taskText: '#ffffff',
    start: 'radial-gradient(circle at 38% 28%, #ffffff 0 10%, #9ef0ff 26%, #1b8fd9 62%, #07407a 100%)', startLabel: '',
    close: 'linear-gradient(180deg,#f8b3a4,#d9412b 50%,#a8210f)', btn: 'linear-gradient(180deg,rgba(255,255,255,0.85),rgba(170,220,240,0.6))',
    navActive: 'linear-gradient(180deg,rgba(255,255,255,0.95),rgba(190,235,250,0.8))', navText: '#052b45',
  },
  xp: {
    banner: 'linear-gradient(180deg, #5f9cf2 0%, #2a6fd6 50%, #1f56b8 100%)', bannerText: '#ffffff',
    titleBar: 'linear-gradient(180deg,#3d95ff 0%,#0a64e8 10%,#0553d6 55%,#0a50cf 88%,#003fb8 100%)', titleText: '#ffffff', titleShadow: '1px 1px 0 #0a2a7a',
    frame: '#0553d6', frameBorder: '#0838a8', radius: '8px 8px 0 0',
    taskbar: 'linear-gradient(180deg,#3a7bef 0%,#245edb 10%,#245edb 85%,#1a4cc0 100%)', taskText: '#ffffff',
    start: 'linear-gradient(180deg,#5ec44a 0%,#3a9b2a 50%,#2c7d1f 100%)', startLabel: 'Пуск',
    close: 'linear-gradient(180deg,#e9876b,#d5421f 60%,#b92e0f)', btn: 'linear-gradient(180deg,#5b94f0,#2a63d8)',
    navActive: 'linear-gradient(180deg,#fffbe0,#ffe68a)', navText: '#13357a',
  },
};

const chatTitle = (c) => c.title || [c.profile?.first_name, c.profile?.last_name].filter(Boolean).join(' ') || (c.profile?.username ? `@${c.profile.username}` : 'Чат');

// Окно с чатом: тянется за заголовок, меняет размер за правый нижний угол, сворачивается и разворачивается
function Win({ w, look, focused, z, onFocus, onClose, onMinimize, children }) {
  const [pos, setPos] = useState(w.pos);
  const [max, setMax] = useState(false);
  const drag = useRef(null);
  const onDown = (e) => {
    if (max || e.target.closest('[data-winbtn]')) return;
    drag.current = { sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e) => {
    const d = drag.current; if (!d) return;
    setPos({
      x: Math.min(window.innerWidth - 90, Math.max(-300, d.ox + e.clientX - d.sx)),
      y: Math.min(window.innerHeight - TASKBAR_H - 40, Math.max(0, d.oy + e.clientY - d.sy)),
    });
  };
  const onUp = () => { drag.current = null; };
  const ctl = (icon, label, onClick, bg) => (
    <Box component="button" type="button" data-winbtn aria-label={label} onClick={onClick}
      sx={{ width: 24, height: 22, p: 0, border: '1px solid rgba(0,0,0,0.45)', borderRadius: '4px', background: bg, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.6)', '& svg': { fontSize: 15 }, '&:hover': { filter: 'brightness(1.15)' } }}>
      {icon}
    </Box>
  );
  return (
    <Box
      onPointerDown={onFocus} data-testid="chat-window" role="dialog" aria-label={w.title}
      style={max ? { left: 0, top: 0, width: '100%', height: `calc(100% - ${TASKBAR_H}px)` } : undefined}
      sx={{
        position: 'absolute', left: pos.x, top: pos.y, width: 480, height: 620, minWidth: 320, minHeight: 300, maxWidth: '100vw', maxHeight: `calc(100vh - ${TASKBAR_H}px)`,
        zIndex: z, display: w.minimized ? 'none' : 'flex', flexDirection: 'column', resize: max ? 'none' : 'both', overflow: 'hidden',
        borderRadius: look.radius, border: `1px solid ${look.frameBorder}`, background: look.frame, p: '0 4px 4px',
        boxShadow: focused ? '0 12px 40px rgba(0,30,80,0.55)' : '0 6px 20px rgba(0,30,80,0.35)', backdropFilter: 'blur(8px)',
        opacity: focused ? 1 : 0.94,
      }}
    >
      <Box
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onDoubleClick={() => setMax((m) => !m)}
        sx={{ display: 'flex', alignItems: 'center', gap: 0.75, height: 30, mx: '-4px', px: 1, background: look.titleBar, cursor: max ? 'default' : 'move', userSelect: 'none', touchAction: 'none', flexShrink: 0 }}
      >
        <ChatBubbleRoundedIcon sx={{ fontSize: 16, color: look.titleText }} />
        <Typography noWrap sx={{ flex: 1, fontSize: 13, fontWeight: 700, color: look.titleText, textShadow: look.titleShadow }}>{w.title}</Typography>
        {ctl(<MinimizeRoundedIcon />, 'Свернуть', onMinimize, look.btn)}
        {ctl(<CropSquareRoundedIcon />, 'Развернуть', () => setMax((m) => !m), look.btn)}
        {ctl(<CloseRoundedIcon />, 'Закрыть', onClose, look.close)}
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', bgcolor: (t) => (t.palette.mode === 'dark' ? '#0B2238' : '#F3FAFF'), border: '1px solid rgba(0,0,0,0.25)' }}>
        {children}
      </Box>
    </Box>
  );
}

// Панель форума: «глянцевый» заголовок раздела и тело из матового стекла
function Board({ title, right, children, sx }) {
  const theme = useTheme();
  const look = LOOKS[theme.appearance.nostalgiaWallpaper] || LOOKS.aqua;
  return (
    <Box sx={{ borderRadius: '8px', overflow: 'hidden', border: `1px solid ${look.frameBorder}`, boxShadow: '0 4px 16px rgba(0,50,110,0.35)', bgcolor: (t) => t.m3.glass.card, backdropFilter: 'blur(10px)', ...sx }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, height: 30, background: look.titleBar }}>
        <Typography sx={{ flex: 1, fontSize: 13, fontWeight: 700, color: look.titleText, textShadow: look.titleShadow }}>{title}</Typography>
        {right}
      </Box>
      <Box sx={{ p: 0 }}>{children}</Box>
    </Box>
  );
}

// Весь сайт в стиле старого форума Frutiger Aero: шапка-баннер, разделы вкладками, чаты открываются окнами.
export default function NostalgiaDesktop({
  nav, setNav, myId, profile, username, fullName, onLogout,
  chatListEl, friendsEl, servicesEl, settingsEl, profileEl, findlineEl, bellEl, plusEl,
  activeChat, onActiveHandled, onChatsChanged, extras,
}) {
  const theme = useTheme();
  const wall = theme.appearance.nostalgiaWallpaper || 'aqua';
  const look = LOOKS[wall] || LOOKS.aqua;
  const [wins, setWins] = useState([]); // { id, chat, title, minimized, pos, z }
  const [focusId, setFocusId] = useState(null);
  const zRef = useRef(10);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 20000); return () => clearInterval(t); }, []);

  const focus = useCallback((id) => { zRef.current += 1; const z = zRef.current; setFocusId(id); setWins((ws) => ws.map((w) => (w.id === id ? { ...w, z, minimized: false } : w))); }, []);

  const openWin = useCallback((chat) => {
    zRef.current += 1; const z = zRef.current;
    setFocusId(chat.id);
    setWins((ws) => {
      if (ws.some((w) => w.id === chat.id)) return ws.map((w) => (w.id === chat.id ? { ...w, chat: { ...w.chat, ...chat }, z, minimized: false } : w));
      const n = ws.length;
      const list = [...ws, { id: chat.id, chat, title: chatTitle(chat), minimized: false, z, pos: { x: 360 + (n % 6) * 34, y: 70 + (n % 6) * 30 } }];
      return list.length > MAX_WINDOWS ? list.slice(list.length - MAX_WINDOWS) : list;
    });
  }, []);

  // Чат открыт откуда угодно (список, Findline, ссылка) — показываем его окном
  useEffect(() => { if (activeChat) { openWin(activeChat); onActiveHandled?.(); } }, [activeChat, openWin, onActiveHandled]);

  const closeWin = (id) => setWins((ws) => ws.filter((w) => w.id !== id));
  const minWin = (id) => { setWins((ws) => ws.map((w) => (w.id === id ? { ...w, minimized: true } : w))); setFocusId((f) => (f === id ? null : f)); };
  const taskClick = (w) => { if (!w.minimized && focusId === w.id) minWin(w.id); else focus(w.id); };

  const page = [chatListEl, friendsEl, servicesEl, settingsEl, profileEl][nav];
  const pageTitle = ['Форум › Ваши чаты', 'Форум › Друзья', 'Форум › Сервисы', 'Форум › Настройки', 'Форум › Мой профиль'][nav];

  return (
    <Box sx={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: nostalgiaWallpaper(wall), backgroundSize: 'cover', backgroundPosition: 'center', overflow: 'hidden', fontFamily: theme.typography.fontFamily }} data-testid="nostalgia-desktop">
      {/* Шапка-баннер форума */}
      <Box sx={{ flexShrink: 0, background: look.banner, borderBottom: `1px solid ${look.frameBorder}`, boxShadow: '0 3px 12px rgba(0,50,110,0.35)', backdropFilter: 'blur(10px)' }}>
        <Box sx={{ maxWidth: 1240, mx: 'auto', px: 2, py: 0.75, display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Box sx={{ mr: 1 }}>
            <Typography sx={{ fontSize: 28, fontWeight: 800, letterSpacing: -0.5, lineHeight: 1, color: look.bannerText, textShadow: wall === 'xp' ? '2px 2px 0 #123a8a' : '0 1px 0 rgba(255,255,255,0.9), 0 0 12px rgba(255,255,255,0.6)', fontStyle: 'italic' }}>Findly</Typography>
            <Typography sx={{ fontSize: 11, color: look.bannerText, opacity: 0.85 }}>форум · общение как раньше</Typography>
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>{findlineEl}</Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            {plusEl}{bellEl}
            <ButtonBase onClick={() => setNav(4)} aria-label="Мой профиль" sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1, py: 0.25, borderRadius: '6px', '&:hover': { bgcolor: 'rgba(255,255,255,0.35)' } }}>
              <FindlyAvatar src={profile?.avatar_url} name={fullName} seed={username} size={30} />
              <Typography noWrap sx={{ maxWidth: 140, fontSize: 13, fontWeight: 700, color: look.bannerText }}>{fullName || username}</Typography>
            </ButtonBase>
            <Tooltip title="Выйти из аккаунта"><IconButton onClick={onLogout} aria-label="Выйти"><LogoutRoundedIcon sx={{ color: look.bannerText }} /></IconButton></Tooltip>
          </Box>
        </Box>
        {/* Разделы форума */}
        <Box sx={{ maxWidth: 1240, mx: 'auto', px: 2, display: 'flex', gap: 0.5 }} component="nav">
          {NAV.map((item, i) => (
            <ButtonBase
              key={item.label} onClick={() => setNav(i)} aria-label={item.label} aria-current={nav === i ? 'page' : undefined}
              sx={{
                display: 'flex', alignItems: 'center', gap: 0.75, px: 1.75, height: 30, borderRadius: '7px 7px 0 0', fontSize: 13, fontWeight: 700,
                color: nav === i ? look.navText : look.bannerText, background: nav === i ? look.navActive : 'transparent', border: nav === i ? `1px solid ${look.frameBorder}` : '1px solid transparent', borderBottom: 'none',
                '&:hover': { background: nav === i ? look.navActive : 'rgba(255,255,255,0.3)' },
              }}
            >
              {item.icon}{item.label}
            </ButtonBase>
          ))}
        </Box>
      </Box>

      <PlayerBar />
      <PlayerOverlays />

      {/* Страница форума */}
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', pb: `${TASKBAR_H + 16}px` }}>
        <Box sx={{ maxWidth: 1240, mx: 'auto', p: 2, display: 'grid', gridTemplateColumns: nav === 0 ? 'minmax(0, 1fr) 300px' : 'minmax(0, 1fr)', gap: 2, alignItems: 'start' }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: 12, mb: 0.75, color: look.bannerText === '#ffffff' ? '#fff' : '#052b45', textShadow: '0 0 6px rgba(255,255,255,0.9)', fontWeight: 600 }}>Findly › {pageTitle}</Typography>
            <Board title={pageTitle.replace('Форум › ', '')}>
              <Box sx={{ p: nav === 0 ? 0 : 2, minHeight: 320 }}>{page}</Box>
            </Board>
          </Box>
          {nav === 0 && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Board title="Добро пожаловать">
                <Box sx={{ p: 1.5, display: 'flex', alignItems: 'center', gap: 1.25 }}>
                  <FindlyAvatar src={profile?.avatar_url} name={fullName} seed={username} size={48} />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography noWrap sx={{ fontWeight: 700 }}>{fullName || username}</Typography>
                    <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary' }}>@{profile?.username || username}</Typography>
                  </Box>
                </Box>
              </Board>
              <Board title="Как это работает">
                <Typography sx={{ p: 1.5, fontSize: 13, lineHeight: 1.5 }}>
                  Выберите чат из списка — он откроется в отдельном окне. Окна можно двигать, растягивать за угол, сворачивать на панель задач внизу. Дважды нажмите на заголовок, чтобы развернуть окно.
                </Typography>
              </Board>
              <Board title="Сегодня">
                <Typography sx={{ p: 1.5, fontSize: 13 }}>{now.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</Typography>
              </Board>
            </Box>
          )}
        </Box>
      </Box>

      {/* Окна чатов */}
      {wins.map((w) => (
        <Win key={w.id} w={w} look={look} focused={focusId === w.id} z={w.z} onFocus={() => focusId !== w.id && focus(w.id)} onClose={() => closeWin(w.id)} onMinimize={() => minWin(w.id)}>
          <ChatWindow chat={w.chat} myId={myId} isDesktop onBack={() => closeWin(w.id)} onChatsChanged={onChatsChanged} onLeft={() => { closeWin(w.id); onChatsChanged?.(); }} />
        </Win>
      ))}

      {/* Панель задач */}
      <Box sx={{ position: 'fixed', left: 0, right: 0, bottom: 0, height: TASKBAR_H, zIndex: 5000, display: 'flex', alignItems: 'center', gap: 0.75, pr: 1, background: look.taskbar, borderTop: `1px solid ${look.frameBorder}`, boxShadow: '0 -2px 10px rgba(0,40,100,0.35)', backdropFilter: 'blur(8px)' }} data-testid="taskbar">
        <ButtonBase onClick={() => setNav(0)} aria-label="Главная" sx={{ height: '100%', px: look.startLabel ? 2 : 1, gap: 0.75, borderRadius: wall === 'xp' ? '0 14px 14px 0' : '50%', background: wall === 'xp' ? look.start : 'transparent', color: '#fff', fontWeight: 800, fontStyle: wall === 'xp' ? 'italic' : 'normal', fontSize: 16, textShadow: '1px 1px 1px rgba(0,0,0,0.5)', boxShadow: wall === 'xp' ? 'inset 0 1px 0 rgba(255,255,255,0.5)' : 'none' }}>
          {wall !== 'xp' && <Box sx={{ width: 30, height: 30, borderRadius: '50%', background: look.start, border: '1px solid rgba(255,255,255,0.7)', boxShadow: '0 0 8px rgba(120,220,255,0.8)' }} />}
          {look.startLabel}
        </ButtonBase>
        <Box sx={{ flex: 1, display: 'flex', gap: 0.5, minWidth: 0, overflow: 'hidden' }}>
          {wins.map((w) => (
            <ButtonBase key={w.id} onClick={() => taskClick(w)} aria-label={`Окно: ${w.title}`}
              sx={{ maxWidth: 190, minWidth: 110, height: 28, px: 1, gap: 0.75, justifyContent: 'flex-start', borderRadius: '5px', border: '1px solid rgba(0,30,80,0.5)', color: look.taskText, fontSize: 12.5, fontWeight: 600,
                background: focusId === w.id && !w.minimized ? 'rgba(0,30,100,0.28)' : 'rgba(255,255,255,0.28)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.5)' }}>
              <ChatBubbleRoundedIcon sx={{ fontSize: 15 }} />
              <Typography noWrap sx={{ fontSize: 12.5, fontWeight: 600, color: 'inherit' }}>{w.title}</Typography>
            </ButtonBase>
          ))}
        </Box>
        <Typography sx={{ color: look.taskText, fontSize: 12.5, fontWeight: 700, px: 1, textShadow: wall === 'aqua' ? '0 1px 0 rgba(255,255,255,0.6)' : 'none' }}>
          {now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
        </Typography>
      </Box>

      {extras}
    </Box>
  );
}
