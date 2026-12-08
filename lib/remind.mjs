// "Due soon" reminders for the open assignments a device sent us, once per assignment and deadline.
const SOON = 24 * 3600000;
export const when = due => new Date(due).toLocaleString('en-GB', { timeZone: 'Asia/Kuala_Lumpur', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export const dueSoon = (items, reminded, now = Date.now()) =>
  items.filter(a => a.due > now && a.due - now <= SOON && reminded[a.id] !== a.due).sort((a, b) => a.due - b.due);

export function reminder(list) {
  const line = a => `${a.code} ${a.title}, due ${when(a.due)}`;
  if (list.length === 1) return { title: 'Due soon', body: line(list[0]) };
  const shown = list.slice(0, 4).map(line);
  if (list.length > 4) shown.push(`and ${list.length - 4} more`);
  return { title: `${list.length} assignments due soon`, body: shown.join('\n') };
}
