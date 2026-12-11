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
  ['Home','/'], ['About','/about'], ['The Circle','/circle'], ['Journal','/journal'],
  ['Resources','/resources'], ['Events','/events'], ['Media','/media']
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

const newsletter = ({ csrf, config }) => `<section class="newsletter"><div class="wrap newsletter-grid"><div><p class="eyebrow">The Builder’s Letter</p><h2>Stay in the conversation.</h2><p>Occasional essays, resources, and invitations from The Builder.</p></div>
${config.publicOnly ? '<p>Online subscriptions are currently unavailable.</p>' : post(csrf, '/subscribe', field('Email address','email','',{type:'email', required:true, attrs:'autocomplete="email" placeholder="you@example.com"'}) + check('I agree to receive The Builder’s Letter. I can unsubscribe at any time.','consent',false,true), 'Subscribe')}</div></section>`;

export function pageMetadata(ctx, options = {}) {
  const { title = '', description = 'Building People. Building Systems. Building Legacy.', image = '', privatePage = false } = options;
  const fullTitle = title ? `${title} | Olayinka Oluwadara` : 'Olayinka Oluwadara | The Builder';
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
<link rel="icon" type="image/png" href="/assets/icon.png"><link rel="stylesheet" href="/assets/site.css?v=7">
${homepage ? `<script type="application/ld+json">${personSchema(ctx.config.siteUrl)}</script>` : ''}
</head><body${homepage ? ' class="home-page"' : ''}>
<a class="skip" href="#main">Skip to content</a>
<header class="site-header"><div class="wrap head-inner">${brand()}<nav class="desktop-nav" aria-label="Primary navigation">${navLinks(ctx.url.pathname)}</nav>
<div class="header-actions">${button(ctx.user ? 'My account' : 'Member access',ctx.user ? '/account' : '/login','header-button')}</div>
<details class="mobile-nav"><summary>Menu <span aria-hidden="true">☰</span></summary><nav aria-label="Mobile navigation">${navLinks(ctx.url.pathname)}<a href="${ctx.user ? '/account' : '/login'}">${ctx.user ? 'My account' : 'Member access'}</a></nav></details>
</div></header>
<main id="main">${content}</main>
<footer class="site-footer"><div class="wrap footer-grid"><div>${brand()}<p>Building People. Building Systems. Building Legacy.</p></div>
<div><p class="footer-label">Explore</p><nav aria-label="Footer navigation">${navLinks(ctx.url.pathname)}</nav></div>
<div><p class="footer-label">Connect</p><nav aria-label="Contact and account"><a href="/contact">Contact</a><a href="/privacy">Privacy</a><a href="/account">My account</a>${ctx.user && ctx.user.role !== 'user' ? '<a href="/admin">Administration</a>' : ''}</nav></div>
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
  hero: ['Building People.\nBuilding Systems.\nBuilding Legacy.', 'On faith, leadership, and the systems that carry good work across generations.'],
  philosophy: ['What we build should outlast us.', 'Building begins with the person, takes shape through systems, and finds its measure in what endures. The Builder brings these commitments together through faith, leadership, and disciplined practice.'],
  about: ['Meet Olayinka Oluwadara.', 'Olayinka Oluwadara is The Builder. This platform brings together his work on the formation of people, the design of systems, and the stewardship of legacy.'],
  circle: ['The Builder’s Circle', 'An exclusive mentorship community for people committed to growing in conviction, leading with discipline, and building work that endures.'],
  faith: ['Faith and formation', 'An exploration of the convictions that anchor a life and shape the way we serve.'],
  people: ['Leadership and people', 'Consider what it takes to develop people who can carry responsibility with clarity and care.'],
  systems: ['Systems and stewardship', 'Pay attention to the habits and structures that allow good work to continue beyond its founder.'],
  journey: ['Background and journey', 'Biography placeholder. A verified account of Olayinka’s background and journey will appear here.'],
  ministry: ['Faith and ministry', 'Biography placeholder. Verified information about Olayinka’s faith and ministry work will appear here.'],
  contributions: ['Work and contributions', 'Biography placeholder. Verified details on Olayinka’s work and areas of contribution will appear here.'],
  principles: ['Personal principles', 'Biography placeholder. Olayinka’s own statement of principles and values will appear here.']
};
export const sectionData = (store, key) => store.get('SELECT * FROM page_sections WHERE key=?', key) ||
  { title: sections[key][0], body: sections[key][1], image: '' };

