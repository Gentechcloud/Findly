// Чтение ID3-тегов mp3: название, исполнитель и обложка (APIC). Всё делается в браузере, ничего не отправляется на сервер.
const syncsafe = (u8, o) => ((u8[o] & 0x7f) << 21) | ((u8[o + 1] & 0x7f) << 14) | ((u8[o + 2] & 0x7f) << 7) | (u8[o + 3] & 0x7f);

function decodeText(bytes, enc) {
  let label = 'windows-1251'; // в русских mp3 «ISO-8859-1» чаще всего на деле cp1251
  let data = bytes;
  if (enc === 1) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) { label = 'utf-16le'; data = bytes.subarray(2); }
    else if (bytes[0] === 0xfe && bytes[1] === 0xff) { label = 'utf-16be'; data = bytes.subarray(2); }
    else label = 'utf-16le';
  } else if (enc === 2) label = 'utf-16be';
  else if (enc === 3) label = 'utf-8';
  try { return new TextDecoder(label).decode(data).replace(/\0+$/g, '').trim(); } catch { return ''; }
}

// Сколько байт нужно прочитать с начала файла, чтобы получить весь тег (по заголовку из 10 байт)
export function id3Size(u8) {
  if (u8.length < 10 || u8[0] !== 0x49 || u8[1] !== 0x44 || u8[2] !== 0x33) return 0;
  return 10 + syncsafe(u8, 6);
}

function parsePicture(frame, ver) {
  const enc = frame[0];
  let o = 1; let mime = '';
  if (ver === 2) { mime = `image/${String.fromCharCode(...frame.subarray(1, 4)).toLowerCase().replace('jpg', 'jpeg')}`; o = 4; }
  else {
    let e = o; while (e < frame.length && frame[e] !== 0) e++;
    mime = String.fromCharCode(...frame.subarray(o, e)).toLowerCase() || 'image/jpeg';
    o = e + 1;
  }
  o += 1; // тип картинки
  const wide = enc === 1 || enc === 2;
  while (o < frame.length) { // описание заканчивается нулём (двумя — для UTF-16)
    if (wide ? frame[o] === 0 && frame[o + 1] === 0 : frame[o] === 0) { o += wide ? 2 : 1; break; }
    o += wide ? 2 : 1;
  }
  const img = frame.subarray(o);
  if (img.length < 16) return null;
  if (mime.includes('/') === false || mime === 'image/') mime = 'image/jpeg';
  return new Blob([img], { type: mime === 'image/jpg' ? 'image/jpeg' : mime });
}

export function parseId3(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const total = id3Size(u8);
  if (!total) return {};
  const ver = u8[3];
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let off = 10; const end = Math.min(total, u8.length);
  if (u8[5] & 0x40) off += ver === 4 ? syncsafe(u8, 10) : view.getUint32(10) + 4;
  const out = {};
  const idLen = ver === 2 ? 3 : 4; const hdr = ver === 2 ? 6 : 10;
  while (off + hdr <= end) {
    const id = String.fromCharCode(...u8.subarray(off, off + idLen));
    if (!/^[A-Z0-9]+$/.test(id)) break;
    const size = ver === 2 ? (u8[off + 3] << 16) | (u8[off + 4] << 8) | u8[off + 5] : ver === 4 ? syncsafe(u8, off + 4) : view.getUint32(off + 4);
    const start = off + hdr;
    if (size <= 0 || start + size > u8.length) break;
    const frame = u8.subarray(start, start + size);
    if (id === 'TIT2' || id === 'TT2') out.title = decodeText(frame.subarray(1), frame[0]);
    else if (id === 'TPE1' || id === 'TP1') out.artist = decodeText(frame.subarray(1), frame[0]);
    else if ((id === 'APIC' || id === 'PIC') && !out.cover) out.cover = parsePicture(frame, ver === 2 ? 2 : 3);
    off = start + size;
  }
  return out;
}

const cache = new Map();

// Читает только начало файла по ссылке (сколько занимает тег), без скачивания всей песни
export async function readTrackMeta(url) {
  if (cache.has(url)) return cache.get(url);
  const p = (async () => {
    try {
      const res = await fetch(url);
      if (!res.ok || !res.body) return {};
      const reader = res.body.getReader();
      let buf = new Uint8Array(0); let need = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (value) { const n = new Uint8Array(buf.length + value.length); n.set(buf); n.set(value, buf.length); buf = n; }
        if (!need && buf.length >= 10) { need = Math.min(id3Size(buf), 8 * 1024 * 1024); if (!need) { reader.cancel(); return {}; } }
        if (done || (need && buf.length >= need)) break;
      }
      reader.cancel().catch(() => {});
      return parseId3(buf);
    } catch { return {}; }
  })();
  cache.set(url, p);
  return p;
}
