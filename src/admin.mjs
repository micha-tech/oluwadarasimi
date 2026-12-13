import { adminContent } from './admin-content.mjs';
import { adminEvents, csvCell } from './admin-events.mjs';
import { cohort } from './launch-copy.mjs';
import { entryKinds } from './content.mjs';
import { allowed, digest, expiry, memberActive, now, roles, token } from './security.mjs';
import { area, button, check, date, e, empty, field, filters, hidden, intro, labels, paging, paragraphs, post, select } from './views.mjs';
import { choice, email, fail, form, html, lagosInput, message, redirect, signedIn, timestamp, value } from './http.mjs';

const modules = [
  ['website','Website content','content'], ...entryKinds.map(kind => [kind,labels[kind],'content']), ['uploads','Uploads','content'],
  ['applications','Applications','membership'],['members','Members','membership'],['invitations','Invitations','membership'],
  ['personal-audit','Personal Audit interest','membership'],
  ['events','Events','events'],['community','Community moderation','community'],['subscribers','Subscribers','marketing'],
  ['campaigns','Email campaigns','marketing'],['enquiries','Contact enquiries','enquiries'],['settings','Platform settings','settings'],
  ['users','User management','users'],['audit','Audit history','audit']
];
const base = '/admin';

async function auditAdmin(ctx,ui,id) {
  const { store, user, method, res } = ctx;
  const path = '/admin/personal-audit';
  if (method === 'POST') {
    if ((await form(ctx)).get('withdraw') !== '1' || !/^\d+$/.test(id || '')) fail(422,'Invalid withdrawal request.');
    store.transaction(() => {
      const row = store.get('SELECT email FROM audit_interests WHERE id=? AND cohort=?',id,cohort);
      if (!row) fail(404,'This request could not be found.');
      store.run('UPDATE audit_interests SET withdrawn_at=CURRENT_TIMESTAMP,mentorship_opt_in=0 WHERE id=? AND withdrawn_at IS NULL',id);
      store.run('DELETE FROM audit_receipts WHERE interest_id=?',id);
      store.run(`UPDATE outbox SET sent_at=CURRENT_TIMESTAMP, last_error='Programme request withdrawn',body=''
        WHERE recipient=? AND subject='Your January Personal Audit request' AND sent_at IS NULL`,row.email);
      store.audit(user.id,'withdraw Personal Audit request',id);
    });
    redirect(ctx,path);
    return;
  }
  const headings = ['First name','Email','Source','Notice version','Mentorship','Received','Withdrawn'];
  const columns = 'first_name,email,source,notice_version,mentorship_opt_in,created_at,withdrawn_at';
  if (id === 'csv') {
    const rows = store.all(`SELECT ${columns} FROM audit_interests WHERE cohort=? ORDER BY id`,cohort);
    store.audit(user.id,'export Personal Audit requests',cohort);
    res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="personal-audit-january-2027.csv"','Cache-Control':'no-store'});
    res.end([headings,...rows.map(row=>Object.values(row))].map(row=>row.map(csvCell).join(',')).join('\r\n'));
    return;
  }
  const rows = ui.list('audit_interests',"first_name || ' ' || email || ' ' || source",'cohort=?',[cohort],`id,${columns}`);
  ui.page('Personal Audit interest',button('Export CSV',path + '/csv','outline') + ui.search(path) +
    ui.table([...headings,'Action'],rows.map(row=>[
      e(row.first_name),e(row.email),e(row.source),e(row.notice_version),row.mentorship_opt_in ? 'Yes' : 'No',
      e(date(row.created_at)),row.withdrawn_at ? e(date(row.withdrawn_at)) : '',
      row.withdrawn_at ? '' : ui.post(path + '/' + row.id,hidden('withdraw','1'),'Record withdrawal')
    ])) + ui.paging());
}
function createUi(ctx) {
  const {store,url,csrf,user} = ctx;
  const pageNo = Math.max(1,Math.min(10000,parseInt(url.searchParams.get('page'),10) || 1));
  const q = (url.searchParams.get('q') || '').slice(0,160);
  let more = false;
  return {
    page(title,body) {
      html(ctx,intro('Administration',title) + `<section class="wrap section workspace"><nav class="subnav" aria-label="Admin navigation">
      <a href="/admin">Overview</a>${modules.filter(([, ,scope]) => allowed(user,scope)).map(([slug,label]) =>
        `<a href="/admin/${slug}"${url.pathname === '/admin/' + slug || url.pathname.startsWith('/admin/' + slug + '/') ? ' aria-current="page"' : ''}>${e(label)}</a>`).join('')}
      </nav><div>${body}</div></section>`,{title,privatePage:true});
    },
    post: (path, body, label, extra) => post(csrf,path,body,label,extra),
    table(head,rows) {
      return rows.length ? `<div class="table-wrap"><table class="data-table"><thead><tr>${head.map(cell => `<th scope="col">${e(cell)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : empty('No records match this view.');
    },
    search: path => filters(path,url.searchParams),
    list(table,column,condition = '1=1',args = [],select = '*',join = '',order = `${table}.id DESC`) {
      const rows = store.all(`SELECT ${select} FROM ${table} ${join} WHERE (${condition}) AND (?='' OR instr(lower(${column}),lower(?)))
         ORDER BY ${order} LIMIT 21 OFFSET ?`,...args,q,q,(pageNo-1)*20);
      more = rows.length > 20;
      return rows.slice(0,20);
    },
    paging: () => paging(url.pathname,url.searchParams,pageNo,more)
  };
}
async function membershipAdmin(ctx,ui,module,id) {
  const {store,user,method,config} = ctx;
  const path = base + '/' + module;
  if (module === 'invitations') {
    if (method === 'POST') {
      const address = email(await form(ctx));
      const key = token();
      store.transaction(() => {
        store.run('INSERT INTO invitations(token,email,expires) VALUES (?,?,?)',digest(key),address,expiry(7*24));
        store.mail(address,'Invitation to The Builder’s Circle',
          'Create and verify an account with this email address, then redeem your invitation: ' + config.siteUrl + '/invite?token=' + key);
        store.audit(user.id,'create membership invitation',address);
      });
      return redirect(ctx,path);
    }
    const rows = store.all('SELECT email,expires,used_at FROM invitations ORDER BY expires DESC LIMIT 100');
    return ui.page('Invitations',ui.post(path,field('Email address','email','',{type:'email',required:true}),'Queue invitation') +
      ui.table(['Email','Expires','Redeemed'],rows.map(row => [e(row.email),date(row.expires),row.used_at ? date(row.used_at) : 'Awaiting redemption'])));
  }
  if (module === 'applications') {
    const statuses = ['pending','approved','rejected'];
    if (method === 'POST') {
      const data = await form(ctx);
      const status = choice(data,'status',statuses);
      store.transaction(() => {
        const row = store.get('SELECT a.*,u.email FROM applications a JOIN users u ON u.id=a.user_id WHERE a.id=?',id || '');
        if (!row) fail(404,'This application could not be found.');
        if (status === row.status) return;
        store.run('UPDATE applications SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?',status,row.id);
        const existing = store.get('SELECT * FROM memberships WHERE user_id=?',row.user_id);
        if (status === 'approved' && existing?.status !== 'suspended') {
          const mode = store.settings('membership_mode','application');
          const payment = mode === 'paid' ? existing?.payment_status === 'paid' ? 'paid' : 'pending' : 'not_required';
          store.run(`INSERT INTO memberships(user_id,status,payment_status) VALUES (?,'active',?)
            ON CONFLICT(user_id) DO UPDATE SET status='active',payment_status=excluded.payment_status,updated_at=CURRENT_TIMESTAMP`,row.user_id,payment);
          if (!memberActive(existing) && payment !== 'pending') store.metric('membership conversions');
        } else if (status !== 'approved' && row.status === 'approved' && existing?.status === 'active') {
          store.run("UPDATE memberships SET status='expired',updated_at=CURRENT_TIMESTAMP WHERE user_id=?",row.user_id);
        }
        const instructions = store.settings('payment_instructions');
        store.mail(row.email,'Circle application update',`Your application status is ${status}.` +
          (status === 'approved' && store.settings('membership_mode') === 'paid' && instructions ? '\n\n' + instructions : ''));
        store.audit(user.id,'membership application ' + status,id);
      });
      return redirect(ctx,path);
    }
    const rows = ui.list('applications',"u.name || ' ' || u.email || ' ' || applications.status",'1=1',[],
      'applications.*,u.name,u.email','JOIN users u ON u.id=applications.user_id');
    return ui.page('Applications',ui.search(path) + ui.table(['Applicant','Statement','Status'],rows.map(row =>
      [`${e(row.name)}<br>${e(row.email)}`,paragraphs(row.statement),
        ui.post(path + '/' + row.id,select('Status','status',statuses,row.status),'Save decision')])) + ui.paging());
  }
  const statusOptions = ['active','expired','suspended'];
  const payments = ['not_required','pending','paid'];
  if (method === 'POST') {
    const data = await form(ctx);
    const status = choice(data,'status',statusOptions);
    const payment = choice(data,'payment',payments);
    const expires = timestamp(data,'expires');
    store.transaction(() => {
      const row = store.get('SELECT m.*,u.email FROM memberships m JOIN users u ON u.id=m.user_id WHERE user_id=?',id || '');
      if (!row) fail(404,'This member could not be found.');
      const updated = {status,payment_status:payment,expires};
      store.run('UPDATE memberships SET status=?,payment_status=?,expires=?,updated_at=CURRENT_TIMESTAMP WHERE user_id=?',status,payment,expires,id);
      if (!memberActive(row) && memberActive(updated)) store.metric('membership conversions');
      if (payment !== row.payment_status) store.mail(row.email,'Circle payment status',`Your membership payment status is ${payment.replace('_',' ')}.`);
      store.audit(user.id,'update membership',id);
    });
    return redirect(ctx,path);
  }
  const rows = ui.list('memberships',"u.name || ' ' || u.email || ' ' || memberships.status",'1=1',[],
    'memberships.*,u.name,u.email','JOIN users u ON u.id=memberships.user_id','memberships.user_id DESC');
  return ui.page('Members',ui.search(path) + ui.table(['Member','Access','Manage'],rows.map(row => [
    `${e(row.name)}<br>${e(row.email)}`,memberActive(row) ? 'Active access' : 'Restricted',
    ui.post(path + '/' + row.user_id,select('Status','status',statusOptions,row.status) +
      select('Payment status','payment',payments,row.payment_status) + field('Expires (WAT)','expires',lagosInput(row.expires),{type:'datetime-local'}),'Save membership')
  ])) + ui.paging());
}

async function marketingAdmin(ctx,ui,module,id,action) {
  const {store,user,method,config} = ctx;
  const path = base + '/' + module;
  if (module === 'subscribers') {
    if (method === 'POST') {
      const fields = await form(ctx);
      const segment = value(fields,'segment',80,true);
      store.transaction(() => {
        if (!store.run('UPDATE subscribers SET segment=? WHERE id=?',segment,id || '').changes) fail(404,'Subscriber not found.');
        store.audit(user.id,'change subscriber segment',id);
      });
      return redirect(ctx,path);
    }
    const rows = ui.list('subscribers',"email || ' ' || segment");
    return ui.page('Newsletter subscribers',ui.search(path) + ui.table(['Email','Consent','Segment'],rows.map(row =>
      [e(row.email),row.active ? 'Subscribed ' + date(row.consent_at) : 'Unsubscribed ' + date(row.unsubscribed_at),
        ui.post(path + '/' + row.id,field('Segment','segment',row.segment,{required:true}),'Save segment')])) + ui.paging());
  }
  const campaign = id && id !== 'new' ? store.get('SELECT * FROM campaigns WHERE id=?',id) : null;
  if (id && id !== 'new' && !campaign) fail(404,'This campaign could not be found.');
  if (method === 'POST') {
    if (!id || campaign?.sent_at) fail(409,'This campaign cannot be edited.');
    const fields = await form(ctx);
    if (action === 'send' && campaign) {
      if (fields.get('confirm') !== '1') fail(422,'Confirm campaign delivery.');
      store.transaction(() => {
        if (!store.run('UPDATE campaigns SET sent_at=CURRENT_TIMESTAMP WHERE id=? AND sent_at IS NULL',campaign.id).changes) fail(409,'This campaign was already queued.');
        const readers = store.all('SELECT email,token FROM subscribers WHERE active=1 AND (?=\'\' OR segment=?)',campaign.segment,campaign.segment);
        for (const reader of readers) store.mail(reader.email,campaign.title,
          campaign.body + '\n\nUnsubscribe: ' + config.siteUrl + '/unsubscribe?token=' + reader.token,'marketing');
        store.audit(user.id,'queue newsletter campaign',campaign.id);
      });
      return redirect(ctx,path + '/' + campaign.id);
    }
    const fieldsToSave = [value(fields,'title',180,true),value(fields,'body',40000,true),value(fields,'segment',80)];
    const key = store.transaction(() => {
      const result = campaign ? store.run('UPDATE campaigns SET title=?,body=?,segment=? WHERE id=? AND sent_at IS NULL',...fieldsToSave,campaign.id) :
        store.run('INSERT INTO campaigns(title,body,segment) VALUES (?,?,?)',...fieldsToSave);
      const id = campaign?.id || result.lastInsertRowid;
      store.audit(user.id,campaign ? 'update campaign' : 'create campaign',id);
      return id;
    });
    return redirect(ctx,path + '/' + key);
  }
  if (!id) {
    const rows = ui.list('campaigns','title');
    return ui.page('Email campaigns',button('New campaign',path + '/new','primary') + ui.search(path) +
      ui.table(['Campaign','Segment','Status'],rows.map(row =>
        [`<a href="${path}/${row.id}">${e(row.title)}</a>`,e(row.segment || 'All subscribers'),row.sent_at ? 'Queued ' + date(row.sent_at) : 'Draft'])) + ui.paging());
  }
  const segments = store.all('SELECT DISTINCT segment FROM subscribers WHERE active=1 ORDER BY segment').map(row => row.segment);
  if (campaign?.segment && !segments.includes(campaign.segment)) segments.push(campaign.segment);
  return ui.page(campaign?.title || 'New campaign',campaign?.sent_at ? paragraphs(campaign.body) + '<p>Queued ' + date(campaign.sent_at) + '</p>' :
    ui.post(path + '/' + id,field('Subject','title',campaign?.title,{required:true}) + area('Email body','body',campaign?.body,true) +
      select('Audience','segment',[['','All subscribers'],...segments],campaign?.segment),'Save draft') +
    (campaign ? '<details><summary>Queue campaign delivery</summary>' + ui.post(path + '/' + id + '/send',
      check('Confirm sending this campaign to the selected audience','confirm',false,true),'Queue campaign') + '</details>' : ''));
}

async function operationsAdmin(ctx,ui,module,id,operation) {
  const {store,user,method} = ctx;
  const path = base + '/' + module;
  const modeOptions = [['application','Application & approval'],['open','Open membership'],['invitation','Invitation only'],['paid','Application with payment recorded by staff']];
  if (method === 'POST') {
    const data = await form(ctx);
    store.transaction(() => {
      if (module === 'settings') {
        store.setting('membership_mode',choice(data,'mode',modeOptions.map(([value]) => value)));
        store.setting('notification_email',value(data,'notification_email') ? email(data,'notification_email') : '');
        for (const key of ['privacy_text','payment_instructions','site_description']) store.setting(key,value(data,key,12000));
        store.audit(user.id,'update platform settings','platform');
      } else if (module === 'users') {
        const existing = store.get('SELECT * FROM users WHERE id=?',id || '');
        if (!existing || existing.id === user.id || existing.role === 'super') fail(403,'This user cannot be changed here.');
        if (data.get('confirm') !== '1') fail(422,'Confirm the account change.');
        const role = choice(data,'role',['user',...Object.keys(roles).filter(role => role !== 'super')]);
        const suspended = data.get('suspended') === '1' ? 1 : 0;
        store.run('UPDATE users SET role=?,suspended=? WHERE id=?',role,suspended,id);
        if (suspended || role !== existing.role) store.run('DELETE FROM sessions WHERE user_id=?',id);
        store.audit(user.id,'change user privileges',id);
      } else if (module === 'community') {
        if (operation === 'participation') {
          if (!store.get('SELECT 1 FROM users WHERE id=?',id || '')) fail(404,'Account not found.');
          store.run('INSERT INTO profiles(user_id,participation) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET participation=excluded.participation',
            id,data.get('participation') === '1' ? 1 : 0);
        } else if (operation === 'reply') {
          if (!store.run('UPDATE replies SET hidden=? WHERE id=?',data.get('hide') === '1' ? 1 : 0,id || '').changes) fail(404,'Reply not found.');
        } else if (operation === 'topic') {
          if (!store.run('UPDATE topics SET hidden=?,locked=? WHERE id=?',data.get('hide') === '1' ? 1 : 0,data.get('lock') === '1' ? 1 : 0,id || '').changes) fail(404,'Discussion not found.');
        } else fail(404,'Moderation action not found.');
        store.audit(user.id,'community ' + operation,id);
      } else if (module === 'enquiries') {
        if (!store.run('UPDATE enquiries SET status=? WHERE id=?',choice(data,'status',['new','reviewed','closed']),id || '').changes) fail(404,'Enquiry not found.');
        store.audit(user.id,'update enquiry',id);
      } else fail(405,'This module is read-only.');
    });
    return redirect(ctx,path);
  }
  if (module === 'settings') {
    return ui.page('Platform settings',ui.post(path,select('Circle access model','mode',modeOptions,store.settings('membership_mode','application')) +
      field('Administrative notifications address','notification_email',store.settings('notification_email'),{type:'email'}) +
      field('Default SEO description','site_description',store.settings('site_description')) +
      area('Privacy notice override','privacy_text',store.settings('privacy_text')) +
      area('Payment instructions for approved applicants','payment_instructions',store.settings('payment_instructions')),'Save settings'));
  }
  if (module === 'users') {
    const rows = ui.list('users',"name || ' ' || email || ' ' || role");
    return ui.page('User management',ui.search(path) + ui.table(['Account','Verification','Manage'],rows.map(row =>
      [`${e(row.name)}<br>${e(row.email)}`,row.verified_at ? 'Verified' : 'Pending',
        row.role === 'super' ? 'Super administrator' : ui.post(path + '/' + row.id,
          select('Role','role',['user',...Object.keys(roles).filter(role => role !== 'super')],row.role) +
          check('Suspended','suspended',Boolean(row.suspended)) + check('Confirm account change','confirm',false,true),'Save access')])) + ui.paging());
  }
  if (module === 'audit') {
    const rows = ui.list('audit',"action || ' ' || target");
    return ui.page('Audit history',ui.search(path) + ui.table(['Action','Target','Actor','Date'],rows.map(row =>
      [e(row.action),e(row.target),e(row.actor_id),date(row.created_at)])) + ui.paging());
  }
  if (module === 'enquiries') {
    const rows = ui.list('enquiries',"subject || ' ' || email || ' ' || name");
    return ui.page('Contact enquiries',ui.search(path) + ui.table(['From','Enquiry','Manage'],rows.map(row =>
      [`${e(row.name)}<br>${e(row.email)}`,`<strong>${e(row.subject)}</strong>` + paragraphs(row.message),
        ui.post(path + '/' + row.id,select('Status','status',['new','reviewed','closed'],row.status),'Save status')])) + ui.paging());
  }
  const topics = ui.list('topics',"topics.title || ' ' || u.name",'1=1',[],'topics.*,u.name','JOIN users u ON u.id=topics.user_id');
  const topicPaging = ui.paging();
  const replies = store.all('SELECT r.*,u.name,t.title FROM replies r JOIN users u ON u.id=r.user_id JOIN topics t ON t.id=r.topic_id ORDER BY r.id DESC LIMIT 50');
  const accounts = store.all('SELECT u.id,u.name,p.participation FROM users u JOIN memberships m ON m.user_id=u.id LEFT JOIN profiles p ON p.user_id=u.id ORDER BY u.id DESC LIMIT 50');
  return ui.page('Community moderation',ui.search(path) + ui.table(['Discussion','Author','Manage'],topics.map(row =>
    [e(row.title),e(row.name),ui.post(path + '/' + row.id + '/topic',check('Hide topic','hide',Boolean(row.hidden)) +
      check('Close replies','lock',Boolean(row.locked)),'Update topic')])) + topicPaging +
    '<h2>Recent replies</h2>' + ui.table(['Discussion','Reply','Manage'],replies.map(row => [e(row.title),e(row.name) + paragraphs(row.body),
      ui.post(path + '/' + row.id + '/reply',check('Hide reply','hide',Boolean(row.hidden)),'Update reply')])) +
    '<h2>Recent members</h2>' + ui.table(['Name','Participation'],accounts.map(row => [e(row.name),
      ui.post(path + '/' + row.id + '/participation',check('Allow participation','participation',row.participation !== 0),'Save participation')])));
}

export async function admin(ctx) {
  if (ctx.url.pathname !== '/admin' && !ctx.url.pathname.startsWith('/admin/')) return false;
  if (!['GET','POST'].includes(ctx.method)) fail(405,'Method not allowed.');
  if (!signedIn(ctx)) return true;
  const {store,user} = ctx;
  const segments = ctx.url.pathname.split('/').slice(2).filter(Boolean);
  const [module,id,operation] = segments;
  const scope = modules.find(([slug]) => slug === module)?.[2];
  if (!roles[user.role] || (scope && !allowed(user,scope))) fail(403,'You do not have access to this administration area.');
  const ui = createUi(ctx);
  if (!module) {
    if (ctx.method !== 'GET') fail(405,'Method not allowed.');
    const statistics = [];
    const add = (scope,label,sql) => {
      if (allowed(user,scope)) statistics.push([label,store.get(sql).n]);
    };
    add('content','Published entries',"SELECT count(*) AS n FROM entries WHERE status='published' AND datetime(published_at)<=datetime('now')");
    add('membership','Pending applications',"SELECT count(*) AS n FROM applications WHERE status='pending'");
    add('events','Confirmed event registrations',"SELECT count(*) AS n FROM registrations WHERE status='confirmed'");
    add('marketing','Active subscribers','SELECT count(*) AS n FROM subscribers WHERE active=1');
    add('enquiries','New enquiries',"SELECT count(*) AS n FROM enquiries WHERE status='new'");
    add('community','Active discussions','SELECT count(*) AS n FROM topics WHERE hidden=0');
    add('marketing','Emails awaiting delivery','SELECT count(*) AS n FROM outbox WHERE sent_at IS NULL');
    add('marketing','Emails needing retry','SELECT count(*) AS n FROM outbox WHERE sent_at IS NULL AND last_error IS NOT NULL');
    const sums = allowed(user,'audit') ? store.all("SELECT name,sum(count) AS n FROM metrics WHERE day>=date('now','-29 days') GROUP BY name ORDER BY name") : [];
    ui.page('Platform overview','<div class="metrics">' +
      statistics.map(([label,count]) => `<p><strong>${count}</strong>${e(label)}</p>`).join('') + '</div>' +
      (sums.length ? '<h2>Past 30 days</h2>' + ui.table(['Metric','Count'],sums.map(row => [e(row.name),e(row.n)])) : ''));
  } else if (module === 'events') await adminEvents(ctx,ui,segments);
  else if (module === 'personal-audit') await auditAdmin(ctx,ui,id);
  else if (scope === 'content') await adminContent(ctx,ui,segments);
  else if (scope === 'membership') await membershipAdmin(ctx,ui,module,id);
  else if (scope === 'marketing') await marketingAdmin(ctx,ui,module,id,operation);
  else if (scope) await operationsAdmin(ctx,ui,module,id,operation);
  else fail(404,'This module could not be found.');
  return true;
}
