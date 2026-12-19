import { auditPath, birthdayNotePath, birthdayNoteTitle, birthdayWeek, faithAndValues, registerPath, storyPath, storyTitle, turningPoints, work } from './launch-copy.mjs';

export const e = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export const slug = value => String(value).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100);
export const link = value => {
  try {
    if (/^\/(?!\/)[a-zA-Z0-9/_\-.]+$/.test(value)) return value;
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
};
export function embed(value) {
  try {
    const url = new URL(link(value));
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    const video = host === 'youtu.be' ? url.pathname.slice(1) :
      ['youtube.com','youtube-nocookie.com'].includes(host) ?
        url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1] : '';
    if (/^[A-Za-z0-9_-]{11}$/.test(video || '')) return 'https://www.youtube-nocookie.com/embed/' + video;
    if (host === 'instagram.com' && /^\/(p|reel)\/[\w-]+\/?$/.test(url.pathname)) {
      return 'https://www.instagram.com' + url.pathname.replace(/\/$/, '') + '/embed/';
    }
    if (host === 'tiktok.com') {
      const id = url.pathname.match(/(?:\/video\/|\/player\/v1\/)(\d+)\/?$/)?.[1];
      if (id) return 'https://www.tiktok.com/player/v1/' + id;
    }
  } catch { /* External links also support non-embed content. */ }
  return '';
}
export const date = value => value ? new Intl.DateTimeFormat('en-NG', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos'
}).format(new Date(value.replace(' ', 'T') + (/^\d{4}-\d{2}-\d{2}T/.test(value) ? '' : 'Z'))) : '';
export const paragraphs = text => String(text || '').trim().split(/\n\s*\n/).filter(Boolean).map(block => {
  if (block.startsWith('## ')) return '<h2>' + e(block.slice(3)) + '</h2>';
  if (block.startsWith('> ')) return '<blockquote>' + e(block.slice(2)) + '</blockquote>';
  if (block.split('\n').every(line => line.startsWith('- '))) return '<ul>' +
    block.split('\n').map(line => '<li>' + e(line.slice(2)) + '</li>').join('') + '</ul>';
  return '<p>' + e(block).replace(/\n/g, '<br>') + '</p>';
}).join('');
export const labels = {
  journal: 'The Builder’s Journal', resources: 'Resources', media: 'Media', teachings: 'The Teachings',
  sessions: 'The Sessions', announcements: 'Announcements'
};
export const nav = [
  ['My Story','/#my-story'], ['My Work','/#work'], ['Coaching & Mentorship','/#coaching'],
  ['Teachings','/media'], ['Stories','/stories'], ['Invite Me','/#invite-me']
];
export const button = (label, href, style = '') => `<a class="button ${style}" href="${e(href)}">${e(label)}</a>`;
const brand = () => `<a class="brand" href="/" aria-label="Olayinka Oluwadara, The Builder"><img src="/assets/olayinka-logo.jpg" alt="Olayinka Oluwadara · The Builder" width="960" height="196"></a>`;
const navLinks = path => nav.map(([name, href]) =>
  `<a href="${href}"${(href === '/' ? path === '/' : path.startsWith(href)) ? ' aria-current="page"' : ''}>${name}</a>`).join('');
export const field = (label, name, value = '', options = {}) =>
  `<label class="field"><span>${e(label)}</span><input name="${e(name)}" type="${e(options.type || 'text')}" value="${options.type === 'password' || options.type === 'file' ? '' : e(value)}" ${options.required ? 'required' : ''} ${options.attrs || ''}></label>`;
export const area = (label, name, value = '', required = false) =>
  `<label class="field"><span>${e(label)}</span><textarea name="${e(name)}" rows="5" ${required ? 'required' : ''}>${e(value)}</textarea></label>`;
