// Cloudflare Pages Function at /vle: fetches the user's UniKL calendar, which the browser cannot read cross-site.
// The link carries a private token, so it arrives in a POST body and this endpoint does not store or log it.
import { validLink, fetchCalendar } from '../lib/vle.mjs';

export async function onRequestPost({ request }) {
  let link;
  try { link = (await request.json()).url; } catch (e) { return fail(400, 'That is not a link.'); }
  const url = validLink(link);
  if (!url) return fail(400, 'Use the link from "Get calendar URL" in the UniKL VLE.');
  try {
    return new Response(await fetchCalendar(url), { headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'no-store' } });
  } catch (e) { return fail(502, 'The VLE did not return a calendar. Get a new link and paste it again.'); }
}
const fail = (status, message) => new Response(message, { status, headers: { 'cache-control': 'no-store' } });
