// Runs on GitHub Actions every hour (and on push).
// 1) Pulls the latest uploads from Stray Kids' YouTube channel(s) into data/feed.json
// 2) Rebuilds data/schedule.ics from data/schedule.json so calendar subscribers stay in sync
import { readFile, writeFile } from 'node:fs/promises';

const CHANNELS = [
  { id: 'UC9rMiEjNaCSsebs31MRDCRA', name: 'Stray Kids' },
];
const KEEP = 200;

const decode = s => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const pick = (xml, tag) => { const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`)); return m ? decode(m[1].trim()) : ''; };

async function updateFeed() {
  let existing = { items: [] };
  try { existing = JSON.parse(await readFile('data/feed.json', 'utf8')); } catch {}
  const byId = new Map((existing.items || []).map(i => [i.id, i]));
  let fetched = 0;
  for (const ch of CHANNELS) {
    try {
      const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${ch.id}`, { headers: { 'User-Agent': 'stay-connected-feed/1.0' } });
      if (!res.ok) throw new Error(res.status);
      const xml = await res.text();
      for (const entry of xml.split('<entry>').slice(1)) {
        const id = pick(entry, 'yt:videoId');
        if (!id) continue;
        byId.set(id, { id, title: pick(entry, 'title'), published: pick(entry, 'published'), link: `https://www.youtube.com/watch?v=${id}`, channel: ch.name });
        fetched++;
      }
    } catch (e) { console.error(`Could not fetch ${ch.name}:`, e.message); }
  }
  const items = [...byId.values()].sort((a, b) => b.published.localeCompare(a.published)).slice(0, KEEP);
  const changed = JSON.stringify(items) !== JSON.stringify(existing.items);
  if (changed || !existing.updated) await writeFile('data/feed.json', JSON.stringify({ updated: new Date().toISOString(), items }, null, 2) + '\n');
  console.log(`Feed: ${fetched} entries fetched, ${items.length} kept, changed=${changed}`);
}

function kst(date, time) { return new Date(`${date}T${time}:00+09:00`).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'; }
function h(s) { let x = 0; for (const c of s) x = (x * 31 + c.charCodeAt(0)) | 0; return Math.abs(x); }
async function buildIcs() {
  const { items } = JSON.parse(await readFile('data/schedule.json', 'utf8'));
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//STAY Connected//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Stray Kids (STAY Connected)', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H'];
  items.forEach((it, i) => {
    out.push('BEGIN:VEVENT', `UID:sc-${i}-${h(it.title + it.date)}@stayconnected`, `DTSTAMP:${stamp}`, `SUMMARY:${it.title.replace(/[,;]/g, '\\$&')}`);
    if (it.time) out.push(`DTSTART:${kst(it.date, it.time)}`, 'DURATION:PT1H');
    else out.push(`DTSTART;VALUE=DATE:${it.date.replace(/-/g, '')}`);
    if (it.recurring === 'yearly') out.push('RRULE:FREQ=YEARLY');
    out.push('END:VEVENT');
  });
  out.push('END:VCALENDAR');
  const next = out.join('\r\n') + '\r\n';
  let prev = ''; try { prev = await readFile('data/schedule.ics', 'utf8'); } catch {}
  const strip = s => s.replace(/DTSTAMP:.*\r\n/g, '');
  if (strip(prev) !== strip(next)) { await writeFile('data/schedule.ics', next); console.log('schedule.ics rebuilt'); }
}

await updateFeed();
await buildIcs();