export const select = (label, name, options, selected = '') =>
  `<label class="field"><span>${e(label)}</span><select name="${e(name)}">${options.map(option => {
    const [value, text] = Array.isArray(option) ? option : [option, option];
    return `<option value="${e(value)}"${value === selected ? ' selected' : ''}>${e(text)}</option>`;
  }).join('')}</select></label>`;
export const check = (label, name, on = false, required = false) =>
  `<label class="check"><input type="checkbox" name="${e(name)}" value="1"${on ? ' checked' : ''}${required ? ' required' : ''}><span>${e(label)}</span></label>`;
export const post = (csrf, action, body, label, extra = '') =>
  `<form class="form" method="post" action="${e(action)}" ${extra}><input type="hidden" name="_csrf" value="${e(csrf)}">${body}<button class="button primary" type="submit">${e(label)}</button></form>`;
export const hidden = (name, value) => `<input type="hidden" name="${e(name)}" value="${e(value)}">`;
export const empty = content => `<p class="empty">${e(content)}</p>`;

export function pageMetadata(ctx, options = {}) {
  const { title = '', description = 'Build People. Build Systems. Build Legacy.', image = '', privatePage = false } = options;
  const fullTitle = title ? `${title} | Olayinka Oluwadara` : 'Olayinka Oluwadara | Build People. Build Systems. Build Legacy.';
  const canonical = ctx.config.siteUrl + ctx.url.pathname;
  const shareImage = new URL(link(image) || '/assets/olayinka-logo-original.png', ctx.config.siteUrl).href;
  return { fullTitle, canonical, description, shareImage, privatePage, article: Boolean(options.article) };
}

export const personSchema = siteUrl => JSON.stringify({
  '@context': 'https://schema.org', '@type': 'Person', name: 'Olayinka Oluwadara',
  alternateName: 'The Builder', url: siteUrl
}).replace(/</g, '\\u003c');

export function layout(ctx, content, options = {}) {
  const homepage = ctx.url.pathname === '/';
  const { fullTitle, canonical, description, shareImage, privatePage, article } = pageMetadata(ctx,options);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(fullTitle)}</title><meta name="description" content="${e(description)}">
${privatePage ? '<meta name="robots" content="noindex,nofollow">' : `<link rel="canonical" href="${e(canonical)}">`}
<meta property="og:type" content="${article ? 'article' : 'website'}"><meta property="og:title" content="${e(fullTitle)}">
<meta property="og:description" content="${e(description)}"><meta property="og:url" content="${e(canonical)}"><meta property="og:image" content="${e(shareImage)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${e(fullTitle)}"><meta name="twitter:description" content="${e(description)}"><meta name="twitter:image" content="${e(shareImage)}">
<link rel="icon" type="image/png" href="/assets/icon.png"><link rel="stylesheet" href="/assets/site.css?v=14">
${homepage ? `<script type="application/ld+json">${personSchema(ctx.config.siteUrl)}</script>` : ''}
</head><body${homepage ? ' class="home-page"' : ''}>
<a class="skip" href="#main">Skip to content</a>
<header class="site-header"><div class="wrap head-inner">${brand()}<nav class="desktop-nav" aria-label="Primary navigation">${navLinks(ctx.url.pathname)}</nav>
<div class="header-actions">${button('Register interest',registerPath,'primary')}</div>
<details class="mobile-nav"><summary>Menu <span aria-hidden="true">☰</span></summary><nav aria-label="Mobile navigation">${navLinks(ctx.url.pathname)}<a href="${registerPath}">January audit</a></nav></details>
</div></header>
<main id="main">${content}</main>
<footer class="site-footer"><div class="wrap footer-grid"><div>${brand()}<p>Build People. Build Systems. Build Legacy.</p></div>
<div><p class="footer-label">Explore</p><nav aria-label="Footer navigation">${navLinks(ctx.url.pathname)}</nav></div>
<div><p class="footer-label">Connect</p><nav aria-label="Contact and account"><a href="/contact">Contact</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/account">My account</a>${ctx.user && ctx.user.role !== 'user' ? '<a href="/admin">Administration</a>' : ''}</nav></div>
</div><div class="wrap footer-bottom"><span>© ${new Date().getFullYear()} Olayinka Oluwadara</span><a href="#main">Back to top</a></div></footer>
</body></html>`;
}
export const intro = (eyebrow, title, summary = '') =>
  `<section class="page-intro"><div class="wrap"><p class="eyebrow">${e(eyebrow)}</p><h1>${e(title)}</h1>${summary ? `<p class="intro-summary">${e(summary)}</p>` : ''}</div></section>`;
export const simple = (title, body, label = 'The Builder') => intro(label, title) + `<section class="wrap reading section">${body}</section>`;
export const notice = (message, error = false) => `<p class="notice${error ? ' error' : ''}" role="${error ? 'alert' : 'status'}">${e(message)}</p>`;
export const sectionHeading = (eyebrow, title, copy = '') =>
  `<p class="eyebrow">${e(eyebrow)}</p><h2>${e(title)}</h2>${copy ? `<p class="section-copy">${e(copy)}</p>` : ''}`;
export function entryCard(item, base = '/' + item.kind) {
  return `<article class="entry-card">${link(item.image) ? `<img src="${e(link(item.image))}" alt="${e(item.image_alt)}" loading="lazy">` : ''}
