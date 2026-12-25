import { useRef, useState } from 'react';
import { Box, Typography, ButtonBase, IconButton, CircularProgress, Button, Dialog, DialogTitle, DialogContent, DialogActions, TextField, Menu, MenuItem, ListItemIcon, ListItemText } from '@mui/material';
import AttachFileRoundedIcon from '@mui/icons-material/AttachFileRounded';
import LinkRoundedIcon from '@mui/icons-material/LinkRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import InsertDriveFileRoundedIcon from '@mui/icons-material/InsertDriveFileRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import ImageRoundedIcon from '@mui/icons-material/ImageRounded';
import AudiotrackRoundedIcon from '@mui/icons-material/AudiotrackRounded';
import MoreVertRoundedIcon from '@mui/icons-material/MoreVertRounded';
import { supabase } from '../../lib/supabaseClient';
import { downloadUrl } from '../../native';
import { RichText } from '../../lib/richText';

export const MAX_FILE = 50 * 1024 * 1024;

export function kindOf(file) {
  const t = file.type || '';
  if (t.startsWith('image/')) return 'image';
  if (t.startsWith('video/')) return 'video';
  if (t.startsWith('audio/') || /\.(mp3|m4a|ogg|wav|flac|aac|opus)$/i.test(file.name)) return 'audio';
  return 'file';
}

