import { auditDescription, auditPath, auditTitle, cohort, registerPath } from './launch-copy.mjs';
import { button, check, field, hidden, notice, post, simple } from './views.mjs';
import { email, fail, form, html, HttpError, redirect } from './http.mjs';
import { cookie, digest, expiry, now, setCookie, token } from './security.mjs';

const receiptCookie = 'builder_audit_receipt';
const steps = [
  ['Look back','Name what went well. Compare your intentions with your diary, spending, rest and promises kept.'],
  ['Find a pattern','Review 11 areas of life, including faith, relationships, health and work. Choose one repeated gap and test your explanation.'],
  ['Share the work','Decide what needs your attention, what can stop and what someone else could take on with clear authority.'],
  ['Plan 90 days','Choose up to three priorities, schedule a first action and set your own reviews for days 7, 30, 60 and 90.']
];

function managedForm(config) {
  if (!config.auditOpen || !config.auditPrivacy || !config.auditTerms || !config.auditFormUrl) return '';
  try {
    const url = new URL(config.auditFormUrl);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}
function nativeOpen(config) {
  return config.auditOpen && !config.publicOnly && !config.auditFormUrl &&
    config.auditNoticeVersion && config.auditPrivacy && config.auditTerms &&
    config.mailKey && config.mailFrom && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.auditReplyTo || '');
}
function sourceTag(value) {
  return /^[a-zA-Z0-9_-]{1,48}$/.test(value || '') ? value.toLowerCase() : 'direct';
}

function programme(ctx, entries = {}, error = '') {
  const { config, csrf, url } = ctx;
  const hosted = managedForm(config);
  const native = nativeOpen(config);
  const src = sourceTag(entries.source || url.searchParams.get('utm_source') || url.searchParams.get('source'));
  let fields = '<p>Registration will open once the programme team is ready to receive requests.</p>';
  if (hosted) {
    fields = '<p>Open the registration form to send your request. No payment is required.</p>' +
      button('Open the registration form', hosted, 'primary') + '<p><a href="/privacy">Privacy Notice</a></p>';
  } else if (native) {
    const programmeConsent = check('Please email me about Personal Audit Coaching in January 2027. I’ve read the Privacy Notice.','programme',entries.programme,true);
    fields = post(csrf,auditPath + '#register',hidden('source',src) +
      field('First name','first_name',entries.first_name,{required:true,attrs:'autocomplete="given-name" maxlength="80"'}) +
      field('Email address','email',entries.email,{type:'email',required:true,attrs:'autocomplete="email" maxlength="254"'}) +
      '<p>Read the <a href="/privacy">Privacy Notice</a> before submitting.</p>' + programmeConsent +
      (config.auditMentorship ? check('I’d also like updates about future mentorship opportunities.','mentorship',entries.mentorship) : ''),
      'Register my interest');
  }
  return `<section class="audit-intro"><div class="wrap audit-intro-grid">
    <div><p class="eyebrow">January 2027 · Guided by Olayinka Oluwadara</p>
    <h1>Personal Audit Coaching</h1>
    <p class="audit-question">Before you decide what to add in 2027, what needs to change?</p>
    <p>Perhaps you promised yourself more time with family, yet every evening belonged to somebody else. Or you set out to grow your business and ended the year doing more of the work yourself. Bring one pattern you’d like to understand.</p>
    <div class="actions">${button(hosted || native ? 'Register my interest' : 'Registration details','#register','primary')}
    <a class="text-link" href="#how-it-works">How it works <span aria-hidden="true">↓</span></a></div></div>
    <img src="/assets/portrait-editorial.webp" alt="Olayinka Oluwadara, your Personal Audit coach" width="950" height="1425">
    </div></section>
    <section class="section audit-process" id="how-it-works"><div class="wrap"><h2>What we’ll work through</h2><ol class="audit-steps" role="list">
    ${steps.map(([title,body], index)=>`<li><span class="audit-step-number">${index + 1}.</span><h3>${title}</h3><p>${body}</p></li>`).join('')}</ol></div></section>
    <section class="section audit-details"><div class="wrap audit-information">
    <div><h2>What you’ll take away</h2><p>A written 90-day plan, a boundary you can explain and one small change you can test in the first week. Your workbook is for you. You won’t be asked to upload it when you register.</p>
    <h2>Is this for me?</h2><p>This is for people ready to examine their choices, whether you’re early in your career, leading a team, running a business or serving in ministry. You can begin with one decision.</p></div>
    <div><h2>Common questions</h2>
    <details class="editorial-disclosure"><summary>When and where will we meet?</summary><p>The programme is planned for January 2027. I’ll email the dates, delivery format, any fee and instructions for confirming a place once the details are ready.</p></details>
    <details class="editorial-disclosure"><summary>Does signing up reserve a place?</summary><p>No. The form asks us to send you the programme details. You can decide whether to enrol when you receive them. No payment is required today.</p></details>
    <details class="editorial-disclosure"><summary>What should I prepare?</summary><p>Have your calendar and a few examples of commitments you made this year to hand for your own review. Keep financial records, private conversations and personal documents to yourself.</p></details>
    </div></div></section>
    <section class="audit-register section" id="register"><div class="wrap audit-register-grid">
    <div><p class="eyebrow">January 2027 · Personal Audit Coaching</p><h2>Register your interest</h2>
    <p>Get the schedule, format, and details for confirming a place once they’re ready. No payment is required at this stage.</p></div>
    <div class="audit-form-panel">${error ? notice(error,true) : ''}${fields}</div></div></section>`;
}

