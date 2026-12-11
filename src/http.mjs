import { e, layout, notice, simple } from './views.mjs';
import { cookie, digest, setCookie, token, expiry } from './security.mjs';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const fail = (status, message) => { throw new HttpError(status, message); };
export function lookup(store, req) {
  const session = cookie(req,'builder_session');
  if (!session) return null;
  return store.get(`SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id
    WHERE s.token=? AND s.expires>strftime('%Y-%m-%dT%H:%M:%fZ','now') AND u.suspended=0`, digest(session));
}
export function session(ctx, userId) {
  const key = token();
  ctx.store.run('INSERT INTO sessions VALUES (?,?,?)',digest(key),userId,expiry(24 * 7));
  setCookie(ctx.res,'builder_session',key,604800,ctx.config.production);
}
export function closeSession(ctx) {
  ctx.store.run('DELETE FROM sessions WHERE token=?',digest(cookie(ctx.req,'builder_session')));
  setCookie(ctx.res,'builder_session','',0,ctx.config.production);
}
export function csrf(ctx, supplied) {
  if (!supplied || supplied !== cookie(ctx.req,'builder_csrf')) fail(403,'Your form session expired. Reload the page and try again.');
  if (ctx.req.headers['sec-fetch-site'] === 'cross-site') fail(403,'This form must be submitted from the website.');
}
export async function bytes(req, limit) {
  const chunks = [];
  let length = 0;
  if (Number(req.headers['content-length']) > limit) fail(413,'This submission is too large.');
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > limit) fail(413,'This submission is too large.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
export async function form(ctx) {
  if (!ctx.req.headers['content-type']?.startsWith('application/x-www-form-urlencoded')) {
    fail(415,'This form requires URL-encoded fields.');
  }
  const fields = new URLSearchParams((await bytes(ctx.req,128 * 1024)).toString());
  csrf(ctx, fields.get('_csrf'));
  return fields;
}
export function value(data, key, max = 255, required = false) {
  const val = (data.get(key) || '').trim();
  if (val.length > max || (required && !val)) fail(422,`Check the ${key.replaceAll('_',' ')} field.`);
  return val;
}
export function email(data, key = 'email') {
  const address = value(data,key,254,true).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) fail(422,'Enter a valid email address.');
  return address;
}
export function password(data) {
  const raw = data.get('password') || '';
  if (raw.length < 12 || raw.length > 128) fail(422,'Use a password with 12 to 128 characters.');
  return raw;
}
export function choice(data, key, options) {
  const val = value(data,key);
  if (!options.includes(val)) fail(422,`Choose a valid ${key.replaceAll('_',' ')}.`);
  return val;
}
export function timestamp(data,key,required = false) {
  const raw = value(data,key,32,required);
  if (!raw) return null;
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?Z?$/.test(raw)) fail(422,'Enter a valid date and time.');
  const time = new Date(raw.endsWith('Z') ? raw : raw + '+01:00');
  if (!Number.isFinite(time.getTime())) fail(422,'Enter a valid date and time.');
  return time.toISOString();
}
export const lagosInput = utc => utc ? new Date(Date.parse(utc) + 3600000).toISOString().slice(0,16) : '';
export function html(ctx, markup, options = {}, status = 200) {
  if (ctx.renderPage) {
    ctx.page = { markup, options, status };
    return;
  }
  ctx.res.writeHead(status,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
  ctx.res.end(layout(ctx,markup,options));
}
export function redirect(ctx, path, status = 303) {
  ctx.res.writeHead(status,{'Location':path,'Cache-Control':'no-store'});
  ctx.res.end();
}
export function message(ctx, title, copy, path = '/', label = 'Return to the homepage') {
  html(ctx,simple(title,notice(copy) + `<a class="text-link" href="${e(path)}">${e(label)}</a>`),{title,privatePage:true});
}
export function signedIn(ctx, verified = true) {
  if (!ctx.user) {
    const next = ctx.req.method === 'GET' ? ctx.url.pathname + ctx.url.search : ctx.url.pathname;
    redirect(ctx,'/login?next=' + encodeURIComponent(next));
    return false;
  }
  if (verified && !ctx.user.verified_at) {
    redirect(ctx,'/account');
    return false;
  }
  return true;
}
export const internal = path => typeof path === 'string' && /^\/(?![\/\\])[^\r\n\\]*$/.test(path) ? path : '/account';
