// /push: register or remove a device for deadline notifications.
import { validLink, fetchCalendar, upcoming } from '../lib/vle.mjs';
import { vapidKeys, sendPush, b64 } from '../lib/push.mjs';
import { dueSoon, reminder } from '../lib/remind.mjs';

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
  // what is already there is not news
  await env.PUSH.put(key, JSON.stringify({ sub, url: url.href, codes, groups, seen: Object.fromEntries(events.map(e => [e.uid, e.due])) }));
  return reply(200, 'ok');
}

export async function onRequestDelete({ request, env }) {
  try { await env.PUSH.delete(await deviceKey(String((await request.json()).endpoint))); } catch (e) { return reply(400, 'Bad request.'); }
  return reply(200, 'ok');
}
