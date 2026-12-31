// fEdit — движок: кадрирование, текст, «замазывание» (мозаика / закраска), экспорт фото и видео.
import { isVideoFile, isHeic } from '../../lib/mediaKind';

// Всё считается в браузере (canvas + MediaRecorder) — сервер не нужен.
//
// Координаты наложений хранятся в долях исходного кадра (0..1). Поэтому после смены кадрирования
// текст и замазанные места остаются на том же месте картинки.

export const FULL_CROP = { x: 0, y: 0, w: 1, h: 1 };
export const MIN_CROP = 0.08;

export const TEXT_COLORS = ['#FFFFFF', '#111111', '#FF453A', '#FF9F0A', '#FFD60A', '#30D158', '#0A84FF', '#BF5AF2'];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const even = (n) => Math.max(2, Math.round(n / 2) * 2);

export function isCropped(c) {
  return Math.abs(c.x) > 0.001 || Math.abs(c.y) > 0.001 || Math.abs(c.w - 1) > 0.001 || Math.abs(c.h - 1) > 0.001;
}

export function formatTime(sec) {
  const s = Math.max(0, sec || 0);
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${m}:${r.toFixed(1).padStart(4, '0')}`;
}

// ---------- кадрирование ----------
export function clampCrop(c) {
  const w = clamp(c.w, MIN_CROP, 1);
  const h = clamp(c.h, MIN_CROP, 1);
  return { x: clamp(c.x, 0, 1 - w), y: clamp(c.y, 0, 1 - h), w, h };
}

// Самая большая рамка с нужным соотношением сторон (в пикселях), вписанная в текущую и в исходный кадр
export function fitCropToRatio(crop, ratio, srcW, srcH) {
  let w = crop.w * srcW;
  let h = w / ratio;
  if (h > crop.h * srcH) { h = crop.h * srcH; w = h * ratio; }
  if (w > srcW) { w = srcW; h = w / ratio; }
  if (h > srcH) { h = srcH; w = h * ratio; }
  const cx = (crop.x + crop.w / 2) * srcW;
  const cy = (crop.y + crop.h / 2) * srcH;
  return clampCrop({ x: (cx - w / 2) / srcW, y: (cy - h / 2) / srcH, w: w / srcW, h: h / srcH });
}

// Какой элемент рамки под точкой (в долях кадра): 'nw' | 'n' | ... | 'move' | null
export function hitCrop(crop, nx, ny, tol, edges = true) {
  const l = crop.x; const r = crop.x + crop.w; const t = crop.y; const b = crop.y + crop.h;
  const near = (a, v) => Math.abs(a - v) <= tol;
  const inX = nx > l - tol && nx < r + tol;
  const inY = ny > t - tol && ny < b + tol;
  if (near(nx, l) && near(ny, t)) return 'nw';
  if (near(nx, r) && near(ny, t)) return 'ne';
  if (near(nx, l) && near(ny, b)) return 'sw';
  if (near(nx, r) && near(ny, b)) return 'se';
  if (edges) {
    if (near(ny, t) && inX) return 'n';
    if (near(ny, b) && inX) return 's';
    if (near(nx, l) && inY) return 'w';
    if (near(nx, r) && inY) return 'e';
  }
  if (nx > l && nx < r && ny > t && ny < b) return 'move';
  return null;
}

// Перетаскивание рамки. start — рамка в момент нажатия, (dx, dy) — смещение в долях кадра.
// ratioN — соотношение w/h в долях кадра (ratioPx * srcH / srcW), либо null для свободной рамки.
export function dragCrop(start, handle, dx, dy, ratioN) {
  if (handle === 'move') return clampCrop({ ...start, x: start.x + dx, y: start.y + dy });
  let l = start.x; let r = start.x + start.w; let t = start.y; let b = start.y + start.h;
  if (handle.includes('w')) l = clamp(l + dx, 0, r - MIN_CROP);
  if (handle.includes('e')) r = clamp(r + dx, l + MIN_CROP, 1);
  if (handle.includes('n')) t = clamp(t + dy, 0, b - MIN_CROP);
  if (handle.includes('s')) b = clamp(b + dy, t + MIN_CROP, 1);
  if (ratioN && handle.length === 2) {
    // углы с фиксированным соотношением: опорная точка — противоположный угол
    const ax = handle.includes('w') ? start.x + start.w : start.x;
    const ay = handle.includes('n') ? start.y + start.h : start.y;
    const px = handle.includes('w') ? l : r;
    const py = handle.includes('n') ? t : b;
    let w = Math.abs(px - ax);
    let h = w / ratioN;
    if (Math.abs(py - ay) > h) { h = Math.abs(py - ay); w = h * ratioN; }
    const maxW = handle.includes('w') ? ax : 1 - ax;
    const maxH = handle.includes('n') ? ay : 1 - ay;
    if (w > maxW) { w = maxW; h = w / ratioN; }
    if (h > maxH) { h = maxH; w = h * ratioN; }
    w = Math.max(w, MIN_CROP); h = Math.max(h, MIN_CROP / ratioN);
    return clampCrop({ x: handle.includes('w') ? ax - w : ax, y: handle.includes('n') ? ay - h : ay, w, h });
  }
  return clampCrop({ x: l, y: t, w: r - l, h: b - t });
}

// ---------- текст ----------
const FONT = '700 {S}px "Inter", -apple-system, system-ui, sans-serif';
const fontOf = (px) => FONT.replace('{S}', String(Math.max(6, Math.round(px))));

export function textBox(o, srcW, srcH, ctx) {
  if (o.type === 'emoji') { const e = o.size * srcH; return { cx: o.nx * srcW, cy: o.ny * srcH, w: e * 1.15, h: e * 1.15, px: e, lines: [] }; }
  const px = o.size * srcH;
  const lines = String(o.text || '').split('\n');
  ctx.save();
  ctx.font = fontOf(px);
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width), px * 0.5);
  ctx.restore();
  const h = lines.length * px * 1.22;
  return { cx: o.nx * srcW, cy: o.ny * srcH, w, h, px, lines };
}

function drawText(ctx, o, srcW, srcH) {
  if (!o.text) return;
  const { cx, cy, w, h, px, lines } = textBox(o, srcW, srcH, ctx);
  ctx.save();
  ctx.font = fontOf(px);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (o.bg) {
    const padX = px * 0.45; const padY = px * 0.22;
    ctx.fillStyle = o.color === '#111111' ? 'rgba(255,255,255,0.88)' : 'rgba(0,0,0,0.55)';
    const x = cx - w / 2 - padX; const y = cy - h / 2 - padY; const rw = w + padX * 2; const rh = h + padY * 2; const rr = px * 0.4;
    ctx.beginPath();
    ctx.moveTo(x + rr, y); ctx.arcTo(x + rw, y, x + rw, y + rh, rr); ctx.arcTo(x + rw, y + rh, x, y + rh, rr);
    ctx.arcTo(x, y + rh, x, y, rr); ctx.arcTo(x, y, x + rw, y, rr); ctx.closePath(); ctx.fill();
  } else {
    ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = px * 0.18; ctx.shadowOffsetY = px * 0.04;
  }
  ctx.fillStyle = o.color || '#FFFFFF';
  lines.forEach((line, i) => ctx.fillText(line, cx, cy - h / 2 + px * 1.22 * (i + 0.5)));
  ctx.restore();
}

const EMOJI_FONT = '"Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",sans-serif';
function drawEmoji(ctx, o, srcW, srcH) {
  const px = o.size * srcH;
  ctx.save();
  ctx.font = `${px}px ${EMOJI_FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(o.char || '🙂', o.nx * srcW, o.ny * srcH + px * 0.05);
  ctx.restore();
}

// Виден ли элемент в момент time (для фото time = null — виден всегда)
export const visibleAt = (o, time) => time == null || o.t0 == null || (time >= o.t0 && time <= o.t1);

// ---------- отрисовка ----------
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// Готовит всё, что не меняется от кадра к кадру, и возвращает draw(ctx, источник, время).
// filter — CSS-фильтр на весь кадр; у элементов может быть отрезок времени t0..t1 (для видео).
export function makeRenderer({ srcW, srcH, crop, ops, maxSide = 1280, filter = '' }) {
  const c = { x: crop.x * srcW, y: crop.y * srcH, w: crop.w * srcW, h: crop.h * srcH };
  const k = Math.min(1, maxSide / Math.max(c.w, c.h));
  const W = even(c.w * k);
  const H = even(c.h * k);
  const sx = W / c.w;
  const sy = H / c.h;
  const minSide = Math.min(srcW, srcH);
  const hidesAll = ops.filter((o) => o.type === 'hide' && o.pts.length);
  const texts = ops.filter((o) => o.type === 'text' || o.type === 'emoji');

  const strokePath = (ctx, o) => {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, o.size * minSide);
    ctx.beginPath();
    o.pts.forEach(([nx, ny], i) => { const x = nx * srcW; const y = ny * srcH; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    if (o.pts.length === 1) ctx.lineTo(o.pts[0][0] * srcW + 0.01, o.pts[0][1] * srcH);
    ctx.stroke();
  };

  // Маска мозаики пересобирается только когда меняется набор активных отрезков
  let mask = null; let small = null; let tmp = null; let maskKey = null;
  if (hidesAll.some((o) => o.mode === 'mosaic')) {
    mask = mk(W, H);
    const block = Math.max(8, Math.round(Math.max(W, H) / 34));
    small = mk(Math.max(1, Math.ceil(W / block)), Math.max(1, Math.ceil(H / block)));
    tmp = mk(W, H);
  }
  const rebuildMask = (active) => {
    const key = active.map((o) => o.id).join(',');
    if (key === maskKey) return;
    maskKey = key;
    const m = mask.getContext('2d');
    m.setTransform(1, 0, 0, 1, 0, 0); m.clearRect(0, 0, W, H);
    m.setTransform(sx, 0, 0, sy, -c.x * sx, -c.y * sy);
    m.strokeStyle = '#000';
    active.forEach((o) => strokePath(m, o));
  };

  return {
    W, H, crop: c,
    toSource(px, py) { return [(c.x + px / sx) / srcW, (c.y + py / sy) / srcH]; },
    fromSource(nx, ny) { return [(nx * srcW - c.x) * sx, (ny * srcH - c.y) * sy]; },
    pxPerSourcePx: sx,
    draw(ctx, src, time = null) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (filter) ctx.filter = filter;
      try { ctx.drawImage(src, c.x, c.y, c.w, c.h, 0, 0, W, H); } catch { /* кадр ещё не готов */ }
      ctx.filter = 'none';
      const hides = hidesAll.filter((o) => visibleAt(o, time));
      const mosaicNow = hides.filter((o) => o.mode === 'mosaic');
      if (mask && mosaicNow.length) {
        rebuildMask(mosaicNow);
        const s = small.getContext('2d');
        s.imageSmoothingEnabled = true;
        s.drawImage(ctx.canvas, 0, 0, small.width, small.height);
        const t = tmp.getContext('2d');
        t.globalCompositeOperation = 'source-over';
        t.clearRect(0, 0, W, H);
        t.imageSmoothingEnabled = false;
        t.drawImage(small, 0, 0, W, H);
        t.globalCompositeOperation = 'destination-in';
        t.drawImage(mask, 0, 0);
        t.globalCompositeOperation = 'source-over';
        ctx.drawImage(tmp, 0, 0);
      }
      ctx.setTransform(sx, 0, 0, sy, -c.x * sx, -c.y * sy);
      hides.filter((o) => o.mode === 'fill').forEach((o) => { ctx.strokeStyle = '#000'; strokePath(ctx, o); });
      texts.filter((o) => visibleAt(o, time)).forEach((o) => (o.type === 'emoji' ? drawEmoji(ctx, o, srcW, srcH) : drawText(ctx, o, srcW, srcH)));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    },
  };
}

// ---------- загрузка файла ----------
const MAX_SIDE = 4096; // у мобильных браузеров холст ограничен по площади, а огромные фото съедают память

// Открывает видео так, чтобы это работало и на телефонах: элемент кладём в страницу (иначе iOS/Android могут не грузить),
// ждём метаданные (а не «первый кадр», который без нажатия play мобильные не подгружают) и подталкиваем первый кадр.
export function openVideo(url) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.preload = 'auto'; v.playsInline = true; v.muted = true;
    v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); v.setAttribute('muted', '');
    Object.assign(v.style, { position: 'fixed', left: '-9999px', top: '0', width: '2px', height: '2px', opacity: '0', pointerEvents: 'none' });
    document.body.appendChild(v);
    let done = false;
    const finish = () => { if (done || !(v.videoWidth > 0)) return; done = true; clearTimeout(timer); resolve(v); };
    const fail = (msg) => { if (done) return; done = true; clearTimeout(timer); v.remove(); reject(new Error(msg)); };
    const timer = setTimeout(() => (v.videoWidth > 0 ? finish() : fail('Видео не открылось. Возможно, формат не поддерживается браузером — попробуйте другой файл.')), 12000);
    v.addEventListener('loadedmetadata', () => { try { v.currentTime = 0.001; } catch { /* ещё рано */ } finish(); });
    v.addEventListener('loadeddata', finish);
    v.addEventListener('seeked', finish);
    v.addEventListener('canplay', finish);
    v.onerror = () => fail('Видео не открылось. Возможно, формат не поддерживается браузером — попробуйте другой файл.');
    v.src = url;
    v.load();
  });
}

