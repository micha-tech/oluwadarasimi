import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { loadConfig, root } from './config.mjs';
import { openStore } from './store.mjs';
import { cookie, setCookie, token } from './security.mjs';
import { fail, html, HttpError, lookup, redirect } from './http.mjs';
import { about, button, circle, e, home, notice, sectionData, simple } from './views.mjs';
import { accounts } from './accounts.mjs';
import { content, featured, visible } from './content.mjs';
import { events, upcoming } from './events.mjs';
import { communications } from './communications.mjs';
import { admin } from './admin.mjs';
import { community } from './community.mjs';
import { fileRoute } from './files.mjs';
import { createStorage } from './storage.mjs';

const publicPaths = ['/','/about','/circle','/journal','/resources','/media','/events','/contact','/privacy'];
const staticTypes = {'.css':'text/css; charset=utf-8','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
function staticFile(ctx) {
  const matched = ctx.url.pathname.match(/^\/assets\/([a-zA-Z0-9][a-zA-Z0-9_.-]*)$/);
  if (!matched || !['GET','HEAD'].includes(ctx.method)) return false;
  const mime = staticTypes[extname(matched[1])];
  if (!mime) fail(404,'This asset could not be found.');
  const path = join(root,'public','assets',matched[1]);
  let stats;
  try { stats = statSync(path); } catch { fail(404,'This asset could not be found.'); }
  if (!stats.isFile()) fail(404,'This asset could not be found.');
  ctx.res.writeHead(200,{'Content-Type':mime,'Content-Length':stats.size,'Cache-Control':'public, max-age=3600'});
  if (ctx.method === 'HEAD') ctx.res.end();
  else createReadStream(path).on('error',() => ctx.res.destroy()).pipe(ctx.res);
  return true;
}
export function createPlatform(config = loadConfig(), { renderPage, frameworkRequest } = {}) {
  const store = openStore(config);
  const storage = createStorage(config);
  const limits = new Map();
  let cleanupAt = Date.now();
  function limit(ctx) {
    if (ctx.method !== 'POST') return;
    const current = Date.now();
    if (current >= cleanupAt) {
      for (const [key,record] of limits) if (record.expires <= current) limits.delete(key);
      cleanupAt = current + 60000;
    }
    const sensitive = ['/login','/register','/forgot','/reset','/verify','/account','/invite'].includes(ctx.url.pathname);
    const publicForm = ['/contact','/subscribe'].includes(ctx.url.pathname);
    const peer = ctx.req.socket.remoteAddress;
    const key = (ctx.user?.id ? 'account:' + ctx.user.id : peer) + ':' +
      (sensitive || publicForm ? ctx.url.pathname : 'platform');
    const record = limits.get(key);
    const threshold = sensitive ? 12 : publicForm ? 16 : 120;
    if (record?.expires > current) {
      if (record.count >= threshold) {
        ctx.res.setHeader('Retry-After',String(Math.ceil((record.expires - current)/1000)));
        fail(429,'Too many requests. Wait a few minutes before trying again.');
      }
      record.count++;
    } else {
      if (limits.size >= 10000) fail(429,'Too many requests. Wait a few minutes before trying again.');
      limits.set(key,{count:1,expires:current + 15 * 60000});
    }
  }
  function publicRoute(ctx) {
    if (ctx.method !== 'GET') return false;
    const path = ctx.url.pathname;
    const {res} = ctx;
    if (path === '/sitemap.xml') {
      const published = store.all(`SELECT kind,slug FROM entries WHERE ${visible} AND access='public' AND kind IN ('journal','resources','media')`);
      const publishedEvents = store.all("SELECT slug FROM events WHERE status='published' AND access='public'");
      const paths = [...publicPaths,...published.map(row => `/${row.kind}/${row.slug}`),...publishedEvents.map(row => '/events/' + row.slug)];
      res.writeHead(200,{'Content-Type':'application/xml; charset=utf-8'});
      res.end('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        paths.map(path => `<url><loc>${e(config.siteUrl + path)}</loc></url>`).join('') + '</urlset>');
      return true;
    }
    if (path === '/robots.txt') {
      res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8'});
      res.end(['User-agent: *','Disallow: /admin','Disallow: /member','Disallow: /account','Disallow: /login',
        'Disallow: /files','Disallow: /verify','Disallow: /reset','Disallow: /invite','Sitemap: ' + config.siteUrl + '/sitemap.xml',''].join('\n'));
      return true;
    }
    if (path === '/') {
      html(ctx,home(ctx,{resources:featured(store,'resources'),journal:featured(store,'journal'),media:featured(store,'media'),events:upcoming(store)}),
        {description:store.settings('site_description') || sectionData(store,'hero').body});
    } else if (path === '/about') {
      html(ctx,about(ctx),{title:'About The Builder',description:sectionData(store,'about').body});
    } else if (path === '/circle') {
      html(ctx,circle(ctx),{title:'The Builder’s Circle',description:sectionData(store,'circle').body});
    } else return false;
    return true;
  }
  const server = createServer(async (req,res) => {
    if (frameworkRequest && /^\/_next(?:\/|\?|$)/.test(req.url || '')) {
      return frameworkRequest(req,res);
    }
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy',[
      "default-src 'none'", "style-src 'self'", "img-src 'self' https: http: data:", "font-src 'self'",
      "media-src 'self'", "frame-src https://www.youtube-nocookie.com https://www.instagram.com https://www.tiktok.com",
      "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"
    ].join('; '));
    if (config.production) res.setHeader('Strict-Transport-Security','max-age=31536000');
    const ctx = {config,store,storage,req,res,renderPage,method:req.method,url:new URL('/',config.siteUrl),user:null,csrf:''};
    try {
      if (!req.url?.startsWith('/') || req.url.startsWith('//') || req.url.includes('\\')) fail(400,'Invalid request URL.');
      ctx.url = new URL(req.url,config.siteUrl);
      if (ctx.url.origin !== config.siteUrl) fail(400,'Invalid request origin.');
      if (staticFile(ctx)) return;
      if ((ctx.method === 'GET' || ctx.method === 'HEAD') && ctx.url.pathname.endsWith('/') && ctx.url.pathname !== '/') {
        return redirect(ctx,ctx.url.pathname.replace(/\/+$/,'') + ctx.url.search,308);
      }
      ctx.user = lookup(store,req);
      ctx.membership = ctx.user ? store.get('SELECT * FROM memberships WHERE user_id=?',ctx.user.id) : null;
      if (await fileRoute(ctx)) return;
      if (['robots.txt','sitemap.xml'].includes(ctx.url.pathname.slice(1)) && publicRoute(ctx)) return;
      const csrf = cookie(req,'builder_csrf');
      ctx.csrf = /^[A-Za-z0-9_-]{43}$/.test(csrf) ? csrf : token();
      if (!csrf || csrf !== ctx.csrf) setCookie(res,'builder_csrf',ctx.csrf,86400,config.production);
      limit(ctx);
      if (ctx.method === 'GET' && publicPaths.includes(ctx.url.pathname)) store.metric('public page requests');
      if (publicRoute(ctx) || await communications(ctx) || await accounts(ctx) || await community(ctx) ||
          await events(ctx) || content(ctx) || await admin(ctx)) return;
      fail(404,'This page could not be found.');
    } catch (error) {
      if (res.headersSent) return res.destroy();
      const expected = error instanceof HttpError;
      if (!expected) console.error('Request failed:',error.code || error.name,error.message);
      const title = expected ? (error.status === 404 ? 'Page unavailable' : 'Unable to continue') : 'Something went wrong';
      const text = expected ? error.message : 'Please try again in a moment.';
      html(ctx,simple(title,notice(text,true) + button('Return to the homepage','/','outline')),
        {title,privatePage:true},expected ? error.status : 500);
    } finally {
      if (ctx.page) {
        try {
          await renderPage(ctx,ctx.page);
        } catch (error) {
          console.error('Page rendering failed:',error);
          if (res.headersSent) res.destroy();
          else {
            res.writeHead(500,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});
            res.end('Something went wrong.');
          }
        }
      }
    }
  });
  server.requestTimeout = 45000;
  server.headersTimeout = 15000;
  server.on('close',() => store.database.close());
  return {server,store};
}
