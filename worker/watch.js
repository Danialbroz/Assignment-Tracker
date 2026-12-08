// Runs every minute: sends each registered device its reminders; on the hour also new or moved VLE deadlines.
import { fetchCalendar, upcoming } from '../lib/vle.mjs';
import { vapidKeys, sendPush } from '../lib/push.mjs';
import { when, reminders, mark } from '../lib/remind.mjs';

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
        let changed = false, gone = false;
        // sends one alert and remembers what it covered; a refused one stays unmarked, so the next hour retries
        const tell = async (list, text, field, id) => {
          if (!list.length || gone) return;
          const sent = await sendPush(keys, device.sub, text(list));
          if (sent.status === 404 || sent.status === 410) gone = true; // notifications were switched off
          else if (sent.ok) { device[field] = { ...device[field], ...Object.fromEntries(list.map(x => [x[id], x.due])) }; changed = true; }
          else console.log('push refused', sent.status);
        };
        await tell(dueSoon(device.due || [], device.reminded || {}), reminder, 'reminded', 'id'); // first: works even if the VLE is down
        try {
          if (!calendars.has(device.url)) calendars.set(device.url, await fetchCalendar(device.url));
          await tell(news(upcoming(calendars.get(device.url), device.codes, device.groups), device.seen), message, 'seen', 'uid');
        } catch (e) { console.log('check failed', e.message); }
        if (gone) await env.PUSH.delete(name);
        else if (changed) await env.PUSH.put(name, JSON.stringify(device)); // no write otherwise: the free plan counts them
      } catch (e) { console.log('device failed', e.message); }
    }
  }
};
