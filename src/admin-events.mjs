import { randomBytes } from 'node:crypto';
import { eventCount, hasSpace, notifyRegistration, promoteWaitlist } from './events.mjs';
import { area, button, check, e, field, hidden, link, select, slug } from './views.mjs';
import { choice, fail, form, lagosInput, redirect, timestamp, value } from './http.mjs';
import { digest } from './security.mjs';
import { imageInput } from './admin-content.mjs';

export function csvCell(value) {
  const text = String(value ?? '');
  const clean = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + clean.replaceAll('"','""') + '"';
}
const base = '/admin/events';
const eventAccess = ['public','registered','member'];
const states = ['confirmed','pending','waitlisted','cancelled','rejected','attended'];
export async function adminEvents(ctx,ui,segments) {
  const [,id,operation,rowId] = segments;
  const {store,method,user,res} = ctx;
  let event = id && id !== 'new' ? store.get('SELECT * FROM events WHERE id=?',id) : null;
  if (id && id !== 'new' && !event) fail(404,'This event could not be found.');
  if (method === 'POST') {
    if (!id) fail(400,'Choose an event first.');
    const data = await form(ctx);
    if (operation === 'registration' && event) {
      const status = choice(data,'status',states);
      store.transaction(() => {
        event = store.get('SELECT * FROM events WHERE id=?',event.id);
        const row = store.get('SELECT * FROM registrations WHERE id=? AND event_id=?',rowId,event.id);
        if (!row) fail(404,'This registration could not be found.');
        if (status === row.status) return;
        const wasActive = ['confirmed','attended'].includes(row.status);
        const isActive = ['confirmed','attended'].includes(status);
        if (isActive && !wasActive && !hasSpace(store,event)) fail(409,'The event is at capacity.');
        const key = randomBytes(32).toString('base64url');
        store.run('UPDATE registrations SET status=?,cancel_token=? WHERE id=?',status,digest(key),row.id);
        store.audit(user.id,'registration ' + status,row.id);
        notifyRegistration(ctx,event,{...row,status},key);
        if (wasActive && !isActive) promoteWaitlist(ctx,event);
      });
      return redirect(ctx,base + '/' + event.id + '/attendees');
    }
    if (operation === 'announce' && event) {
      if (data.get('confirm') !== '1') fail(422,'Confirm the event announcement.');
      const subject = value(data,'subject',180,true);
      const body = value(data,'body',12000,true);
      store.transaction(() => {
        for (const row of store.all("SELECT email FROM registrations WHERE event_id=? AND status='confirmed'",event.id)) {
          store.mail(row.email,subject,body);
        }
        store.audit(user.id,'queue event announcement',event.id);
      });
      return redirect(ctx,base + '/' + event.id + '/attendees');
    }
    if (operation) fail(404,'This event action could not be found.');
    const title = value(data,'title',180,true);
    const key = slug(value(data,'slug',120) || title);
    if (!key || key === 'cancel') fail(422,'Choose a different event URL slug.');
    if (store.get('SELECT 1 FROM events WHERE slug=? AND id!=?',key,event?.id || 0)) fail(409,'An event already uses that URL slug.');
    const starts = timestamp(data,'starts',true);
    const ends = timestamp(data,'ends');
    const deadline = timestamp(data,'deadline');
    if ((ends && ends <= starts) || (deadline && deadline > starts)) fail(422,'The end must follow the start and registration must close by the start.');
    const cap = value(data,'capacity',10);
    if (cap && (!/^\d+$/.test(cap) || Number(cap) < 1 || Number(cap) > 1000000)) fail(422,'Enter a capacity between 1 and 1,000,000.');
    const capacity = Number(cap) || null;
    const online = value(data,'online_url',1500);
    if (online && !/^https?:/.test(link(online))) fail(422,'Enter a valid online attendance URL.');
    const args = [key,title,value(data,'excerpt',500),value(data,'body',32000),value(data,'category',120),imageInput(data),
      starts,ends,deadline,value(data,'venue',200),online,capacity,data.get('approval') === '1' ? 1 : 0,
      data.get('waitlist') === '1' ? 1 : 0,value(data,'question',250),choice(data,'access',eventAccess),choice(data,'status',['draft','published']),value(data,'image_alt',250)];
    const columns = ['slug','title','excerpt','body','category','image','starts','ends','deadline','venue','online_url','capacity','approval','waitlist','question','access','status','image_alt'];
    const eventId = store.transaction(() => {
      if (event && capacity && eventCount(store,event.id) > capacity) fail(409,'Capacity cannot be lower than the confirmed attendee count.');
      const result = event ? store.run(`UPDATE events SET ${columns.map(column => column + '=?').join(',')} WHERE id=?`,...args,event.id) :
        store.run(`INSERT INTO events(${columns.join(',')}) VALUES (${columns.map(() => '?').join(',')})`,...args);
      const eventId = event?.id || Number(result.lastInsertRowid);
      store.audit(user.id,event ? 'update event' : 'create event',eventId);
      if (event && event.capacity && (!capacity || capacity > event.capacity) && !args[12] && args[16] === 'published') {
        const updated = store.get('SELECT * FROM events WHERE id=?',eventId);
        const waiting = store.get("SELECT count(*) AS n FROM registrations WHERE event_id=? AND status='waitlisted'",eventId).n;
        const spaces = capacity ? Math.max(0,capacity-eventCount(store,eventId)) : waiting;
        for (let i=0; i<Math.min(waiting,spaces); i++) promoteWaitlist(ctx,updated);
      }
      return eventId;
    });
    return redirect(ctx,base + '/' + eventId);
  }
  if (operation === 'csv' && event) {
    const rows = store.all('SELECT name,email,status,answer,created_at FROM registrations WHERE event_id=? ORDER BY id',event.id);
    store.audit(user.id,'export event registrations',event.id);
    res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="event-registrations.csv"','Cache-Control':'no-store'});
    res.end([['Name','Email','Status','Answer','Created at'],...rows.map(row => Object.values(row))].map(row => row.map(csvCell).join(',')).join('\r\n'));
    return;
  }
  if (operation === 'attendees' && event) {
    const path = base + '/' + event.id;
    const rows = ui.list('registrations',"name || ' ' || email || ' ' || status",'event_id=?',[event.id]);
    ui.page('Registrations · ' + event.title,button('Edit event',path,'outline') + ' ' + button('Export CSV',path + '/csv','outline') +
      ui.search(path + '/attendees') + ui.table(['Attendee','Status','Answer','Manage'],rows.map(row =>
      [`${e(row.name)}<br>${e(row.email)}`,e(row.status),e(row.answer),ui.post(path + '/registration/' + row.id,
        select('Status','status',states,row.status),'Update')])) + ui.paging() +
      '<details><summary>Announce to confirmed attendees</summary>' +
      ui.post(path + '/announce',field('Subject','subject','',{required:true}) + area('Message','body','',true) +
        check('Confirm sending this announcement','confirm',false,true),'Queue announcement') + '</details>');
    return;
  }
  if (operation) fail(404,'This event action could not be found.');
  if (!id) {
    const rows = ui.list('events',"title || ' ' || category");
    ui.page('Events',button('New event',base + '/new','primary') + ui.search(base) +
      ui.table(['Event','Starts (WAT)','Status','Registrations'],rows.map(row => [
        `<a href="${base}/${row.id}">${e(row.title)}</a>`,e(lagosInput(row.starts).replace('T',' ')),e(row.status),
        `<a href="${base}/${row.id}/attendees">${eventCount(store,row.id)} confirmed or attended</a>`])) + ui.paging());
    return;
  }
  const item = event || {};
  const dateField = (label,key,required = false) => field(label,key,lagosInput(item[key]),{type:'datetime-local',required});
  ui.page(event ? 'Edit event' : 'New event',button('Back to events',base,'outline') + (event ? ' ' +
    button('Manage registrations',base + '/' + id + '/attendees','outline') : '') + '<br><br>' + ui.post(base + '/' + id,
    field('Title','title',item.title,{required:true}) + field('URL slug','slug',item.slug) + area('Summary','excerpt',item.excerpt) +
    area('Event details','body',item.body) + '<div class="form-grid">' + field('Category','category',item.category) +
    field('Cover image URL','image',item.image) + field('Cover image description','image_alt',item.image_alt) + dateField('Start (WAT)','starts',true) + dateField('End (WAT)','ends') +
    dateField('Registration deadline (WAT)','deadline') + field('Venue','venue',item.venue) +
    field('Private online attendance URL','online_url',item.online_url) + field('Capacity','capacity',item.capacity,{type:'number',attrs:'min="1"'}) +
    select('Access','access',eventAccess,item.access) + select('Status','status',['draft','published'],item.status) +
    '</div>' + field('Optional registration question','question',item.question) +
    check('Require registration approval','approval',Boolean(item.approval)) +
    check('Enable the waitlist','waitlist',item.waitlist !== 0),'Save event'));
}
