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

// The free plan allows only 1,000 list calls a day, so the device names are kept in one key and re-listed hourly.
async function deviceNames(kv, hourly) {
  const saved = await kv.get('devices', 'json');
  if (saved && !hourly) return saved;
  const names = (await kv.list({ prefix: 'd:' })).keys.map(k => k.name);
  if (JSON.stringify(names) !== JSON.stringify(saved)) await kv.put('devices', JSON.stringify(names));
  return names;
}

export default {
  async scheduled(event, env) {
    const hourly = new Date(event.scheduledTime).getUTCMinutes() === 0;
    const keys = await vapidKeys(env.PUSH);
    const calendars = new Map(); // several devices usually share one link
    for (const name of await deviceNames(env.PUSH, hourly)) {
      try {
        const device = await env.PUSH.get(name, 'json');
        if (!device) continue;
        console.log('DEBUG alarms', device.remind?.alarms?.length ?? 'none', 'rung', Object.keys(device.rung || {}).length, 'due now', reminders(device).map(a => a.field).join(',') || '-');
        let changed = false, gone = false;
        // sends one alert and remembers what it covered; a refused one stays unmarked, so a later run retries
        const tell = async alert => {
          if (gone) return;
          const sent = await sendPush(keys, device.sub, alert.message);
          if (sent.status === 404 || sent.status === 410) gone = true; // notifications were switched off
          else if (sent.ok) { mark(device, alert); changed = true; }
          else console.log('push refused', sent.status);
        };
        for (const alert of reminders(device)) await tell(alert); // first: works even if the VLE is down
        if (hourly) try {
          if (!calendars.has(device.url)) calendars.set(device.url, await fetchCalendar(device.url));
          const changes = news(upcoming(calendars.get(device.url), device.codes, device.groups), device.seen);
          if (changes.length) await tell({ field: 'seen', list: changes.map(c => ({ id: c.uid, due: c.due })), message: message(changes) });
        } catch (e) { console.log('check failed', e.message); }
        if (gone) await env.PUSH.delete(name);
        else if (changed) await env.PUSH.put(name, JSON.stringify(device)); // no write otherwise: the free plan counts them
      } catch (e) { console.log('device failed', e.message); }
    }
  }
};