<p class="eyebrow">${e(item.category || labels[item.kind] || 'Events')}</p><h3><a href="${base}/${e(item.slug)}">${e(item.title)}</a></h3>
<p>${e(item.excerpt)}</p>${(item.starts || item.published_at) ? `<time>${date(item.starts || item.published_at)}</time>` : ''}</article>`;
}
const cardGrid = (entries, fallback, base) => entries.length ?
  `<div class="entry-grid">${entries.map(item => entryCard(item, base)).join('')}</div>` : empty(fallback);
export const sections = {
  hero: ['Build People.\nBuild Systems.\nBuild Legacy.', 'I’m an engineer, entrepreneur, pastor and storyteller. I help people make room for what matters most and build teams that can carry a vision beyond them.'],
  philosophy: ['What we build should outlast us.', 'Building begins with the person, takes shape through systems, and finds its measure in what endures. The Builder brings these commitments together through faith, leadership, and disciplined practice.'],
  about: ['Meet Olayinka Oluwadara.', 'Olayinka Oluwadara is The Builder. This platform brings together his work on the formation of people, the design of systems, and the stewardship of legacy.'],
  circle: ['The Builder’s Circle', 'An exclusive mentorship community for people committed to growing in conviction, leading with discipline, and building work that endures.'],
  faith: ['Faith and formation', 'An exploration of the convictions that anchor a life and shape the way we serve.'],
  people: ['Leadership and people', 'Consider what it takes to develop people who can carry responsibility with clarity and care.'],
  systems: ['Systems and stewardship', 'Pay attention to the habits and structures that allow good work to continue beyond its founder.'],
  journey: ['What building has taught me', turningPoints],
  ministry: ['Faith and ministry', faithAndValues],
  contributions: ['Work and contributions', work.map(([,name,body])=>`## ${name}\n\n${body}`).join('\n\n')],
  principles: ['Personal principles', 'Make room for what matters most and equip others to carry the work forward.']
};
export const sectionData = (store, key) => store.get('SELECT * FROM page_sections WHERE key=?', key) ||
  { title: sections[key][0], body: sections[key][1], image: '' };

