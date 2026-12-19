import { about, button, circle, e, home, intro, notice, paragraphs, sectionData, simple } from './views.mjs';
import { html } from './http.mjs';
import { visible } from './content.mjs';
import { birthdayNote, birthdayNoteOpening, birthdayNotePath, birthdayNoteTitle, registerPath, storyCopy, storyPath, storyTitle, welcomeAddress } from './launch-copy.mjs';

export const publicPaths = ['/','/about','/circle','/journal','/resources','/media','/events','/contact','/privacy',
  '/personal-audit','/stories',birthdayNotePath,welcomeAddress.path,'/terms'];

export function robotsText(siteUrl) {
  return ['User-agent: *','Disallow: /admin','Disallow: /member','Disallow: /account','Disallow: /login',
    'Disallow: /files','Disallow: /verify','Disallow: /reset','Disallow: /invite','Sitemap: ' + siteUrl + '/sitemap.xml',''].join('\n');
}

export function sitemapXml(siteUrl, store, config = {}) {
  const published = store.all(`SELECT kind,slug FROM entries WHERE ${visible} AND access='public' AND kind IN ('journal','resources','media')`);
  const events = store.all("SELECT slug FROM events WHERE status='published' AND access='public'");
  const paths = [...publicPaths.filter(path => path !== '/terms' || config.auditTerms),
    ...(config.birthdayStory ? [storyPath] : []),...published.map(row => `/${row.kind}/${row.slug}`),...events.map(row => '/events/' + row.slug)];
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
    res.end(sitemap ? sitemapXml(config.siteUrl,store,config) : robotsText(config.siteUrl));
    return true;
  }
  if (path === '/') {
    html(ctx,home(ctx),{description:store.settings('site_description') || sectionData(store,'hero').body,image:'/assets/audit-share.png'});
  } else if (path === welcomeAddress.path) {
    html(ctx,intro('Website welcome address',welcomeAddress.title,welcomeAddress.subtitle) +
      `<article class="wrap reading section">${paragraphs(welcomeAddress.opening + '\n\n' + welcomeAddress.body)}</article>`,
      { title:welcomeAddress.title, description:welcomeAddress.subtitle, article:true });
  } else if (path === '/about') {
    html(ctx,about(ctx),{title:'About The Builder',description:sectionData(store,'about').body});
  } else if (path === '/circle') {
    html(ctx,circle(ctx),{title:'The Builder’s Circle',description:sectionData(store,'circle').body});
  } else if (path === '/stories') {
    html(ctx,simple('Stories from my life',
      '<div class="actions">' + button(birthdayNoteTitle,birthdayNotePath,'outline') +
      (config.birthdayStory ? button(storyTitle,storyPath,'outline') : '') + '</div>','Stories'),{title:'Stories'});
  } else if (path === birthdayNotePath) {
    html(ctx,`<article class="birthday-letter"><header class="birthday-letter-header"><div class="wrap">
    <p class="eyebrow"><time datetime="2026-12-13">13 December 2026</time> · Olayinka Oluwadara</p>
    <h1>${e(birthdayNoteTitle)}</h1></div></header>
    <div class="wrap birthday-letter-grid">
    <img src="/assets/portrait-heritage.webp" alt="Olayinka Oluwadara seated in traditional attire" width="900" height="1353">
    <div class="birthday-letter-copy">${paragraphs(birthdayNote)}
    <div class="actions">${button('Explore the January Personal Audit',registerPath,'primary')}
    <a class="text-link" href="/stories">All stories</a></div></div></div></article>`,
    {title:birthdayNoteTitle, description:birthdayNoteOpening, image:'/assets/portrait-heritage.webp', article:true});
  } else if (path === storyPath && config.birthdayStory) {
    html(ctx,simple(storyTitle,paragraphs(storyCopy) +
      button('Explore the January Personal Audit',registerPath,'primary'),'Stories from my life'),{title:storyTitle,article:true});
  } else if (path === '/terms') {
    const copy = config.auditTerms ? paragraphs(config.auditTerms) : notice('The launch terms will be available before registration opens.');
    html(ctx,simple('Terms of use',copy),{title:'Terms of use',privatePage:!config.auditTerms});
  } else return false;
  return true;
}
