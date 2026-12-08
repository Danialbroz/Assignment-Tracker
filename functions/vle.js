// Cloudflare Pages Function at /vle: fetches the user's UniKL calendar, which the browser cannot read cross-site.
// The link carries a private token, so it arrives in a POST body and is never stored or logged here.
export async function onRequestPost({ request }) {
  let url;
  try { url = new URL((await request.json()).url); } catch (e) { return fail(400, 'That is not a link.'); }
  // only the UniKL calendar export, so this cannot be used to fetch anything else
  if (url.protocol !== 'https:' || url.host !== 'vle.unikl.edu.my' || url.pathname !== '/calendar/export_execute.php')
    return fail(400, 'Use the link from "Get calendar URL" in the UniKL VLE.');
  let text;
  try { text = await (await fetch(url, { redirect: 'manual' })).text(); } catch (e) { return fail(502, 'Could not reach the UniKL VLE.'); }
  if (!text.startsWith('BEGIN:VCALENDAR')) return fail(502, 'The VLE did not return a calendar. Get a new link and paste it again.');
  return new Response(text, { headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'no-store' } });
}
const fail = (status, message) => new Response(message, { status, headers: { 'cache-control': 'no-store' } });