const teachingClips = [
  { id: 'C4_RvbWL9zK', title: 'What you negotiate', topic: 'Career', cover: 'what-you-negotiate', width: 410, height: 231 },
  { id: 'C5CBzBWLpdj', title: 'Learn to increase your value', topic: 'Personal growth', cover: 'learn-to-increase-your-value', width: 360, height: 640 },
  { id: 'DC7F0jjIWL7', title: 'Ambassador or prodigal son?', topic: 'Faith', cover: 'ambassador-or-prodigal', width: 361, height: 640 },
  { id: 'C_H9X2ap7Sx', title: 'How much experience do you have?', topic: 'Career', cover: 'years-of-experience', width: 480, height: 640 },
  { id: 'Czk5bjpIW28', title: 'The punctuation of life', topic: 'Gethsemane series', cover: 'punctuation-of-life', width: 360, height: 640 }
];

function teachingGallery() {
  return `<section class="section teaching-section" id="teachings" aria-labelledby="teaching-title"><div class="wrap">
  <div class="teaching-heading">
    <div><h2 id="teaching-title">Watch the teachings</h2><p>Short talks on faith, work, and personal growth.</p></div>
    <a class="text-link" href="https://www.instagram.com/the_oluwadarasimi/" target="_blank" rel="noopener noreferrer">More on Instagram <span aria-hidden="true">↗</span></a>
  </div>
  <ul class="teaching-grid" role="list">${teachingClips.map(({ id, title, topic, cover, width, height }) => `<li>
    <a class="teaching-card" href="https://www.instagram.com/reel/${id}/" target="_blank" rel="noopener noreferrer" aria-label="${e(title)} on Instagram (opens in a new tab)">
      <div class="teaching-cover"><img src="/assets/teaching/${cover}.jpg" alt="" width="${width}" height="${height}" loading="lazy" decoding="async"></div>
      <div class="teaching-caption"><p class="eyebrow">${e(topic)}</p><h3>${e(title)}</h3></div>
      <span class="teaching-link-icon" aria-hidden="true">↗</span>
    </a>
  </li>`).join('')}</ul>
  </div></section>`;
}

