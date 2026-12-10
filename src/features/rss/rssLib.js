// Новости из RSS/Atom-лент, которые пользователь добавляет сам.
// Браузер не может читать чужие ленты напрямую (CORS), поэтому идём через бесплатные публичные «прокси»: сначала один, потом второй.
const keyOf = (uid) => `findly-rss:${uid}`;
export const MAX_FEEDS = 8;

export function loadFeeds(uid) {
  try { const v = JSON.parse(localStorage.getItem(keyOf(uid)) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
export function saveFeeds(uid, feeds) { try { localStorage.setItem(keyOf(uid), JSON.stringify(feeds.slice(0, MAX_FEEDS))); } catch { /* ignore */ } }

const text = (el, sel) => el.querySelector(sel)?.textContent?.trim() || '';
const strip = (html) => (html || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

export function parseFeed(xml, fallbackTitle) {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  if (doc.querySelector('parsererror')) throw new Error('Это не RSS-лента');
  const title = text(doc, 'channel > title') || text(doc, 'feed > title') || fallbackTitle;
  const rss = [...doc.querySelectorAll('item')].map((it) => ({
    title: text(it, 'title'), link: text(it, 'link'), date: text(it, 'pubDate') || text(it, 'date'),
    summary: strip(text(it, 'description') || text(it, 'encoded')).slice(0, 220),
  }));
  const atom = [...doc.querySelectorAll('entry')].map((it) => ({
    title: text(it, 'title'), link: it.querySelector('link')?.getAttribute('href') || '', date: text(it, 'updated') || text(it, 'published'),
    summary: strip(text(it, 'summary') || text(it, 'content')).slice(0, 220),
  }));
  return { title, items: (rss.length ? rss : atom).filter((i) => i.title).slice(0, 30) };
}

async function viaAllOrigins(url) {
  const r = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`);
  if (!r.ok) throw new Error('Лента недоступна');
  return parseFeed(await r.text(), url);
}
async function viaRss2Json(url) {
  const r = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(url)}`);
  const j = await r.json();
  if (j.status !== 'ok') throw new Error('Лента недоступна');
  return { title: j.feed?.title || url, items: (j.items || []).map((i) => ({ title: i.title, link: i.link, date: i.pubDate, summary: strip(i.description).slice(0, 220) })) };
}

export async function fetchFeed(url) {
  try { return await viaAllOrigins(url); } catch { return viaRss2Json(url); }
}

export function normalizeUrl(raw) {
  let u = (raw || '').trim();
  if (!u) return null;
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  try { return new URL(u).href; } catch { return null; }
}
