// Runs every hour: tells each registered device about new or moved VLE deadlines.
import { fetchCalendar, upcoming } from '../lib/vle.mjs';
import { vapidKeys, sendPush } from '../lib/push.mjs';

const when = due => new Date(due).toLocaleString('en-GB', { timeZone: 'Asia/Kuala_Lumpur', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function news(events, seen) {
  return events.filter(e => seen[e.uid] !== e.due).map(e => ({ ...e, moved: e.uid in seen }));
}

export function message(changes) {
  const line = c => `${c.code} ${c.title}, due ${when(c.due)}`;
  if (changes.length === 1) return { title: changes[0].moved ? 'Deadline changed' : 'New assignment', body: line(changes[0]) };
  const shown = changes.slice(0, 4).map(c => (c.moved ? 'Moved: ' : 'New: ') + line(c));
  if (changes.length > 4) shown.push(`and ${changes.length - 4} more`);
  return { title: `${changes.length} VLE updates`, body: shown.join('\n') };
}

export default {
  async scheduled(event, env) {
    const keys = await vapidKeys(env.PUSH);
    const calendars = new Map(); // several devices usually share one link
    for (const { name } of (await env.PUSH.list({ prefix: 'd:' })).keys) {
      try {
        const device = await env.PUSH.get(name, 'json');
        if (!calendars.has(device.url)) calendars.set(device.url, await fetchCalendar(device.url));
        const changes = news(upcoming(calendars.get(device.url), device.codes, device.groups), device.seen);
        if (!changes.length) continue; // no write: the free plan counts them
        const sent = await sendPush(keys, device.sub, message(changes));
        if (sent.status === 404 || sent.status === 410) await env.PUSH.delete(name); // notifications were switched off
        else if (sent.ok) await env.PUSH.put(name, JSON.stringify({ ...device, seen: { ...device.seen, ...Object.fromEntries(changes.map(c => [c.uid, c.due])) } }));
        else console.log('push refused', sent.status); // left unseen, so the next hour retries
      } catch (e) { console.log('check failed', e.message); }
    }
  }
};