export function home(ctx) {
  const pick = name => sectionData(ctx.store, name);
  const hero = pick('hero');
  const portrait = link(hero.image);
  const storyImage = link(pick('about').image);
  const celebrating = birthdayWeek();
  const tiles = [
    ['Personal Audit Coaching', auditPath, '/assets/portrait-editorial.webp', 'Review your year and make a 90-day plan.'],
    ['My Story', '#my-story', storyImage || '/assets/portrait-story-profile.webp', 'The experiences that shaped how I build.'],
    ['Stories', '/stories', '/assets/portrait-heritage.webp', 'Personal notes on faith, work and family.'],
    ['Invite Me to Speak', '#invite-me', '/assets/portrait-seated.webp', 'Speaking topics and invitations.'],
  ];
  return `<section class="launch-hero">
  <div class="launch-portrait"><img ${portrait
    ? `src="${e(portrait)}" alt="Portrait of Olayinka Oluwadara"`
    : 'src="/assets/portrait-cream-1536.webp" srcset="/assets/portrait-cream-640.webp 640w, /assets/portrait-cream-1024.webp 1024w, /assets/portrait-cream-1536.webp 1536w" sizes="100vw" alt="Olayinka Oluwadara in a cream suit"'} fetchpriority="high"></div>
  <div class="launch-hero-copy">
    <p class="eyebrow">Olayinka Oluwadara</p>
    <h1>${hero.title.split('\n').map(line=>`<span>${e(line)}</span>`).join('\n')}</h1>
    <p>${e(hero.body)}</p>
    <div class="actions">${celebrating
      ? `<a class="button primary" href="${birthdayNotePath}" data-birthday-note>Open my birthday note <span aria-hidden="true">↗</span></a>`
      : button('Register interest in the January Personal Audit',registerPath,'primary')}
    <a class="text-link" href="#my-story">Read my story</a></div>
  </div>
  <aside class="launch-next" aria-label="Upcoming programme">
  <p class="eyebrow">Next · January 2027</p>
  <a class="launch-next-card" href="${celebrating ? registerPath : auditPath}" aria-label="${celebrating ? 'Register interest in the January Personal Audit' : 'Explore Personal Audit Coaching'}">
  <img src="/assets/audit-share.png" alt="" width="1200" height="630"><span aria-hidden="true">↗</span></a>
  </aside>
  </section>
  <section class="home-explore" aria-labelledby="home-explore-title">
  <h2 id="home-explore-title">Explore The Builder</h2>
  <div data-explore-rail><ul class="home-explore-list" role="list">
  ${tiles.map(([title,href,photo,description])=>`<li><a href="${e(href)}">
  <div class="home-explore-picture"><img src="${e(photo)}" alt="" loading="lazy" decoding="async"></div>
  <div class="home-explore-caption"><h3>${e(title)}</h3><p>${e(description)}</p></div>
  <span class="home-explore-arrow" aria-hidden="true">↗</span></a></li>`).join('')}
  </ul></div></section>
  ${teachingGallery()}
  <section class="section launch-programme" id="coaching"><div class="wrap split"><div>
  ${sectionHeading('January 2027 · Personal Audit Coaching','If I looked at your calendar, what would it tell me you value?')}
  </div><div class="launch-programme-copy">
  <p>Before you fill another year with goals, take an honest look at the one you’ve lived. We’ll examine how you spent your time, what kept getting pushed aside and which responsibilities you can share. Then you’ll draw up a plan for the next 90 days.</p>
  ${button('Explore the Personal Audit','/personal-audit','primary')}
  <details class="editorial-disclosure"><summary>Coaching &amp; mentorship</summary><p>Structured coaching starts with a specific question and a change you can practise. Mentorship is a longer conversation about judgement, character and responsibility. I’ll share details of future mentorship opportunities here.</p></details>
  </div></div></section>
  <section class="section" id="my-story"><div class="wrap launch-story-grid"><img src="${e(storyImage || '/assets/portrait-story-profile.webp')}" alt="${storyImage ? 'Portrait of Olayinka Oluwadara' : 'Olayinka Oluwadara in profile wearing traditional attire'}" loading="lazy" decoding="async">
  <div class="launch-story-copy">${sectionHeading('My Story','What building has taught me','I started out learning how pumps and motors work. Today, some of my hardest questions are about people.')}
  ${paragraphs(pick('journey').body)}${paragraphs(pick('ministry').body)}
  <a class="text-link" href="/about">Read the full biography <span aria-hidden="true">↗</span></a></div></div></section>
  <section class="section work launch-work" id="work"><div class="wrap">${sectionHeading('My Work','Engineering, creative work and ministry')}
  <div class="launch-work-list">${work.map(([area,name,body])=>`<article><div><p class="eyebrow">${area}</p><h3>${name}</h3></div><p>${body}</p></article>`).join('')}</div></div></section>
  ${!celebrating || ctx.config.birthdayStory ? `<section class="section launch-feature"><div class="wrap split"><div>
  ${sectionHeading('Stories from my life',ctx.config.birthdayStory ? storyTitle : birthdayNoteTitle)}
  <p>${ctx.config.birthdayStory ? 'What are you trying to protect, and what might your plan cost the very people you’re doing it for?' : 'On the people who gave me their time, asked difficult questions and trusted me with responsibility.'}</p>
  <div class="actions">${button(ctx.config.birthdayStory ? 'Read the chapter' : 'Read the note',ctx.config.birthdayStory ? storyPath : birthdayNotePath,'outline')}
  <a class="text-link" href="/stories">Browse all stories <span aria-hidden="true">↗</span></a></div></div>
  <img class="launch-heritage" src="/assets/portrait-heritage.webp" alt="Olayinka Oluwadara in traditional attire" loading="lazy" decoding="async"></div></section>` : ''}
  <section class="section launch-invite" id="invite-me"><div class="wrap split"><div>
  ${sectionHeading('Invite Me','Invite me to speak','I speak to teams, churches and young adults about building people, making difficult choices and living out faith in everyday work.')}
  ${button('Send an invitation','/contact?topic=speaking','primary')}</div><div>
  <h3>Speaking topics</h3><ul class="speaking-topics"><li>When every decision comes back to you</li><li>What fear taught me about provision</li><li>Faith and the decisions we make on Monday morning</li></ul></div></div></section>`;
}
export function about(ctx) {
  const first = sectionData(ctx.store,'about');
  const customImage = link(first.image);
  return intro('About The Builder', first.title, first.body) +
    `<div class="wrap about-portraits">
      <div class="about-portrait-lead"><img src="${e(customImage || '/assets/portrait-seated.webp')}"
        alt="${customImage ? 'Portrait of Olayinka Oluwadara' : 'Olayinka Oluwadara seated on a wooden stool in a brown blazer'}" decoding="async"></div>
      <div class="about-portrait-secondary">
        <blockquote>Building People.<br>Building Systems.<br>Building Legacy.</blockquote>
        <img src="/assets/portrait-heritage.webp" alt="Olayinka Oluwadara seated in striped traditional attire, holding a cane" loading="lazy" decoding="async">
      </div>
    </div>` +
    `<div class="wrap reading section">${['journey','philosophy','ministry','systems','contributions','principles'].map(key => {
      const item = sectionData(ctx.store,key);
      return `<section class="bio-section"><h2>${e(item.title)}</h2>${paragraphs(item.body)}</section>`;
    }).join('')}</div>`;
}
export const pillars = [
  ['The Teachings','Recorded teachings, structured lessons, and materials for deliberate study.'],
  ['The Library','A curated collection of documents, audio, video, and research resources.'],
  ['The Sessions','Mentorship sessions, facilitated discussions, and member gatherings.'],
  ['The Community','Private spaces for members to ask questions, exchange ideas, and develop their practice.']
];
export function circle(ctx) {
  const item = sectionData(ctx.store,'circle');
  const mode = ctx.store.settings('membership_mode','application');
  const process = {
    open:'Register and verify your email to activate membership.',
    application:'Create an account, verify your email, and submit an application for review.',
    invitation:'Create and verify an account using the email address on your invitation, then redeem your link.',
    paid:'Create and verify an account, submit an application, and follow the payment instructions shared by the membership team.'
  }[mode];
  return intro('An exclusive mentorship community',item.title,item.body) +
    `<section class="section"><div class="wrap split"><div>${sectionHeading('Membership','Build people. Build systems. Build legacy.')}</div><div>
    <p>The Circle is designed for people who are taking responsibility for the growth of others, the health of their institutions, and the work they will leave behind.</p>
    ${button('Membership access','/member','primary')}</div></div></section>
    <section class="section journal-band"><div class="wrap">${sectionHeading('Inside the Circle','Four pillars of membership')}<div class="thought-grid four">
    ${pillars.map(([title,body]) => `<article><h3>${title}</h3><p>${body}</p></article>`).join('')}</div></div></section>
    <section class="section"><div class="wrap split"><div>${sectionHeading('How to join','Membership access',process)}${button(ctx.user ? 'Open my membership' : 'Create an account',ctx.user ? '/member' : '/register','primary')}</div>
    <div><h2>Common questions</h2><details><summary>Who can read member content?</summary><p>The private library, teachings, and discussions are available to members with active access.</p></details>
    <details><summary>Where can I check my status?</summary><p>Sign in and visit the membership overview to see your application or membership status.</p></details>
    <details><summary>Where do members find sessions?</summary><p>Upcoming sessions and private events appear under Sessions and Events in the member area.</p></details></div></div></section>`;
}
export function filters(action, params, categoryOptions = [], extra = '') {
  return `<form class="filters" method="get" action="${e(action)}">${field('Search','q',params.get('q'),{type:'search',attrs:'placeholder="Search by title or keyword"'})}
${categoryOptions.length ? select('Category','category',[['','All categories'],...categoryOptions],params.get('category') || '') : ''}${extra}<button class="button outline" type="submit">Apply filters</button></form>`;
}
export function paging(path, query, page, more) {
  function href(next) {
    const params = new URLSearchParams(query);
    params.set('page',next);
    return path + '?' + params;
  }
  return page > 1 || more ? `<nav class="paging" aria-label="Pagination">${page > 1 ? button('Previous',href(page-1),'outline') : ''}
<span>Page ${page}</span>${more ? button('Next',href(page+1),'outline') : ''}</nav>` : '';
}
export function collection(ctx, kind, data, base = '/' + kind, includeIntro = true) {
  const summary = { journal:'Essays and reflections on faith, leadership, systems, and what endures.',
    resources:'Study materials, documents, recordings, and other resources for putting ideas into practice.',
    media:'Talks, interviews, podcasts, and recorded appearances.' };
  return (includeIntro ? intro('The Builder',labels[kind],summary[kind]) : '') +
    (includeIntro && kind === 'media' ? teachingGallery() : '') +
    `<section${includeIntro ? ' class="section wrap"' : ''}>${includeIntro && kind === 'media' ? '<h2>Media archive</h2>' : ''}${filters(base,ctx.url.searchParams,data.categories,
      kind === 'resources' ? select('Format','type',[['','All formats'],['document','Documents'],['audio','Audio'],['video','Video'],['image','Images'],['link','External links']],ctx.url.searchParams.get('type') || '') : '')}
    ${cardGrid(data.items,'No published items match this view.',base)}${paging(base,ctx.url.searchParams,data.page,data.more)}</section>`;
}
export function entryDetail(ctx, item, related, base = '/' + item.kind, preview = false, includeIntro = true) {
  const external = link(item.link);
  const frame = embed(external);
  const assetPath = item.asset_id ? (preview ? '/admin/assets/' : '/files/') + item.asset_id : '';
  const player = item.mime?.startsWith('audio/') ? 'audio' : item.mime?.startsWith('video/') ? 'video' : '';
  const path = ctx.config.siteUrl + '/' + item.kind + '/' + item.slug;
  return (includeIntro ? intro(item.category || labels[item.kind],item.title,item.excerpt) : '') +
    `<article class="${includeIntro ? 'wrap reading section' : 'reading'}">${!includeIntro && item.excerpt ? `<p>${e(item.excerpt)}</p>` : ''}${preview ? notice('Editorial preview') : ''}
    <p class="article-meta">${[item.author, date(item.published_at)].filter(Boolean).map(e).join(' · ')}</p>
    ${link(item.image) ? `<img class="article-image" src="${e(link(item.image))}" alt="${e(item.image_alt)}">` : ''}
    ${paragraphs(item.body)}
    ${frame ? `<iframe class="embed" title="${e(item.title)}" src="${e(frame)}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>` : ''}
    ${assetPath && player ? `<${player} controls preload="metadata" src="${assetPath}"></${player}>` : ''}
    ${assetPath && item.mime?.startsWith('image/') ? `<img class="article-image" src="${assetPath}" alt="${e(item.title)}">` : ''}
    <div class="actions">${assetPath ? button('Download file',assetPath + '?download=1','outline') : ''}
    ${external ? button('Open original source',external,'outline') : ''}
    ${item.kind === 'journal' && !preview && item.access === 'public' ? button('Share by email','mailto:?subject=' + encodeURIComponent(item.title) + '&body=' + encodeURIComponent(path),'outline') : ''}</div>
    ${item.tags?.length ? `<p class="article-meta">Topics: ${item.tags.map(tag => `<a href="${base}?q=${encodeURIComponent(tag)}">${e(tag)}</a>`).join(', ')}</p>` : ''}</article>
    ${related.length ? `<section class="section wrap"><h2>Related reading</h2>${cardGrid(related,'',base)}</section>` : ''}`;
}
