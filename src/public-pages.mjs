import { about, circle, e, home, sectionData } from './views.mjs';
import { html } from './http.mjs';
import { featured, visible } from './content.mjs';
import { upcoming } from './events.mjs';

export const publicPaths = ['/','/about','/circle','/journal','/resources','/media','/events','/contact','/privacy'];

export function robotsText(siteUrl) {
  return ['User-agent: *','Disallow: /admin','Disallow: /member','Disallow: /account','Disallow: /login',
    'Disallow: /files','Disallow: /verify','Disallow: /reset','Disallow: /invite','Sitemap: ' + siteUrl + '/sitemap.xml',''].join('\n');
}

export function sitemapXml(siteUrl, store) {
  const published = store.all(`SELECT kind,slug FROM entries WHERE ${visible} AND access='public' AND kind IN ('journal','resources','media')`);
  const events = store.all("SELECT slug FROM events WHERE status='published' AND access='public'");
  const paths = [...publicPaths,...published.map(row => `/${row.kind}/${row.slug}`),...events.map(row => '/events/' + row.slug)];
  return '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    paths.map(path => `<url><loc>${e(siteUrl + path)}</loc></url>`).join('') + '</urlset>';
}

export function publicRoute(ctx) {
  if (ctx.method !== 'GET') return false;
  const { store, url, config, res } = ctx;
  const path = url.pathname;
  if (path === '/sitemap.xml' || path === '/robots.txt') {
    const sitemap = path === '/sitemap.xml';
    res.writeHead(200,{'Content-Type':sitemap ? 'application/xml; charset=utf-8' : 'text/plain; charset=utf-8'});
    res.end(sitemap ? sitemapXml(config.siteUrl,store) : robotsText(config.siteUrl));
    return true;
  }
  if (path === '/') {
    html(ctx,home(ctx,{
      resources:featured(store,'resources'),journal:featured(store,'journal'),media:featured(store,'media'),events:upcoming(store)
    }),{description:store.settings('site_description') || sectionData(store,'hero').body});
  } else if (path === '/about') {
    html(ctx,about(ctx),{title:'About The Builder',description:sectionData(store,'about').body});
  } else if (path === '/circle') {
    html(ctx,circle(ctx),{title:'The Builder’s Circle',description:sectionData(store,'circle').body});
  } else return false;
  return true;
}
