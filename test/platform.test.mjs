import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createStorage } from '../src/storage.mjs';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { loadConfig } from '../src/config.mjs';
import { createPlatform } from '../src/server.mjs';
import { deliverOutbox, queueReminders } from '../src/mail-worker.mjs';
import { lagosInput } from '../src/http.mjs';
import { openStore } from '../src/store.mjs';

const fixturePassword = 'fixture-test-password!';
const fixtureAdmin = 'administrator@example.test';

async function platform(t, overrides = {}) {
  const dataDir = mkdtempSync(join(tmpdir(),'the-builder-test-'));
  const config = loadConfig({dataDir, siteUrl:'http://localhost', production:false, s3Bucket:undefined, adminEmail:fixtureAdmin, adminPassword:fixturePassword, ...overrides});
  const {server,store} = createPlatform(config);
  t.after(async () => {
    if (server.listening) await new Promise(resolve => server.close(resolve));
    rmSync(dataDir,{recursive:true,force:true});
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  function browser() {
    const jar = new Map();
    async function request(path, options = {}) {
      const headers = new Headers(options.headers);
      headers.set('cookie',[...jar.entries()].map(([key,value]) => key + '=' + value).join('; '));
      const response = await fetch(origin+path,{...options,headers,redirect:'manual'});
      for (const line of response.headers.getSetCookie()) {
        const [key,value] = line.split(';')[0].split('=');
        if (value) jar.set(key,value);
        else jar.delete(key);
      }
      return response;
    }
    async function submit(path,data) {
      if (!jar.has('builder_csrf')) await request('/');
      return request(path,{method:'POST',body:new URLSearchParams({...data,_csrf:jar.get('builder_csrf')})});
    }
    async function upload(path,file,name,publicImage = false) {
      if (!jar.has('builder_csrf')) await request('/');
      const data = new FormData();
      data.set('_csrf',jar.get('builder_csrf'));
      data.set('file',new Blob([file]),name);
      if (publicImage) data.set('public_image','1');
      return request(path,{method:'POST',body:data});
    }
    return {request,submit,upload};
  }
  return {browser,store,config};
}
async function verifiedAccount(app,address,name = 'Test reader') {
  const client = app.browser();
  assert.equal((await client.submit('/register',{email:address,name,password:fixturePassword})).headers.get('location'),'/account');
  assert.equal((await client.request('/member')).headers.get('location'),'/account');
  const verification = mailLink(app.store,address,'Verify your email');
  assert.equal((await client.request(verification.pathname + verification.search)).status,200);
  assert.equal((await client.submit('/verify',{token:verification.searchParams.get('token')})).status,200);
  assert.equal((await client.submit('/verify',{token:verification.searchParams.get('token')})).status,400);
  return client;
}
function mailLink(store,address,subject) {
  const row = store.get('SELECT body FROM outbox WHERE recipient=? AND subject LIKE ? ORDER BY id DESC LIMIT 1',address,subject+'%');
  assert.ok(row,`Expected a queued email for ${subject}`);
  const match = row.body.match(/http:\/\/localhost\/[^\s]+/);
  assert.ok(match,`Expected a URL in ${subject}`);
  return new URL(match[0]);
}
async function adminLogin(app) {
  const admin = app.browser();
  assert.equal((await admin.submit('/login',{email:fixtureAdmin,password:fixturePassword})).status,303);
  return admin;
}
const entryForm = {title:'Reading systems',body:'## A section\n\nA sample exercise.',category:'Systems',tags:'practice, formation',
  status:'published',access:'public'};

test('public pages, metadata, migration replay, search and CMS publishing lifecycle',async t => {
  const app = await platform(t);
  const visitor = app.browser();
  const admin = await adminLogin(app);
  for (const path of ['/','/about','/circle','/journal','/resources','/media','/events','/events?view=calendar','/contact','/privacy','/robots.txt']) {
    assert.equal((await visitor.request(path)).status,200,path);
  }
  const front = await (await visitor.request('/')).text();
  assert.match(front,/rel="canonical" href="http:\/\/localhost\//);
  assert.match(front,/Property|property="og:title"/);
  assert.match(front,/Register interest in the January Personal Audit/);
  assert.match(front,/portrait-cream-640\.webp 640w/);
  assert.match(front,/portrait-story-profile\.webp/);
  const biography = await (await visitor.request('/about')).text();
  assert.match(biography,/portrait-seated\.webp/);
  assert.match(biography,/portrait-heritage\.webp/);
  for (const name of ['hero','hero-mobile','editorial','seated','heritage','cream-640','cream-1024','cream-1536','story-profile']) {
    const portrait = await visitor.request('/assets/portrait-' + name + '.webp',{method:'HEAD'});
    assert.equal(portrait.status,200,name);
    assert.equal(portrait.headers.get('content-type'),'image/webp');
  }
  const reopened = openStore(app.config);
  assert.deepEqual(reopened.all('SELECT name FROM migrations ORDER BY name').map(row => row.name),
    ['001_foundation.sql','002_public_image_assets.sql','003_storage_and_history.sql','004_editorial_taxonomy.sql','005_personal_audit.sql']);
  reopened.database.close();
  assert.equal((await visitor.request('/admin')).status,303);
  assert.equal((await admin.request('/admin')).status,200);
  const draft = await admin.submit('/admin/journal/new',{...entryForm,status:'draft'});
  assert.equal(draft.status,303);
  const path = draft.headers.get('location');
  assert.equal((await visitor.request('/journal/reading-systems')).status,404);
  const preview = await admin.request(path+'/preview');
  assert.match(await preview.text(),/noindex,nofollow/);
  const scheduled = lagosInput(new Date(Date.now()+86400000).toISOString());
  assert.equal((await admin.submit(path,{...entryForm,published_at:scheduled})).status,303);
  assert.equal((await visitor.request('/journal/reading-systems')).status,404);
  const published = lagosInput(new Date(Date.now()-3600000).toISOString());
  assert.equal((await admin.submit(path,{...entryForm,published_at:published})).status,303);
  assert.match(await (await visitor.request('/journal?q=formation')).text(),/Reading systems/);
  assert.match(await (await visitor.request('/sitemap.xml')).text(),/journal\/reading-systems/);
  assert.equal((await admin.submit(path+'/delete',{})).status,422);
  assert.equal((await admin.submit(path+'/delete',{confirm:'1'})).status,303);
  assert.equal((await visitor.request('/journal/reading-systems')).status,404);
});

test('registration, reset, role gates, private files and membership approval',async t => {
  const app = await platform(t);
  const admin = await adminLogin(app);
  const visitor = app.browser();
  const address = 'reader@example.test';
  const reader = await verifiedAccount(app,address);
  assert.equal((await reader.request('/admin')).status,403);
  assert.equal((await visitor.request('/member/library')).status,303);
  assert.equal((await reader.request('/member/library')).headers.get('location'),'/member');
  assert.equal((await admin.upload('/admin/uploads','fake','fake.pdf')).status,422);
  const uploaded = await admin.upload('/admin/uploads','%PDF-1.7\nsynthetic fixture','lesson.pdf');
  assert.equal(uploaded.status,303);
  const asset = new URL(uploaded.headers.get('location'),'http://localhost').searchParams.get('uploaded');
  assert.equal((await admin.submit('/admin/resources/new',{...entryForm,access:'member',asset})).status,303);
  assert.equal((await visitor.request('/files/'+asset)).status,404);
  assert.equal((await reader.request('/files/'+asset)).status,404);
  assert.equal((await reader.request('/admin/assets/'+asset)).status,404);
  assert.equal((await reader.submit('/member',{statement:'I am developing a study group.'})).status,303);
  const application = app.store.get('SELECT id FROM applications');
  assert.equal((await admin.submit('/admin/applications/'+application.id,{status:'approved'})).status,303);
  assert.match(await (await reader.request('/member/library')).text(),/Reading systems/);
  const file = await reader.request('/files/'+asset,{headers:{Range:'bytes=0-7'}});
  assert.equal(file.status,206);
  assert.equal(await file.text(),'%PDF-1.7');
  assert.equal((await reader.submit('/member/community',{title:'A discussion',body:'Opening post',space:'General'})).status,303);
  const id = app.store.get('SELECT user_id FROM memberships').user_id;
  assert.equal((await admin.submit('/admin/members/'+id,{status:'suspended',payment:'not_required'})).status,303);
  assert.equal((await reader.request('/files/'+asset)).status,404);
  const cover = await admin.upload('/admin/uploads',readFileSync(new URL('../public/assets/icon.png',import.meta.url)),'cover.png',true);
  assert.equal(cover.status,303);
  const coverId = new URL(cover.headers.get('location'),'http://localhost').searchParams.get('uploaded');
  assert.equal((await visitor.request('/covers/'+coverId)).status,200);
  assert.equal((await visitor.request('/covers/'+asset)).status,404);
  assert.equal((await visitor.submit('/forgot',{email:address})).status,200);
  const reset = mailLink(app.store,address,'Reset your password');
  assert.equal((await visitor.submit('/reset',{token:reset.searchParams.get('token'),password:'changed-fixture-password!'})).status,200);
  assert.equal((await reader.request('/account')).status,303);
  assert.equal((await visitor.submit('/login',{email:address,password:fixturePassword})).status,401);
  assert.equal((await visitor.submit('/login',{email:address,password:'changed-fixture-password!'})).status,303);
});

test('concurrent RSVP capacity, waitlist promotion, cancellation, reminders and safe CSV',async t => {
  const app = await platform(t);
  const admin = await adminLogin(app);
  const guests = [app.browser(),app.browser()];
  const starts = lagosInput(new Date(Date.now()+7200000).toISOString());
  const event = await admin.submit('/admin/events/new',{title:'Systems gathering',starts,
    access:'public',status:'published',waitlist:'1',capacity:'1'});
  assert.equal(event.status,303);
  const adminEvent = event.headers.get('location');
  const path = '/events/systems-gathering';
  const guestsData = [{name:'=Test reader',email:'first@example.test'},{name:'Second reader',email:'second@example.test'}];
  const responses = await Promise.all(guests.map((guest,index) => guest.submit(path,guestsData[index])));
  assert.deepEqual(responses.map(response => response.status),[200,200]);
  let registrations = app.store.all('SELECT email,status FROM registrations ORDER BY id');
  assert.deepEqual(registrations.map(row => row.status),['confirmed','waitlisted']);
  const csv = await admin.request(adminEvent+'/csv');
  assert.equal(csv.status,200);
  assert.match(await csv.text(),/"'=Test reader"/);
  assert.equal(queueReminders(app.store,app.config),1);
  assert.equal(queueReminders(app.store,app.config),0);
  const cancel = mailLink(app.store,registrations[0].email,'Event registration');
  assert.equal((await guests[0].submit(cancel.pathname,{token:cancel.searchParams.get('token')})).status,200);
  registrations = app.store.all('SELECT email,status FROM registrations ORDER BY id');
  assert.deepEqual(registrations.map(row => row.status),['cancelled','confirmed']);
  assert.match(await (await guests[0].request('/events?view=calendar&month='+starts.slice(0,7))).text(),/Systems gathering/);
});

test('newsletter consent, contact enquiries, campaigns, unsubscribe, and provider retry',async t => {
  const app = await platform(t);
  const admin = await adminLogin(app);
  const visitor = app.browser();
  const address = 'subscriber@example.test';
  assert.equal((await visitor.request('/subscribe',{method:'POST',body:new URLSearchParams({email:address,consent:'1'})})).status,403);
  assert.equal((await visitor.submit('/subscribe',{email:address})).status,422);
  assert.equal((await visitor.submit('/subscribe',{email:address,consent:'1'})).status,200);
  assert.equal((await visitor.submit('/contact',{name:'A visitor',email:address,subject:'Site information',message:'A fixture enquiry.'})).status,200);
  assert.match(await (await admin.request('/admin/enquiries')).text(),/Site information/);
  const saved = await admin.submit('/admin/campaigns/new',{title:'Fixture letter',body:'An editorial update',segment:'general'});
  const path = saved.headers.get('location');
  assert.equal(saved.status,303);
  assert.equal((await admin.submit(path+'/send',{confirm:'1'})).status,303);
  const cancel = mailLink(app.store,address,'Fixture letter');
  await deliverOutbox(app.store,async () => { throw new Error('Provider temporarily unavailable'); });
  assert.equal(app.store.get("SELECT last_error FROM outbox WHERE kind='marketing'").last_error,'Provider temporarily unavailable');
  assert.equal((await visitor.submit(cancel.pathname,{token:cancel.searchParams.get('token')})).status,200);
  const delivered = [];
  await deliverOutbox(app.store,async row => delivered.push(row.id));
  assert.equal(delivered.length,0);
  app.store.mail(address,'Transactional fixture','Transactional body');
  await deliverOutbox(app.store,async row => delivered.push(row.id));
  assert.equal(delivered.length,1);
  assert.equal(app.store.get('SELECT body FROM outbox WHERE id=?',delivered[0]).body,'');
});

test('open access, paid status, invitation redemption, and role-specific permissions',async t => {
  const app = await platform(t);
  const admin = await adminLogin(app);
  const open = await verifiedAccount(app,'open@example.test');
  assert.equal((await admin.submit('/admin/settings',{mode:'open'})).status,303);
  assert.equal((await open.submit('/member',{})).status,303);
  assert.equal((await open.request('/member/library')).status,200);
  const applicant = await verifiedAccount(app,'paid@example.test');
  assert.equal((await admin.submit('/admin/settings',{mode:'paid',payment_instructions:'Fixture instructions'})).status,303);
  assert.equal((await applicant.submit('/member',{statement:'A paid application.'})).status,303);
  const pending = app.store.get("SELECT a.* FROM applications a JOIN users u ON a.user_id=u.id WHERE u.email='paid@example.test'");
  assert.equal((await admin.submit('/admin/applications/'+pending.id,{status:'approved'})).status,303);
  assert.equal((await applicant.request('/member/library')).headers.get('location'),'/member');
  assert.equal((await admin.submit('/admin/members/'+pending.user_id,{status:'active',payment:'paid'})).status,303);
  assert.equal((await applicant.request('/member/library')).status,200);
  assert.equal(app.store.all('SELECT * FROM membership_history WHERE user_id=?',pending.user_id).length,2);
  assert.equal((await admin.submit('/admin/settings',{mode:'invitation'})).status,303);
  const invitee = await verifiedAccount(app,'invite@example.test');
  assert.equal((await admin.submit('/admin/invitations',{email:'invite@example.test'})).status,303);
  const invitation = mailLink(app.store,'invite@example.test','Invitation');
  assert.equal((await open.submit('/invite',{token:invitation.searchParams.get('token')})).status,400);
  assert.equal((await invitee.submit('/invite',{token:invitation.searchParams.get('token')})).status,303);
  assert.equal((await invitee.submit('/invite',{token:invitation.searchParams.get('token')})).status,400);
  assert.equal((await invitee.request('/member/library')).status,200);
  const editorId = app.store.get("SELECT id FROM users WHERE email='open@example.test'").id;
  assert.equal((await admin.submit('/admin/users/'+editorId,{role:'editor',confirm:'1'})).status,303);
  assert.equal((await open.request('/admin')).status,303);
  assert.equal((await open.submit('/login',{email:'open@example.test',password:fixturePassword})).status,303);
  assert.equal((await open.request('/admin/journal')).status,200);
  assert.equal((await open.request('/admin/members')).status,403);
});

test('S3 adapter keeps object operations server-side and streams only the requested range',async t => {
  const objects = new Map();
  const sdk = await import('@aws-sdk/client-s3').catch(() => null);
  if (!sdk) return t.skip('Optional S3 client is not installed.');
  const values = {AWS_ACCESS_KEY_ID:'fixture-key',AWS_SECRET_ACCESS_KEY:'fixture-secret',AWS_SESSION_TOKEN:''};
  const before = Object.fromEntries(Object.keys(values).map(key => [key,process.env[key]]));
  Object.assign(process.env,values);
  const server = createServer(async (req,res) => {
    const authorized = req.headers.authorization?.startsWith('AWS4-HMAC-SHA256 ');
    if (!authorized) { res.writeHead(403).end(); return; }
    const key = new URL(req.url,'http://localhost').pathname;
    if (req.method === 'PUT') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      objects.set(key,Buffer.concat(chunks));
      res.writeHead(200).end();
    } else if (req.method === 'DELETE') {
      objects.delete(key);
      res.writeHead(204).end();
    } else {
      const data = objects.get(key);
      if (!data) { res.writeHead(404).end(); return; }
      if (req.method === 'HEAD') {
        res.writeHead(200,{'Content-Length':data.length}).end();
      } else {
        const [,start,end] = req.headers.range.match(/^bytes=(\d+)-(\d+)$/);
        const slice = data.subarray(Number(start),Number(end)+1);
        res.writeHead(206,{'Content-Length':slice.length,'Content-Range':`bytes ${start}-${end}/${data.length}`}).end(slice);
      }
    }
  });
  t.after(async () => {
    if (server.listening) await new Promise(resolve => server.close(resolve));
    for (const [key,value] of Object.entries(before)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const config = loadConfig({s3Bucket:'builder-fixture',s3Region:'us-east-1',s3Endpoint:'http://127.0.0.1:'+server.address().port});
  const storage = createStorage(config);
  const asset = {id:'test-object',backend:storage.backend,public_image:0,mime:'application/pdf',size:9};
  await storage.put(asset,Buffer.from('%PDF-test'));
  assert.ok(objects.has('/builder-fixture/assets/test-object'));
  assert.deepEqual(await storage.read(asset,{start:0,end:8,head:true}),{body:null});
  const result = await storage.read(asset,{start:0,end:3,head:false});
  const chunks = [];
  for await (const chunk of result.body) chunks.push(chunk);
  assert.equal(Buffer.concat(chunks).toString(),'%PDF');
  await storage.remove(asset);
  assert.equal(objects.size,0);
});

test('Personal Audit saves one interest and one receipt email per cohort and keeps administration private',async t => {
  const app = await platform(t,{
    auditOpen:true,auditFormUrl:'',auditPrivacy:'Test privacy',auditTerms:'Test terms',auditNoticeVersion:'test-v1',
    auditReplyTo:'replies@example.test',auditMentorship:true,mailKey:'fixture-no-delivery',mailFrom:'sender@example.test'
  });
  const client = app.browser();
  assert.equal((await client.request('/thank-you')).headers.get('location'),'/personal-audit#register');
  const details = { first_name:'Adé-Joy',email:'EXAMPLE@example.test',programme:'1',source:'WhatsApp' };
  const invalid = await client.submit('/personal-audit',{...details,email:'not-an-email'});
  assert.equal(invalid.status,422);
  assert.match(await invalid.text(),/Please check your email address/);
  const responses = await Promise.all([
    client.submit('/personal-audit',details),client.submit('/personal-audit',{...details,email:'example@example.test'})
  ]);
  assert.deepEqual(responses.map(response => response.headers.get('location')),['/thank-you','/thank-you']);
  const receipt = await (await client.request('/thank-you')).text();
  assert.match(receipt,/Your interest has been recorded/);
  assert.match(receipt,/noindex,nofollow/);
  const stored = app.store.get('SELECT * FROM audit_interests');
  assert.equal(stored.mentorship_opt_in,0);
  assert.equal(stored.notice_version,'test-v1');
  assert.equal(stored.first_name,'Adé-Joy');
  assert.equal(stored.source,'whatsapp');
  assert.equal(app.store.get('SELECT count(*) AS n FROM audit_interests').n,1);
  const mail = app.store.all("SELECT * FROM outbox WHERE subject='Your January Personal Audit request'");
  assert.equal(mail.length,1);
  assert.equal(mail[0].reply_to,'replies@example.test');
  assert.equal((await client.request('/admin/personal-audit/csv')).status,303);
  const admin = await adminLogin(app);
  assert.match(await (await admin.request('/admin/personal-audit/csv')).text(),/example@example.test/);
  assert.equal((await admin.submit('/admin/personal-audit/' + stored.id,{withdraw:'1'})).status,303);
  assert.ok(app.store.get('SELECT withdrawn_at FROM audit_interests WHERE id=?',stored.id).withdrawn_at);
  assert.equal((await client.request('/thank-you')).status,303);
});