export function sizeText(n) {
  if (!n) return '';
  if (n < 1024) return `${n} Б`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} КБ`;
  return `${(n / 1024 / 1024).toFixed(1)} МБ`;
}

export function timeText(iso) {
  const d = new Date(iso); const now = new Date();
  const same = d.toDateString() === now.toDateString();
  return same ? d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}

// Загрузка файла форума в хранилище → вложение {url, name, size, kind}
export async function uploadForumFile(myId, file) {
  if (file.size > MAX_FILE) throw new Error(`«${file.name}» больше 50 МБ`);
  const safe = file.name.replace(/[^\w.\-]+/g, '_').slice(-80) || 'file';
  const path = `${myId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safe}`;
  const { error } = await supabase.storage.from('forum').upload(path, file, { contentType: file.type || 'application/octet-stream' });
  if (error) throw new Error(error.message === 'Failed to fetch' ? 'Нет соединения с хранилищем (бакет «forum» создаётся в supabase-setup.sql)' : error.message);
  return { url: supabase.storage.from('forum').getPublicUrl(path).data.publicUrl, name: file.name, size: file.size, kind: kindOf(file) };
}

// Ссылки в тексте становятся кликабельными
export function Linkified({ text, sx }) {
  return (
    <Typography component="div" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 15, lineHeight: 1.45, ...sx }}>
      <RichText text={text} linkify />
    </Typography>
  );
}

// Вложения сообщения: картинки, видео, аудио, файлы, ссылки
export function Attachments({ items }) {
  if (!items?.length) return null;
  const dl = (a) => (
    <IconButton size="small" aria-label="Скачать файл" data-testid="forum-download" onClick={() => downloadUrl(a.url, a.name)}
      sx={{ bgcolor: 'rgba(128,128,128,0.25)', '&:hover': { bgcolor: 'rgba(128,128,128,0.4)' } }}><DownloadRoundedIcon fontSize="small" /></IconButton>
  );
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, mt: 0.75 }} data-testid="forum-attachments">
      {items.map((a, i) => {
        if (a.kind === 'image') return (
          <Box key={i} sx={{ position: 'relative', alignSelf: 'flex-start', maxWidth: '100%' }}>
            <Box component="a" href={a.url} target="_blank" rel="noopener noreferrer"><Box component="img" src={a.url} alt={a.name} loading="lazy" sx={{ maxWidth: '100%', maxHeight: 360, borderRadius: '12px', display: 'block' }} /></Box>
            <Box sx={{ position: 'absolute', top: 6, right: 6 }}>{dl(a)}</Box>
          </Box>
        );
        if (a.kind === 'video') return (
          <Box key={i} sx={{ position: 'relative', alignSelf: 'flex-start', maxWidth: '100%' }}>
            <Box component="video" src={a.url} controls preload="metadata" playsInline sx={{ maxWidth: '100%', maxHeight: 360, borderRadius: '12px', bgcolor: '#000', display: 'block' }} />
            <Box sx={{ position: 'absolute', top: 6, right: 6 }}>{dl(a)}</Box>
          </Box>
        );
        if (a.kind === 'audio') return (
          <Box key={i} sx={{ p: 1, borderRadius: '12px', bgcolor: 'action.hover' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <Typography noWrap sx={{ fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 0.5, flex: 1, minWidth: 0 }}><AudiotrackRoundedIcon sx={{ fontSize: 16 }} />{a.name}</Typography>
              {dl(a)}
            </Box>
            <Box component="audio" src={a.url} controls preload="none" sx={{ width: '100%', mt: 0.5 }} />
          </Box>
        );
        if (a.kind === 'link') return (
          <ButtonBase key={i} component="a" href={a.url} target="_blank" rel="noopener noreferrer nofollow" sx={{ gap: 1, justifyContent: 'flex-start', p: 1, borderRadius: '12px', bgcolor: 'action.hover', textAlign: 'left', minWidth: 0 }}>
            <OpenInNewRoundedIcon fontSize="small" /><Typography noWrap sx={{ fontSize: 14 }}>{a.name && a.name !== a.url ? a.name : a.url}</Typography>
          </ButtonBase>
        );
        return (
          <Box key={i} sx={{ display: 'flex', alignItems: 'center', gap: 1, p: 1, borderRadius: '12px', bgcolor: 'action.hover' }}>
            <InsertDriveFileRoundedIcon />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography noWrap sx={{ fontSize: 14, fontWeight: 600 }}>{a.name}</Typography>
              <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{sizeText(a.size)}</Typography>
            </Box>
            {dl(a)}
          </Box>
        );
      })}
    </Box>
  );
}

// Панель прикрепления: файл / фото / аудио / ссылка. Показывает уже добавленное; отдаёт массив вложений наружу.
export function AttachPicker({ myId, value, onChange, disabled }) {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [menu, setMenu] = useState(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState('');
  const [accept, setAccept] = useState('*/*');

  const choose = (acc) => { setAccept(acc); setMenu(null); setTimeout(() => fileRef.current?.click(), 0); };
  async function onFiles(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    setBusy(true); setErr('');
    try {
      const out = [];
      for (const f of files.slice(0, Math.max(0, 10 - value.length))) out.push(await uploadForumFile(myId, f));
      onChange([...value, ...out]);
    } catch (ex) { setErr(ex.message); }
    setBusy(false);
  }
  function addLink() {
    const url = link.trim();
    if (!/^https?:\/\/\S+$/i.test(url)) { setErr('Ссылка должна начинаться с http:// или https://'); return; }
    onChange([...value, { kind: 'link', url, name: url.replace(/^https?:\/\//, '').slice(0, 80), size: 0 }]);
    setLink(''); setLinkOpen(false); setErr('');
  }
  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap' }}>
        <IconButton size="small" aria-label="Прикрепить" disabled={disabled || busy || value.length >= 10} onClick={(e) => setMenu(e.currentTarget)} data-testid="forum-attach"><AttachFileRoundedIcon /></IconButton>
        {busy && <CircularProgress size={18} />}
        {value.map((a, i) => (
          <Box key={i} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, pl: 1, borderRadius: 999, bgcolor: 'action.selected', maxWidth: 180 }}>
            <Typography noWrap sx={{ fontSize: 12 }}>{a.name || a.url}</Typography>
            <IconButton size="small" aria-label="Убрать вложение" onClick={() => onChange(value.filter((_, j) => j !== i))}><CloseRoundedIcon sx={{ fontSize: 14 }} /></IconButton>
          </Box>
        ))}
      </Box>
      {err && <Typography sx={{ fontSize: 12, color: 'error.main', mt: 0.5 }}>{err}</Typography>}
      <input ref={fileRef} type="file" multiple accept={accept} hidden onChange={onFiles} />
      <Menu open={!!menu} anchorEl={menu} onClose={() => setMenu(null)}>
        <MenuItem onClick={() => choose('image/*,video/*')}><ListItemIcon><ImageRoundedIcon fontSize="small" /></ListItemIcon><ListItemText>Фото или видео</ListItemText></MenuItem>
        <MenuItem onClick={() => choose('audio/*')}><ListItemIcon><AudiotrackRoundedIcon fontSize="small" /></ListItemIcon><ListItemText>Аудио</ListItemText></MenuItem>
        <MenuItem onClick={() => choose('*/*')}><ListItemIcon><InsertDriveFileRoundedIcon fontSize="small" /></ListItemIcon><ListItemText>Файл</ListItemText></MenuItem>
        <MenuItem onClick={() => { setMenu(null); setLinkOpen(true); }}><ListItemIcon><LinkRoundedIcon fontSize="small" /></ListItemIcon><ListItemText>Ссылка</ListItemText></MenuItem>
      </Menu>
      <Dialog open={linkOpen} onClose={() => setLinkOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Добавить ссылку</DialogTitle>
        <DialogContent><TextField autoFocus fullWidth size="small" placeholder="https://…" value={link} onChange={(e) => setLink(e.target.value)} sx={{ mt: 1 }} /></DialogContent>
        <DialogActions><Button onClick={() => setLinkOpen(false)}>Отмена</Button><Button variant="contained" onClick={addLink}>Добавить</Button></DialogActions>
      </Dialog>
    </Box>
  );
}

// Маленькое меню «⋮» с действиями
export function ActionMenu({ actions }) {
  const [anchor, setAnchor] = useState(null);
  const list = actions.filter(Boolean);
  if (!list.length) return null;
  return (
    <>
      <IconButton size="small" aria-label="Действия" onClick={(e) => { e.stopPropagation(); setAnchor(e.currentTarget); }}><MoreVertRoundedIcon fontSize="small" /></IconButton>
      <Menu open={!!anchor} anchorEl={anchor} onClose={() => setAnchor(null)}>
        {list.map((a) => <MenuItem key={a.label} sx={a.danger ? { color: 'error.main' } : undefined} onClick={() => { setAnchor(null); a.run(); }}>{a.label}</MenuItem>)}
      </Menu>
    </>
  );
}