async function openImage(file, url) {
  // 1) обычная картинка
  const img = new Image();
  const loaded = await new Promise((res) => { img.onload = () => res(true); img.onerror = () => res(false); img.src = url; });
  if (loaded && img.naturalWidth > 0) return img;
  // 2) запасной путь: декодер браузера (понимает больше форматов, например HEIC в Safari)
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file); } catch { /* не вышло */ }
  }
  return null;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Файл из облачной галереи (Google Фото, iCloud) телефон может ещё докачивать — первое чтение даёт ошибку, а через пару секунд всё хорошо.
// Поэтому читаем файл целиком в память с повторами, и только потом открываем.
async function snapshot(file) {
  if (file.size > 40 * 1024 * 1024) return file; // большие видео не копируем в память
  let lastErr;
  for (const delay of [0, 700, 1600, 3200]) {
    if (delay) await wait(delay);
    try {
      const buf = await file.arrayBuffer();
      if (buf.byteLength > 0) return new File([buf], file.name, { type: file.type, lastModified: file.lastModified });
    } catch (e) { lastErr = e; }
  }
  if (lastErr) throw lastErr;
  return file;
}

async function loadOnce(file) {
  const url = URL.createObjectURL(file);
  try {
    if (isVideoFile(file)) {
      const v = await openVideo(url);
      return { kind: 'video', el: v, w: v.videoWidth, h: v.videoHeight, duration: v.duration, url, dispose: () => { v.pause(); v.remove(); } };
    }
    const src = await openImage(file, url);
    if (!src) throw new Error('decode');
    let w = src.naturalWidth || src.width; let h = src.naturalHeight || src.height;
    let el = src;
    if (Math.max(w, h) > MAX_SIDE) {
      const k = MAX_SIDE / Math.max(w, h);
      const c = document.createElement('canvas');
      c.width = Math.round(w * k); c.height = Math.round(h * k);
      c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
      el = c; w = c.width; h = c.height;
    }
    return { kind: 'image', el, w, h, duration: null, url, dispose: () => {} };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

export async function loadMedia(file) {
  let source = file;
  try { source = await snapshot(file); } catch { /* попробуем открыть как есть */ }
  let lastErr;
  for (const delay of [0, 900, 2200]) {
    if (delay) await wait(delay);
    try { return await loadOnce(source); } catch (e) { lastErr = e; }
  }
  void lastErr;
  throw new Error(isHeic(file)
    ? 'Этот браузер не умеет открывать фото HEIC. Снимите в формате «Наиболее совместимый» или выберите JPEG/PNG.'
    : isVideoFile(file)
      ? 'Не удалось открыть видео. Если оно в облаке (Google Фото, iCloud), дождитесь загрузки на телефон и выберите его снова.'
      : 'Не удалось открыть фото. Если оно в облаке (Google Фото, iCloud), дождитесь загрузки на телефон и выберите его снова.');
}

const baseName = (name) => (name || 'media').replace(/\.[^.]+$/, '');

// ---------- экспорт фото ----------
export function exportPhoto({ media, crop, ops, name, filter = '' }) {
  const r = makeRenderer({ srcW: media.w, srcH: media.h, crop, ops, maxSide: 2560, filter });
  const canvas = mk(r.W, r.H);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, r.W, r.H);
  r.draw(ctx, media.el);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) { reject(new Error('Не удалось сохранить фото')); return; }
      resolve(new File([blob], `${baseName(name)}-fedit.jpg`, { type: 'image/jpeg' }));
    }, 'image/jpeg', 0.92);
  });
}