const metadata = { title:auditTitle, description:auditDescription, image:'/assets/audit-share.png' };

export async function personalAudit(ctx) {
  const { config, store, url, method } = ctx;
  if (url.pathname === '/thank-you' && method === 'GET') {
    const key = config.publicOnly ? '' : cookie(ctx.req,receiptCookie);
    if (!key || !store.get('SELECT 1 FROM audit_receipts WHERE token_hash=? AND expires_at>?',digest(key),now())) {
      if (config.publicOnly) fail(404,'This receipt is only available after a saved registration.');
      redirect(ctx,registerPath);
      return true;
    }
    html(ctx,simple('Thank you', '<p>Your interest has been recorded. We’ll email you when January details are available. Your place will be confirmed separately.</p>' +
      '<p>In the meantime, which promise to yourself did you postpone most often this year?</p>' +
      button('Read a birthday chapter','/stories','outline'),'Personal Audit Coaching'),{title:'Interest recorded',privatePage:true});
    return true;
  }
  if (url.pathname !== auditPath) return false;
  if (method === 'GET') {
    html(ctx,programme(ctx),metadata);
    return true;
  }
  if (method !== 'POST') return false;
  if (!nativeOpen(config)) fail(503,'Online registration is currently unavailable.');
  const data = await form(ctx);
  const entries = {
    first_name:(data.get('first_name') || '').trim().slice(0,80),
    email:(data.get('email') || '').trim().slice(0,254),
    programme:data.get('programme') === '1',
    mentorship:config.auditMentorship && data.get('mentorship') === '1',
    source:sourceTag(data.get('source'))
  };

  let address;
  try { address = email(data); } catch {
    html(ctx,programme(ctx,entries,'Please check your email address.'),metadata,422);
    return true;
  }
  const firstName = (data.get('first_name') || '').trim();
  if (!firstName || firstName.length > 80 || /[\u0000-\u001f\u007f]/.test(firstName) || !entries.programme) {
    html(ctx,programme(ctx,entries,'Enter your first name and confirm your programme request.'),metadata,422);
    return true;
  }

  const key = token();
  try {
    store.transaction(() => {
      const record = store.run(`INSERT INTO audit_interests(cohort,first_name,email,source,notice_version,mentorship_opt_in)
        VALUES (?,?,?,?,?,?) ON CONFLICT(cohort,email) DO NOTHING`,cohort,firstName,address,entries.source,config.auditNoticeVersion,entries.mentorship ? 1 : 0);
      const interest = store.get('SELECT id,withdrawn_at FROM audit_interests WHERE cohort=? AND email=?',cohort,address);
      if (interest.withdrawn_at) fail(409,'We couldn’t process this request. Please use Contact.');
      store.run('DELETE FROM audit_receipts WHERE expires_at <= ?',now());
      store.run('INSERT INTO audit_receipts VALUES (?,?,?)',digest(key),interest.id,expiry(1));
      if (!record.changes) return;
      store.run(`INSERT INTO outbox(recipient,subject,body,kind,reply_to) VALUES (?,?,?,'transactional',?)`,address,
        'Your January Personal Audit request',
        `Hello ${firstName},\n\nThank you for registering your interest. I’ll send the January schedule, format, any fee and the steps for confirming your place once they’re ready. For now, consider this question. What kept taking time you meant to give to something else?\n\nOlayinka Oluwadara\n\nTo stop receiving programme updates, reply “Remove”.`,config.auditReplyTo);
    });
  } catch (error) {
    if (!(error instanceof HttpError)) console.error('Personal Audit storage failed:',error.code || error.name);
    html(ctx,programme(ctx,entries,error instanceof HttpError ? error.message : 'We couldn’t save your details. Please try again or use Contact.'),
      metadata,error instanceof HttpError ? error.status : 503);
    return true;
  }
  setCookie(ctx.res,receiptCookie,key,3600,config.production);
  redirect(ctx,'/thank-you');
  return true;
}