export function home(ctx, data) {
  const pick = name => sectionData(ctx.store, name);
  const hero = pick('hero');
  const philosophy = pick('philosophy');
  const about = pick('about');
  const circle = pick('circle');
  const heroImage = link(hero.image);
  return `<section class="hero"><div class="wrap hero-layout">
<div class="hero-copy"><p class="eyebrow hero-kicker">Olayinka Oluwadara <span></span> The Builder</p>
<h1>${hero.title.split('\n').map((line,index) => `<span class="${index === 2 ? 'gold-line' : ''}">${e(line)}</span>`).join('')}</h1>
<p class="hero-description">${e(hero.body)}</p>
<div class="actions">${button('Explore my work','#work','primary')}${button('Enter The Builder’s Circle','/circle','outline')}</div></div>
</div>
<div class="hero-visual${heroImage ? ' hero-visual--custom' : ''}"><img class="hero-portrait" src="${e(heroImage || '/assets/portrait-hero.webp')}"
  ${heroImage ? '' : 'srcset="/assets/portrait-hero-mobile.webp 480w, /assets/portrait-hero.webp 960w" sizes="(max-width: 640px) 143vw, (max-width: 960px) 66vw, 76vw"'}
  alt="${heroImage ? 'Portrait of Olayinka Oluwadara' : 'Olayinka Oluwadara in a brown blazer'}" fetchpriority="high"></div>
<a class="hero-scroll" href="#philosophy" aria-label="Scroll to the philosophy"></a>
</section>
<section class="section philosophy" id="philosophy"><div class="wrap split"><div>${sectionHeading('The philosophy', philosophy.title)}</div><div class="philosophy-copy">${paragraphs(philosophy.body)}<a class="text-link" href="/about">Read about The Builder</a></div></div></section>
<section class="section about-band"><div class="wrap feature-split">
<div class="about-band-photo"><img src="${e(link(about.image) || '/assets/portrait-editorial.webp')}" alt="Portrait of Olayinka Oluwadara" loading="lazy" decoding="async"></div>
<div>${sectionHeading('About', about.title, about.body)}${button('About Olayinka','/about','outline')}</div></div></section>
<section class="section work" id="work"><div class="wrap">${sectionHeading('Ideas & practice','Areas of work')}
<div class="thought-grid">${['faith','people','systems'].map(key => {
  const item = pick(key);
  return `<article><h3>${e(item.title)}</h3><p>${e(item.body)}</p></article>`;
}).join('')}</div></div></section>
<section class="section"><div class="wrap"><div class="section-top">${sectionHeading('The library','Teachings & resources')}${button('Browse resources','/resources','outline')}</div>
${cardGrid(data.resources,'Published resources will appear here.')}</div></section>
<section class="circle-band section"><div class="wrap split"><div>${sectionHeading('An exclusive mentorship community',circle.title)}</div>
<div>${paragraphs(circle.body)}${button('Discover the Circle','/circle','primary')}</div></div></section>
<section class="section"><div class="wrap"><div class="section-top">${sectionHeading('Gatherings','Upcoming events')}${button('View events','/events','outline')}</div>
${cardGrid(data.events,'There are no upcoming events.','/events')}</div></section>
<section class="section journal-band"><div class="wrap"><div class="section-top">${sectionHeading('Essays & reflections','The Builder’s Journal')}${button('Read the Journal','/journal','outline')}</div>
${cardGrid(data.journal,'Published essays will appear here.')}</div></section>
<section class="section"><div class="wrap"><div class="section-top">${sectionHeading('Watch & listen','Selected media')}${button('Explore media','/media','outline')}</div>
${cardGrid(data.media,'Published talks and appearances will appear here.')}</div></section>
${newsletter(ctx)}
<section class="section final-invitation"><div class="wrap split"><h2>Come build with us.</h2><div>${button('Explore the Circle','/circle','outline')}${button('Get in touch','/contact','outline')}</div></div></section>`;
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
    `<section${includeIntro ? ' class="section wrap"' : ''}>${filters(base,ctx.url.searchParams,data.categories,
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
