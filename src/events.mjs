import { randomBytes } from 'node:crypto';
import { canAccess, digest, now } from './security.mjs';
import { area, button, date, e, empty, entryCard, field, filters, hidden, intro, link, paragraphs, post, select, simple } from './views.mjs';
import { email, fail, form, html, message, redirect, value } from './http.mjs';
import { memberGuard, memberPage } from './accounts.mjs';

export const activeStatuses = "('confirmed','attended')";
export const eventDate = value => new Intl.DateTimeFormat('en-NG',{dateStyle:'long',timeStyle:'short',timeZone:'Africa/Lagos'}).format(new Date(value)) + ' WAT';
export const eventCount = (store,id) => store.get(`SELECT count(*) AS n FROM registrations WHERE event_id=? AND status IN ${activeStatuses}`,id).n;
export const hasSpace = (store,event) => !event.capacity || eventCount(store,event.id) < event.capacity;
export function upcoming(store) {
  return store.all(`SELECT * FROM events WHERE status='published' AND access='public' AND starts>=? ORDER BY starts LIMIT 3`,now());
}
function registrationText(status) {
  return {confirmed:'Your place is confirmed.',pending:'Your request is awaiting approval.',waitlisted:'You have been added to the waitlist.',
    cancelled:'Your registration has been cancelled.',rejected:'Your request was declined.',attended:'Your attendance has been recorded.'}[status];
}
export function notifyRegistration(ctx, event, registration, cancelKey = '') {
  const {store,config} = ctx;
  const online = registration.status === 'confirmed' && link(event.online_url) ? '\nJoin online: ' + link(event.online_url) : '';
  const cancel = cancelKey ? '\nManage your registration: ' + config.siteUrl + '/events/cancel?token=' + cancelKey : '';
  store.mail(registration.email,'Event registration · ' + event.title,
    `${registrationText(registration.status)}\n\n${event.title}\n${eventDate(event.starts)}${online}${cancel}`);
}
export function promoteWaitlist(ctx, event) {
  if (!hasSpace(ctx.store,event) || event.starts <= now() || event.status !== 'published') return;
  const next = ctx.store.get("SELECT * FROM registrations WHERE event_id=? AND status='waitlisted' ORDER BY created_at,id LIMIT 1",event.id);
  if (!next) return;
  const status = event.approval ? 'pending' : 'confirmed';
  const key = randomBytes(32).toString('base64url');
  ctx.store.run('UPDATE registrations SET status=?,cancel_token=? WHERE id=?',status,digest(key),next.id);
  notifyRegistration(ctx,event,{...next,status},key);
}
function eventCalendar(ctx, items, base) {
  const raw = ctx.url.searchParams.get('month') || '';
  const localNow = new Date(Date.now()+3600000).toISOString().slice(0,7);
  const month = /^20\d\d-(0[1-9]|1[0-2])$/.test(raw) ? raw : localNow;
  const [year, index] = month.split('-').map(Number);
  const first = new Date(Date.UTC(year,index-1,1));
  const days = new Date(Date.UTC(year,index,0)).getUTCDate();
  const offset = (first.getUTCDay()+6)%7;
  const monthHref = delta => {
    const date = new Date(Date.UTC(year,index-1+delta,1)).toISOString().slice(0,7);
    const params = new URLSearchParams(ctx.url.searchParams);
    params.set('month',date);
    return base + '?' + params;
  };
  const cells = [...Array(offset)].map(() => '<div class="blank" aria-hidden="true"></div>');
  for (let day = 1; day <= days; day++) {
    const key = month + '-' + String(day).padStart(2,'0');
    cells.push(`<div><time datetime="${key}">${day}</time>${items.filter(item => new Date(Date.parse(item.starts)+3600000).toISOString().slice(0,10) === key)
      .map(item => `<a href="/events/${item.slug}">${e(item.title)}</a>`).join('')}</div>`);
  }
  const heading = new Intl.DateTimeFormat('en-NG',{month:'long',year:'numeric',timeZone:'UTC'}).format(first);
  return `<div class="actions">${button('Previous month',monthHref(-1),'outline')}${button('Next month',monthHref(1),'outline')}</div>
  <h2>${heading}</h2><div class="calendar" aria-label="${heading}">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day => `<div class="weekday">${day}</div>`).join('')}${cells.join('')}</div>`;
}
function eventList(ctx, inside) {
  const {store,url} = ctx;
  const base = inside ? '/member/events' : '/events';
  const scope = inside ? "access IN ('public','registered','member')" :
    ctx.user?.verified_at ? "access IN ('public','registered')" : "access='public'";
  const category = url.searchParams.get('category') || '';
  const term = (url.searchParams.get('q') || '').slice(0,120);
  const view = url.searchParams.get('view') || 'upcoming';
  const categories = store.all(`SELECT DISTINCT category FROM events WHERE status='published' AND ${scope} AND category!='' ORDER BY category`).map(row => row.category);
  const eventItems = store.all(`SELECT * FROM events WHERE status='published' AND ${scope}
    AND (?='' OR category=?) AND (?='' OR instr(lower(title || ' ' || excerpt),lower(?)))
    AND (?='calendar' OR (?='past' AND starts<?) OR (? NOT IN ('calendar','past') AND starts>=?))
    ORDER BY CASE WHEN ?='past' THEN starts END DESC,starts`,category,category,term,term,view,view,now(),view,now(),view);
  return filters(base,url.searchParams,categories,select('View','view',[['upcoming','Upcoming'],['past','Past'],['calendar','Calendar']],view)) +
    (view === 'calendar' ? eventCalendar(ctx,eventItems,base) : eventItems.length ?
      `<div class="entry-grid">${eventItems.map(event => entryCard(event,'/events')).join('')}</div>` : empty('There are no events in this view.'));
}
export async function events(ctx) {
  const {store,url,method,user,membership,csrf} = ctx;
  const path = url.pathname;
  if (path === '/events' || path === '/member/events') {
    if (method !== 'GET') return false;
    const inside = path === '/member/events';
    if (inside && !memberGuard(ctx)) return true;
    if (inside) memberPage(ctx,'Events',eventList(ctx,true));
    else html(ctx,intro('Gatherings','Events','Conferences, workshops, and sessions for people building with purpose.') +
      '<section class="wrap section">' + eventList(ctx,false) + '</section>',{title:'Events'});
    return true;
  }
  if (path === '/events/cancel') {
    const data = method === 'POST' ? await form(ctx) : url.searchParams;
    const raw = value(data,'token',100,true);
    const registration = store.get('SELECT * FROM registrations WHERE cancel_token=?',digest(raw));
    if (!registration) fail(404,'This registration link could not be found.');
    const event = store.get('SELECT * FROM events WHERE id=?',registration.event_id);
    if (method === 'POST') {
      store.transaction(() => {
        const current = store.get('SELECT * FROM registrations WHERE id=? AND cancel_token=?',registration.id,digest(raw));
        if (!current || !['confirmed','waitlisted','pending'].includes(current.status) || event.starts <= now()) {
          fail(409,'This registration can no longer be cancelled.');
        }
        store.run("UPDATE registrations SET status='cancelled' WHERE id=?",registration.id);
        notifyRegistration(ctx,event,{...current,status:'cancelled'});
        if (current.status === 'confirmed') promoteWaitlist(ctx,event);
      });
      message(ctx,'Registration cancelled','Your cancellation has been recorded.','/events','Browse events');
    } else if (method === 'GET') {
      html(ctx,simple('Manage registration',`<h2>${e(event.title)}</h2><p>${e(registrationText(registration.status))}</p>` +
        (['confirmed','waitlisted','pending'].includes(registration.status) && event.starts > now() ?
          post(csrf,path,hidden('token',raw),'Confirm cancellation') : '')),{title:'Manage registration',privatePage:true});
    } else return false;
    return true;
  }
  const matched = path.match(/^\/events\/([a-z0-9-]+)$/);
  if (!matched) return false;
  let event = store.get("SELECT * FROM events WHERE slug=? AND status='published'",matched[1]);
  if (!event || !canAccess(event.access,user,membership)) fail(404,'This event could not be found.');
  const accepting = () => event.starts > now() && (!event.deadline || event.deadline > now());
  if (method === 'POST') {
    const data = await form(ctx);
    const address = user?.verified_at ? user.email : email(data);
    const name = user?.verified_at ? user.name : value(data,'name',120,true);
    const answer = value(data,'answer',500);
    const raw = randomBytes(32).toString('base64url');
    const status = store.transaction(() => {
      event = store.get("SELECT * FROM events WHERE id=? AND status='published'",event.id);
      if (!event || !canAccess(event.access,user,membership)) fail(404,'This event could not be found.');
      if (!accepting()) fail(409,'Registration is closed.');
      const existing = store.get('SELECT * FROM registrations WHERE event_id=? AND email=?',event.id,address);
      if (existing && !['cancelled'].includes(existing.status)) return '';
      const full = !hasSpace(store,event);
      if (full && !event.waitlist) fail(409,'This event is at capacity.');
      const status = full ? 'waitlisted' : event.approval ? 'pending' : 'confirmed';
      store.run(`INSERT INTO registrations(event_id,user_id,name,email,answer,status,cancel_token) VALUES (?,?,?,?,?,?,?)
        ON CONFLICT(event_id,email) DO UPDATE SET user_id=excluded.user_id,name=excluded.name,answer=excluded.answer,status=excluded.status,
        cancel_token=excluded.cancel_token,created_at=CURRENT_TIMESTAMP`,event.id,user?.verified_at ? user.id : null,name,address,answer,status,digest(raw));
      store.metric('event registrations');
      notifyRegistration(ctx,event,{email:address,status},raw);
      return status;
    });
    message(ctx,'Registration received',status ? registrationText(status) : 'If a registration already exists, use the management link in its confirmation email.',path,'Back to the event');
  } else if (method === 'GET') {
    const accountRegistration = user?.verified_at && store.get('SELECT status FROM registrations WHERE event_id=? AND user_id=?',event.id,user.id);
    const sameAccount = accountRegistration && !['cancelled','rejected'].includes(accountRegistration.status);
    const formBody = (user?.verified_at ? `<p>Registering as ${e(user.name)}.</p>` :
      field('Name','name','',{required:true,attrs:'autocomplete="name"'}) + field('Email address','email','',{type:'email',required:true,attrs:'autocomplete="email"'})) +
      (event.question ? area(event.question,'answer') : '');
    const registration = ctx.config.publicOnly ? empty('Online registration is currently unavailable.') :
      sameAccount ? `<p>${e(registrationText(accountRegistration.status))}</p><p>Use the link in your confirmation email to manage this registration.</p>` :
      accepting() && (hasSpace(store,event) || event.waitlist) ? post(csrf,path,formBody,hasSpace(store,event) ? 'Register for this event' : 'Join the waitlist') :
        empty(accepting() ? 'This event is at capacity.' : 'Registration is closed.');
    html(ctx,intro(event.category || 'Gatherings',event.title,event.excerpt) + `<article class="section wrap reading">
      <p><strong>${e(eventDate(event.starts))}</strong>${event.ends ? ' · ' + e(eventDate(event.ends)) : ''}${event.venue ? '<br>' + e(event.venue) : ''}
      ${event.deadline ? '<br>Registration deadline ' + e(eventDate(event.deadline)) : ''}</p>
      ${link(event.image) ? `<img class="article-image" src="${e(link(event.image))}" alt="${e(event.image_alt)}">` : ''}${paragraphs(event.body)}
      ${sameAccount && accountRegistration.status === 'confirmed' && link(event.online_url) ? button('Join online',event.online_url,'outline') : ''}
      <h2>Registration</h2>${registration}</article>`,
      {title:event.title,description:event.excerpt,image:event.image,privatePage:event.access !== 'public'});
  } else return false;
  return true;
}
