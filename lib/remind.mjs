// What a device should be reminded of right now: 1 day before, 1 week before, and the alarms set by hand.
const HOUR = 3600000, DAY = 24 * HOUR;
export const when = due => new Date(due).toLocaleString('en-GB', { timeZone: 'Asia/Kuala_Lumpur', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const line = a => `${a.code} ${a.title}, due ${when(a.due)}`;

function dueMessage(list, one, many) {
  if (list.length === 1) return { title: one, body: line(list[0]) };
  const shown = list.slice(0, 4).map(line);
  if (list.length > 4) shown.push(`and ${list.length - 4} more`);
  return { title: `${list.length} assignments ${many}`, body: shown.join('\n') };
}

// Each entry is one alert to send; once sent, mark() it so it is not sent again.
export function reminders(device, now = Date.now()) {
  const { day = true, week = false, alarms = [] } = device.remind || {};
  const open = (device.due || []).filter(a => a.due > now).sort((a, b) => a.due - b.due);
  const within = (span, done) => open.filter(a => a.due - now <= span && done?.[a.id] !== a.due);
  const out = [];
  const soon = day ? within(DAY, device.reminded) : [];
  if (soon.length) out.push({ field: 'reminded', list: soon, message: dueMessage(soon, 'Due soon', 'due soon') });
  // with the 1 day reminder on, anything that close is left to it
  const ahead = week ? within(7 * DAY, device.weekly).filter(a => !(day && a.due - now <= DAY)) : [];
  if (ahead.length) out.push({ field: 'weekly', list: ahead, message: dueMessage(ahead, 'Due within a week', 'due within a week') });
  // an alarm more than an hour old is stale
  const ring = alarms.filter(t => t <= now && now - t < HOUR && device.rung?.[t] !== t).map(t => ({ id: t, due: t }));
  if (ring.length) out.push({ field: 'rung', list: ring, message: { title: 'Reminder', body: open.length ? `${open.length} open. Next: ${line(open[0])}` : 'You asked to be reminded now.' } });
  return out;
}

export function mark(device, { field, list }) {
  device[field] = { ...device[field], ...Object.fromEntries(list.map(x => [x.id, x.due])) };
}
