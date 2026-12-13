// Web Push with WebCrypto only: VAPID signing (RFC 8292) and message encryption (RFC 8291).
export const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const utf8 = s => new TextEncoder().encode(s);
const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; } return out; };
const P256 = { name: 'ECDH', namedCurve: 'P-256' };

// The server's signing key makes itself on first use and stays in KV, never in the repo.
export async function vapidKeys(kv) {
  let keys = await kv.get('vapid', 'json');
  if (!keys) {
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    keys = { publicKey: b64(await crypto.subtle.exportKey('raw', pair.publicKey)), privateJwk: await crypto.subtle.exportKey('jwk', pair.privateKey) };
    await kv.put('vapid', JSON.stringify(keys));
  }
  return keys;
}

async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

export async function encrypt(sub, text) {
  const theirs = unb64(sub.keys.p256dh);
  const pair = await crypto.subtle.generateKey(P256, true, ['deriveBits']);
  const ours = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, P256, false, []) }, pair.privateKey, 256);
  const ikm = await hkdf(unb64(sub.keys.auth), shared, join(utf8('WebPush: info\0'), theirs, ours), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', await hkdf(salt, ikm, utf8('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await hkdf(salt, ikm, utf8('Content-Encoding: nonce\0'), 12);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(utf8(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, sealed);
}

export async function sendPush(keys, sub, message) {
  const part = o => b64(utf8(JSON.stringify(o)));
  const data = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(sub.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://assignment-tracker-dan.pages.dev' })}`;
  const key = await crypto.subtle.importKey('jwk', keys.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, utf8(data));
  return fetch(sub.endpoint, {
    method: 'POST', redirect: 'manual',
    headers: { authorization: `vapid t=${data}.${b64(sig)}, k=${keys.publicKey}`, 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '86400', urgency: 'high' },
    body: await encrypt(sub, JSON.stringify(message))
  });
}
