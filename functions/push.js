// /push: register or remove a device for deadline notifications.
import { validLink, fetchCalendar, upcoming } from '../lib/vle.mjs';
import { vapidKeys, sendPush, b64 } from '../lib/push.mjs';
import { reminders, mark } from '../lib/remind.mjs';

// only real browser push services, so this cannot be used to call other sites
const PUSH_HOST = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;
const MAX_DEVICES = 20;
const reply = (status, body) => new Response(body, { status, headers: { 'cache-control': 'no-store' } });
const deviceKey = async endpoint => 'd:' + b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)));

export async function onRequestGet({ env }) {
  return reply(200, JSON.stringify({ publicKey: (await vapidKeys(env.PUSH)).publicKey }));
}

export async function onRequestPost({ request, env }) {
  let body, endpoint;
  try { body = await request.json(); endpoint = new URL(body.sub.endpoint); } catch (e) { return reply(400, 'Bad request.'); }
  const url = validLink(body.url);
  if (!url) return reply(400, 'Save your VLE calendar link first.');
  if (endpoint.protocol !== 'https:' || !PUSH_HOST.test(endpoint.hostname) || !body.sub.keys?.p256dh || !body.sub.keys?.auth) return reply(400, 'This browser\'s push service is not supported.');
  const codes = Array.isArray(body.codes) ? body.codes.map(String).filter(Boolean).slice(0, 30) : [];
  const groups = body.groups && typeof body.groups === 'object' ? body.groups : {};
  let events;
  try { events = upcoming(await fetchCalendar(url), codes, groups); } catch (e) { return reply(502, 'The VLE did not return a calendar. Get a new link.'); }

  const key = await deviceKey(body.sub.endpoint);
  if (!(await env.PUSH.get(key)) && (await env.PUSH.list({ prefix: 'd:' })).keys.length >= MAX_DEVICES) return reply(429, 'Too many devices are registered.');
  const sub = { endpoint: body.sub.endpoint, keys: { p256dh: body.sub.keys.p256dh, auth: body.sub.keys.auth } };
  if (body.hello) {
    const sent = await sendPush(await vapidKeys(env.PUSH), sub, { title: 'Ledger notifications are on', body: `Watching your VLE. ${events.length} upcoming ${events.length === 1 ? 'deadline' : 'deadlines'} right now.` });
    if (!sent.ok) return reply(502, `The push service refused the test alert (${sent.status}).`);
  }
  const due = (Array.isArray(body.due) ? body.due : []).slice(0, 200)
    .map(a => ({ id: String(a?.id).slice(0, 80), code: String(a?.code || '').slice(0, 30), title: String(a?.title || '').slice(0, 200), due: Number(a?.due) }))
    .filter(a => Number.isFinite(a.due));
  const old = await env.PUSH.get(key, 'json');
  // what is already there is not news; an update from the same setup keeps what is still waiting to be announced
  const same = old && !body.hello && old.url === url.href && JSON.stringify([old.codes, old.groups]) === JSON.stringify([codes, groups]);
  const seen = same ? old.seen : Object.fromEntries(events.map(e => [e.uid, e.due]));
  const remind = {
    day: body.remind?.day !== false,
    week: body.remind?.week === true,
    alarms: (Array.isArray(body.remind?.alarms) ? body.remind.alarms : []).slice(0, 10).map(Number).filter(Number.isFinite)
  };
  const device = { sub, url: url.href, codes, groups, seen, due, remind, reminded: { ...old?.reminded }, weekly: { ...old?.weekly }, rung: { ...old?.rung } };
  // sent right away, so an assignment added close to its deadline does not wait for the next check
  for (const alert of reminders(device)) if ((await sendPush(await vapidKeys(env.PUSH), sub, alert.message)).ok) mark(device, alert);
  await env.PUSH.put(key, JSON.stringify(device));
  // the worker only looks at the devices in this list, so make sure this one is on it
  const names = await env.PUSH.get('devices', 'json') || [];
  if (!names.includes(key)) await env.PUSH.put('devices', JSON.stringify([...new Set([...(await env.PUSH.list({ prefix: 'd:' })).keys.map(k => k.name), key])]));
  return reply(200, 'ok');
}

export async function onRequestDelete({ request, env }) {
  try { await env.PUSH.delete(await deviceKey(String((await request.json()).endpoint))); } catch (e) { return reply(400, 'Bad request.'); }
  return reply(200, 'ok');
}
