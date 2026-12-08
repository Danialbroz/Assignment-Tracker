// Reading the UniKL calendar, shared by the Pages functions and the hourly worker.
export function validLink(link) {
  let url;
  try { url = new URL(link); } catch (e) { return null; }
  // only the UniKL calendar export, so this cannot be used to fetch anything else
  return url.protocol === 'https:' && url.host === 'vle.unikl.edu.my' && url.pathname === '/calendar/export_execute.php' ? url : null;
}

export async function fetchCalendar(url) {
  const text = await (await fetch(url, { redirect: 'manual' })).text();
  if (!text.startsWith('BEGIN:VCALENDAR')) throw new Error('not a calendar');
  return text;
}

const groupCodes = s => String(s).toUpperCase().match(/L\d+-[BT]\d+/g) || [];
const squash = s => String(s).replace(/\s/g, '').toUpperCase();
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };

// Upcoming deadlines for the user's own courses and groups. Same rules as vleMerge in index.html.
export function upcoming(text, codes, groups, now = Date.now()) {
  const out = []; let ev = null;
  for (const line of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    if (line === 'BEGIN:VEVENT') ev = {};
    else if (line === 'END:VEVENT') {
      const code = ev.category && codes.find(c => squash(ev.category).startsWith(squash(c)));
      const mine = groupCodes(groups[code] || ''), theirs = groupCodes(ev.summary || '');
      if (ev.uid && ev.summary && ev.due >= now - 864e5 && code && !/ opens$/i.test(ev.summary)
        && !(mine.length && theirs.length && !theirs.some(g => mine.includes(g))))
        out.push({ uid: ev.uid, code, title: ev.summary.replace(/\s+(is due|closes)$/i, '').trim(), due: ev.due });
      ev = null;
    } else if (ev) {
      const i = line.indexOf(':'); if (i < 0) continue;
      const key = line.slice(0, i).split(';')[0], value = line.slice(i + 1);
      if (key === 'UID') ev.uid = value;
      if (key === 'CATEGORIES') ev.category = value;
      if (key === 'SUMMARY') ev.summary = value.replace(/\\([,;])/g, '$1').replace(/\\n/gi, ' ').replace(/&(amp|lt|gt|quot|#39);/g, (m, e) => ENTITIES[e]);
      if (key === 'DTSTART') {
        const m = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})/);
        if (m) ev.due = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]);
      }
    }
  }
  return out;
}