// ---------- экспорт видео ----------
export function canEncodeVideo() {
  return typeof window !== 'undefined' && !!window.MediaRecorder && !!HTMLCanvasElement.prototype.captureStream;
}

function pickMime() {
  const list = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return list.find((m) => window.MediaRecorder?.isTypeSupported?.(m)) || '';
}

// Видео пересобирается в реальном времени: кадры рисуются на canvas (с кадрированием и наложениями)
// и записываются MediaRecorder вместе со звуком. Длительность обработки = длительность готового ролика.
export async function exportVideo({ media, crop, ops, start, end, name, onProgress, shouldCancel, filter = '', music = null, muteOriginal = false }) {
  const r = makeRenderer({ srcW: media.w, srcH: media.h, crop, ops, maxSide: 1280, filter });
  const canvas = mk(r.W, r.H);
  const ctx = canvas.getContext('2d');

  const v = await openVideo(media.url);
  v.muted = false; v.removeAttribute('muted');
  v.currentTime = start;
  await new Promise((res) => { v.onseeked = res; setTimeout(res, 1500); });

  const videoStream = canvas.captureStream(30);
  const tracks = [...videoStream.getVideoTracks()];
  let ac = null;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    ac = new AC();
    await ac.resume();
    const dest = ac.createMediaStreamDestination();
    const orig = ac.createGain(); orig.gain.value = muteOriginal ? 0 : 1;
    ac.createMediaElementSource(v).connect(orig); orig.connect(dest);
    // Музыкальная дорожка: стартует в секунду music.at (по времени исходного видео), громкость music.volume
    if (music?.file) {
      const buf = await ac.decodeAudioData(await music.file.arrayBuffer());
      const src = ac.createBufferSource(); src.buffer = buf;
      const g = ac.createGain(); g.gain.value = music.volume ?? 0.8;
      src.connect(g); g.connect(dest);
      const delay = Math.max(0, music.at - start); const offset = Math.max(0, start - music.at);
      if (offset < buf.duration) { src.start(ac.currentTime + delay, offset); src.stop(ac.currentTime + delay + (end - start)); }
    }
    tracks.push(...dest.stream.getAudioTracks());
  } catch { /* без звука */ }

  const mime = pickMime();
  const rec = new MediaRecorder(new MediaStream(tracks), { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 4_000_000, audioBitsPerSecond: 128_000 });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
  const stopped = new Promise((res) => { rec.onstop = res; });

  let muted = false;
  rec.start(250);
  try { await v.play(); } catch { v.muted = true; muted = true; await v.play(); }

  const total = Math.max(0.1, end - start);
  await new Promise((resolve) => {
    const tick = () => {
      r.draw(ctx, v, v.currentTime);
      onProgress?.(Math.min(1, (v.currentTime - start) / total));
      if (shouldCancel?.() || v.currentTime >= end - 0.04 || v.ended) { resolve(); return; }
      requestAnimationFrame(tick);
    };
    tick();
  });
  v.pause();
  if (rec.state !== 'inactive') rec.stop();
  await stopped;
  videoStream.getTracks().forEach((t) => t.stop());
  ac?.close?.();
  v.removeAttribute('src'); v.load(); v.remove();

  if (shouldCancel?.()) throw new Error('cancelled');
  const type = (rec.mimeType || mime || 'video/webm').split(';')[0];
  const ext = type.includes('mp4') ? 'mp4' : 'webm';
  return {
    file: new File([new Blob(chunks, { type })], `${baseName(name)}-fedit.${ext}`, { type }),
    duration: total, muted,
  };
}
