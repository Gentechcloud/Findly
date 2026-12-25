import { useRef } from 'react';
import { Box, IconButton, Tooltip, Select, MenuItem } from '@mui/material';
import FormatClearRoundedIcon from '@mui/icons-material/FormatClearRounded';

// Форматирование в сообщениях: [f=шрифт]…[/f], [c=#цвет]…[/c], [rb]…[/rb] (переливающийся цвет).
// В базе это обычный текст, поэтому на старых версиях приложения видны просто скобки.
export const FONTS = {
  sans: { label: 'Обычный', css: 'inherit' },
  serif: { label: 'С засечками', css: 'Georgia, "Times New Roman", serif' },
  mono: { label: 'Моно', css: 'ui-monospace, Menlo, Consolas, monospace' },
  hand: { label: 'Рукописный', css: '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive' },
  round: { label: 'Округлый', css: '"Trebuchet MS", "Arial Rounded MT Bold", Verdana, sans-serif' },
  display: { label: 'Плакатный', css: 'Impact, "Arial Black", "Franklin Gothic Heavy", sans-serif' },
};
export const COLORS = ['#EF4444', '#F97316', '#EAB308', '#22C55E', '#06B6D4', '#3B82F6', '#8B5CF6', '#EC4899'];

const TAG = /\[(\/)?(f|c|rb)(?:=([^\]]*))?\]/g;
const URL_RE = /(https?:\/\/[^\s<]+)/g;

// Разбор в плоский список кусков {text, f, c, rb}; незакрытые/неверные теги остаются обычным текстом
export function parseRich(input) {
  const text = String(input ?? '');
  const out = [];
  const stack = [];
  let last = 0;
  const cur = () => ({ f: [...stack].reverse().find((s) => s.t === 'f')?.v, c: [...stack].reverse().find((s) => s.t === 'c')?.v, rb: stack.some((s) => s.t === 'rb') });
  const push = (t) => { if (t) out.push({ text: t, ...cur() }); };
  for (const m of text.matchAll(TAG)) {
    const [raw, close, name, val] = m;
    push(text.slice(last, m.index)); last = m.index + raw.length;
    if (close) {
      const i = [...stack].map((s) => s.t).lastIndexOf(name);
      if (i >= 0) stack.splice(i, 1); else push(raw);
    } else if (name === 'rb') stack.push({ t: 'rb' });
    else if (name === 'f' && FONTS[val]) stack.push({ t: 'f', v: val });
    else if (name === 'c' && /^#[0-9a-fA-F]{6}$/.test(val || '')) stack.push({ t: 'c', v: val });
    else push(raw);
  }
  push(text.slice(last));
  return out;
}

// Текст без тегов — для превью в списке чатов и поиска
export function stripRich(text) {
  return parseRich(text).map((p) => p.text).join('');
}

function renderLinks(t, keyBase, linkify) {
  if (!linkify) return t;
  return t.split(URL_RE).map((p, i) => (/^https?:\/\//.test(p)
    ? <a key={`${keyBase}-${i}`} href={p} target="_blank" rel="noopener noreferrer nofollow" style={{ color: 'inherit', textDecoration: 'underline' }}>{p}</a>
    : p));
}

export function RichText({ text, linkify = false }) {
  const parts = parseRich(text);
  return (
    <>
      {parts.map((p, i) => {
        if (!p.f && !p.c && !p.rb) return <span key={i}>{renderLinks(p.text, i, linkify)}</span>;
        return (
          <Box
            key={i} component="span" className={p.rb ? 'findly-rainbow' : undefined} data-rich={p.rb ? 'rainbow' : p.c ? 'color' : 'font'}
            sx={{ ...(p.f ? { fontFamily: FONTS[p.f].css } : {}), ...(p.c && !p.rb ? { color: p.c } : {}) }}
          >
            {renderLinks(p.text, i, linkify)}
          </Box>
        );
      })}
    </>
  );
}

// Вставка тегов вокруг выделения (или пары тегов под курсором)
export function applyTag(el, value, open, close) {
  const s = el?.selectionStart ?? value.length;
  const e = el?.selectionEnd ?? value.length;
  const sel = value.slice(s, e);
  const next = `${value.slice(0, s)}${open}${sel}${close}${value.slice(e)}`;
  const caret = sel ? s + open.length + sel.length + close.length : s + open.length;
  return { next, caret };
}

// Панель форматирования: шрифт, цвет, переливающийся шрифт. Не уводит фокус из поля ввода.
export function FormatBar({ getInput, value, onChange, dense = false }) {
  const colorRef = useRef(null);
  const run = (open, close) => {
    const el = getInput?.();
    const { next, caret } = applyTag(el, value, open, close);
    onChange(next);
    requestAnimationFrame(() => { if (el) { el.focus(); el.setSelectionRange(caret, caret); } });
  };
  const keep = (e) => e.preventDefault();
  return (
    <Box onMouseDown={keep} data-testid="format-bar" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap', px: 0.75, py: dense ? 0.25 : 0.5, borderRadius: '14px', bgcolor: (t) => t.m3?.surface2 || 'action.hover' }}>
      <Select
        size="small" displayEmpty value="" variant="standard" disableUnderline aria-label="Шрифт" data-testid="format-font"
        renderValue={() => 'Шрифт'} sx={{ fontSize: 13, minWidth: 64, px: 0.5 }}
        MenuProps={{ disableAutoFocusItem: true }}
        onChange={(e) => run(`[f=${e.target.value}]`, '[/f]')}
      >
        {Object.entries(FONTS).map(([id, f]) => <MenuItem key={id} value={id} sx={{ fontFamily: f.css }}>{f.label}</MenuItem>)}
      </Select>
      {COLORS.map((c) => (
        <Box key={c} component="button" type="button" aria-label={`Цвет ${c}`} data-testid="format-color" onClick={() => run(`[c=${c}]`, '[/c]')}
          sx={{ width: 20, height: 20, borderRadius: '50%', bgcolor: c, border: '2px solid rgba(255,255,255,0.7)', p: 0, cursor: 'pointer', flexShrink: 0 }} />
      ))}
      <Box component="label" title="Свой цвет" sx={{ position: 'relative', width: 20, height: 20, borderRadius: '50%', cursor: 'pointer', background: 'conic-gradient(red, yellow, lime, aqua, blue, magenta, red)', flexShrink: 0 }}>
        <input ref={colorRef} type="color" aria-label="Свой цвет текста" onChange={(e) => run(`[c=${e.target.value}]`, '[/c]')} style={{ position: 'absolute', inset: 0, opacity: 0, width: '100%', height: '100%', cursor: 'pointer' }} />
      </Box>
      <Tooltip title="Переливающийся шрифт">
        <IconButton size="small" aria-label="Переливающийся шрифт" data-testid="format-rainbow" onClick={() => run('[rb]', '[/rb]')} sx={{ px: 0.75, borderRadius: '8px', fontWeight: 800, fontSize: 14 }}>
          <span className="findly-rainbow">Аб</span>
        </IconButton>
      </Tooltip>
      <Tooltip title="Убрать форматирование">
        <IconButton size="small" aria-label="Убрать форматирование" onClick={() => onChange(stripRich(value))}><FormatClearRoundedIcon fontSize="small" /></IconButton>
      </Tooltip>
    </Box>
  );
}
