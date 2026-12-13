import { token } from './security.mjs';
import { area, button, field, hidden, post, simple, paragraphs } from './views.mjs';
import { email, fail, form, html, message, value } from './http.mjs';

export async function communications(ctx) {
  const {url,store,method,csrf,user} = ctx;
  const path = url.pathname;
  if (path === '/subscribe' && method === 'POST') {
    const fields = await form(ctx);
    const address = email(fields);
    if (fields.get('consent') !== '1') fail(422,'Consent is required to subscribe.');
    store.transaction(() => {
      const added = store.run(`INSERT INTO subscribers(email,token) VALUES (?,?)
        ON CONFLICT(email) DO UPDATE SET active=1,token=excluded.token,consent_at=CURRENT_TIMESTAMP,unsubscribed_at=NULL WHERE active=0`,address,token());
      if (added.changes) store.metric('newsletter subscriptions');
    });
    message(ctx,'Subscription received','Your newsletter preferences have been recorded.');
    return true;
  }
  if (path === '/unsubscribe') {
    const fields = method === 'POST' ? await form(ctx) : url.searchParams;
    const key = value(fields,'token',100,true);
    if (!store.get('SELECT 1 FROM subscribers WHERE token=?',key)) fail(404,'This unsubscribe link could not be found.');
    if (method === 'POST') {
      store.transaction(() => {
        const subscriber = store.get('SELECT email FROM subscribers WHERE token=?',key);
        store.run('UPDATE subscribers SET active=0,unsubscribed_at=CURRENT_TIMESTAMP WHERE token=? AND active=1',key);
        store.run("UPDATE outbox SET sent_at=CURRENT_TIMESTAMP,last_error='Consent withdrawn before send',body='' WHERE recipient=? AND kind='marketing' AND sent_at IS NULL",subscriber.email);
      });
      message(ctx,'Unsubscribed','You are unsubscribed from The Builder’s Letter.');
    } else if (method === 'GET') {
      html(ctx,simple('Unsubscribe',post(csrf,path,hidden('token',key),'Confirm unsubscribe')),{title:'Unsubscribe',privatePage:true});
    } else return false;
    return true;
  }
  if (path === '/contact') {
    if (method === 'POST') {
      const fields = await form(ctx);
      const sender = email(fields);
      const name = value(fields,'name',120,true);
      const speaking = fields.get('topic') === 'speaking';
      const subject = speaking ? 'Speaking invitation' : value(fields,'subject',180,true);
      const body = speaking ? [
        ['Organisation','organisation'],['Audience','audience'],['Proposed date','proposed_date'],
        ['Time zone','time_zone'],['City or online format','format'],['Desired outcome','message']
      ].map(([label,key]) => label + ': ' + value(fields,key,key === 'message' ? 5000 : 180,true)).join('\n') :
        value(fields,'message',6000,true);
      store.transaction(() => {
        store.run('INSERT INTO enquiries(name,email,subject,message) VALUES (?,?,?,?)',name,sender,subject,body);
        const destination = store.settings('notification_email');
        if (destination) store.mail(destination,'New website enquiry','A new contact enquiry is available in Administration.');
      });
      message(ctx,'Message received',speaking ? 'Thank you. We’ve received your enquiry. A booking requires separate confirmation.' : 'Your enquiry has been recorded.');
    } else if (method === 'GET') {
      const speaking = url.searchParams.get('topic') === 'speaking';
      const title = speaking ? 'Invite me to speak' : 'Get in touch';
      const details = speaking ? hidden('topic','speaking') +
        field('Organisation','organisation','',{required:true,attrs:'autocomplete="organization"'}) +
        field('Audience','audience','',{required:true}) + field('Proposed date','proposed_date','',{type:'date',required:true}) +
        field('Time zone','time_zone','',{required:true}) + field('City or online format','format','',{required:true}) +
        area('Desired outcome','message','',true) : field('Subject','subject','',{required:true}) + area('Message','message','',true);
      html(ctx,simple(title,post(csrf,path,field('Your name','name',user?.name,{required:true,attrs:'autocomplete="name"'}) +
        field(speaking ? 'Work email' : 'Email address','email',user?.email,{type:'email',required:true,attrs:'autocomplete="email"'}) + details,'Send enquiry')),{title});
    } else return false;
    return true;
  }
  if (path === '/privacy' && method === 'GET') {
    const policy = ctx.config.auditPrivacy || store.settings('privacy_text','We use the information you submit to provide account access, respond to enquiries, administer membership, and manage event registrations. When you subscribe, we retain a record of your newsletter consent. You can withdraw that consent from any newsletter.\n\nPublic site statistics are stored as aggregate counts. Session and form-protection cookies support authentication and safe submissions. External media providers may handle playback under their own policies.\n\nUse the contact form for questions about your information or to request a correction or deletion.');
    html(ctx,simple('Privacy',paragraphs(policy) + button('Contact us','/contact','outline')),{title:'Privacy'});
    return true;
  }
  return false;
}
