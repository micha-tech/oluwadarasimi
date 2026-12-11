import { digest, passwordHash, verifyPassword, token, expiry, now, memberActive, canAccess } from './security.mjs';
import { area, button, e, empty, field, hidden, intro, notice, post, simple, date } from './views.mjs';
import { closeSession, email, fail, form, html, internal, message, password, redirect, session, signedIn, value } from './http.mjs';

const authField = (label, type, autocomplete) => field(label,type,'',{type,required:true,attrs:`autocomplete="${autocomplete}"`});
export function accountToken(ctx,user,purpose) {
  const raw = token();
  ctx.store.transaction(() => {
    ctx.store.run('DELETE FROM account_tokens WHERE user_id=? AND purpose=?',user.id,purpose);
    ctx.store.run('INSERT INTO account_tokens VALUES (?,?,?,?)',digest(raw),user.id,purpose,expiry(purpose === 'reset' ? 1 : 24));
    const url = `${ctx.config.siteUrl}/${purpose}?token=${raw}`;
    const subject = purpose === 'reset' ? 'Reset your password' : 'Verify your email';
    ctx.store.run("UPDATE outbox SET sent_at=CURRENT_TIMESTAMP,last_error='Link replaced',body='' WHERE recipient=? AND subject=? AND kind='transactional' AND sent_at IS NULL",user.email,subject);
    ctx.store.mail(user.email,subject,
      purpose === 'reset' ? `Set a new password using this one-hour link:\n\n${url}` : `Verify your email within 24 hours:\n\n${url}`);
  });
}
function accountPage(ctx, content) {
  html(ctx,simple('My account',content,'Account'),{title:'My account',privatePage:true});
}
const memberLinks = [
  ['Overview','/member'],['The Teachings','/member/teachings'],['The Library','/member/library'],
  ['The Sessions','/member/sessions'],['The Community','/member/community'],['Events','/member/events'],
  ['My Profile','/member/profile'],['Account settings','/account']
];
export function memberPage(ctx,title,content) {
  html(ctx,intro('The Builder’s Circle',title) + `<div class="wrap section workspace"><nav class="subnav" aria-label="Member navigation">${memberLinks
    .map(([label,href]) => `<a href="${href}"${ctx.url.pathname === href ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav><div>${content}</div></div>`,
    {title,privatePage:true});
}
export function memberGuard(ctx) {
  if (!signedIn(ctx)) return false;
  if (!canAccess('member',ctx.user,ctx.membership)) {
    redirect(ctx,'/member');
    return false;
  }
  return true;
}

export async function accounts(ctx) {
  const {store,url,csrf,user,membership,method} = ctx;
  const path = url.pathname;
  const credentials = ['/login','/register','/forgot','/reset','/verify','/account','/logout','/invite','/member','/member/profile'];
  const profileId = path.match(/^\/member\/profile\/(\d+)$/)?.[1];
  if (profileId && method === 'GET') {
    if (!memberGuard(ctx)) return true;
    const person = store.get(`SELECT u.name,p.bio,m.status,m.expires,m.payment_status FROM users u
      JOIN memberships m ON m.user_id=u.id LEFT JOIN profiles p ON p.user_id=u.id
      WHERE u.id=? AND u.suspended=0 AND u.verified_at IS NOT NULL`,profileId);
    if (!memberActive(person)) fail(404,'This member profile is unavailable.');
    memberPage(ctx,person.name,person.bio ? paragraphs(person.bio) : empty('This member has not added a biography.'));
    return true;
  }
  if (!credentials.includes(path)) return false;
  if (path === '/register' || path === '/login') {
    const registration = path === '/register';
    const title = registration ? 'Create an account' : 'Member access';
    const next = internal(url.searchParams.get('next') || '/member');
    if (method === 'GET') {
      if (user) return redirect(ctx, next), true;
      const signForm = post(csrf,path,hidden('next',next) + (registration ? field('Your name','name','',{required:true,attrs:'autocomplete="name"'}) : '') +
        authField('Email address','email','email') + authField('Password','password',registration ? 'new-password' : 'current-password') +
        (registration ? '<p class="article-meta">Use at least 12 characters. Read our <a href="/privacy">privacy notice</a>.</p>' : ''), registration ? 'Register' : 'Sign in');
      html(ctx,simple(title,signForm + (registration ? '<a href="/login">Already registered? Sign in.</a>' :
        `<div class="actions">${button('Create an account','/register?next=' + encodeURIComponent(next),'outline')}${button('Forgot password?','/forgot','outline')}</div>`),'Account'),{title,privatePage:true});
    } else if (method === 'POST') {
      const data = await form(ctx);
      const address = email(data);
      const found = store.get('SELECT * FROM users WHERE email=?',address);
      if (registration) {
        const name = value(data,'name',120,true);
        const encoded = passwordHash(password(data));
        if (!found) {
          const inserted = store.run('INSERT OR IGNORE INTO users(email,name,password) VALUES (?,?,?)',address,name,encoded);
          if (inserted.changes) {
            const newUser = {id:Number(inserted.lastInsertRowid),email:address};
            accountToken(ctx,newUser,'verify');
            session(ctx,newUser.id);
            return redirect(ctx,'/account'), true;
          }
        }
        message(ctx,'Account request received','If you already have an account, sign in or reset your password.','/login','Sign in');
      } else {
        const supplied = data.get('password') || '';
        if (supplied.length > 128 || !verifyPassword(supplied,found?.password) || found.suspended) {
          html(ctx,simple(title,notice('The email or password was not accepted.',true) + button('Try again',path + '?next=' + encodeURIComponent(internal(data.get('next'))),'outline')),{title,privatePage:true},401);
        } else {
          closeSession(ctx);
          session(ctx,found.id);
          redirect(ctx,internal(data.get('next')));
        }
      }
    } else return false;
    return true;
  }
  if (path === '/forgot') {
    if (method === 'GET') {
      html(ctx,simple('Reset your password',post(csrf,path,authField('Email address','email','email'),'Send reset link')),{title:'Reset your password',privatePage:true});
    } else if (method === 'POST') {
      const address = email(await form(ctx));
      const found = store.get('SELECT * FROM users WHERE email=? AND suspended=0',address);
      if (found) accountToken(ctx,found,'reset');
      message(ctx,'Reset request received','If that address has an account, password reset instructions have been queued.','/login','Sign in');
    } else return false;
    return true;
  }
  if (path === '/verify' || path === '/reset') {
    const purpose = path.slice(1);
    const title = purpose === 'verify' ? 'Verify your email' : 'Set a new password';
    const data = method === 'POST' ? await form(ctx) : url.searchParams;
    const raw = value(data,'token',100,true);
    const found = store.get(`SELECT t.user_id FROM account_tokens t JOIN users u ON u.id=t.user_id
      WHERE t.token=? AND t.purpose=? AND t.expires>? AND u.suspended=0`,digest(raw),purpose,now());
    if (!found) fail(400,'This link is invalid or has expired.');
    if (method === 'GET') {
      html(ctx,simple(title,post(csrf,path,hidden('token',raw) + (purpose === 'reset' ? authField('New password','password','new-password') : ''),title)),
        {title,privatePage:true});
    } else if (method === 'POST') {
      const encoded = purpose === 'reset' ? passwordHash(password(data)) : '';
      store.transaction(() => {
        if (!store.run('DELETE FROM account_tokens WHERE token=? AND expires>?',digest(raw),now()).changes) fail(400,'This link has expired.');
        if (purpose === 'verify') {
          store.run('UPDATE users SET verified_at=CURRENT_TIMESTAMP WHERE id=?',found.user_id);
        } else {
          store.run('UPDATE users SET password=? WHERE id=?',encoded,found.user_id);
          store.run('DELETE FROM sessions WHERE user_id=?',found.user_id);
        }
      });
      message(ctx,purpose === 'verify' ? 'Email verified' : 'Password updated',
        purpose === 'verify' ? 'Your account can now access verified features.' : 'Use your new password to sign in.',
        user && purpose === 'verify' ? '/member' : '/login',user && purpose === 'verify' ? 'Open membership' : 'Sign in');
    } else return false;
    return true;
  }
  if (path === '/logout' && method === 'POST') {
    await form(ctx);
    closeSession(ctx);
    redirect(ctx,'/');
    return true;
  }
  if (path === '/account') {
    if (!signedIn(ctx,false)) return true;
    if (method === 'POST') {
      const data = await form(ctx);
      if (data.get('action') === 'resend' && !user.verified_at) {
        accountToken(ctx,user,'verify');
        return message(ctx,'Verification queued','A new verification email has been queued.','/account','Back to account'), true;
      }
      if (data.get('action') !== 'profile') fail(400,'Unknown account action.');
      store.run('UPDATE users SET name=? WHERE id=?',value(data,'name',120,true),user.id);
      return redirect(ctx,'/account'), true;
    }
    accountPage(ctx,`<p>${e(user.email)}</p>` + (user.verified_at ? notice('Email verified') :
      notice('Check your email for a verification link.') + post(csrf,path,hidden('action','resend'),'Resend verification')) +
      post(csrf,path,hidden('action','profile') + field('Display name','name',user.name,{required:true}), 'Save account details') +
      `<div class="actions">${button('Membership','/member','outline')}${button('Reset password','/forgot','outline')}${user.role !== 'user' ? button('Administration','/admin','outline') : ''}</div>` +
      '<br>' + post(csrf,'/logout','','Sign out'));
    return true;
  }
  if (!signedIn(ctx)) return true;
  if (path === '/invite') {
    const data = method === 'POST' ? await form(ctx) : url.searchParams;
    const raw = value(data,'token',100,true);
    if (method === 'GET') {
      html(ctx,simple('Redeem your invitation',post(csrf,path,hidden('token',raw),'Redeem invitation')),{title:'Membership invitation',privatePage:true});
    } else if (method === 'POST') {
      store.transaction(() => {
        const invite = store.get('SELECT * FROM invitations WHERE token=? AND email=? AND expires>? AND used_at IS NULL',digest(raw),user.email,now());
        if (!invite || store.settings('membership_mode','application') !== 'invitation') fail(400,'This invitation is invalid or has expired.');
        store.run('UPDATE invitations SET used_at=CURRENT_TIMESTAMP WHERE token=?',digest(raw));
        activate(store,user.id);
      });
      redirect(ctx,'/member');
    } else return false;
    return true;
  }
  if (path === '/member/profile') {
    if (!memberGuard(ctx)) return true;
    if (method === 'POST') {
      const bio = value(await form(ctx),'bio',1500);
      store.run('INSERT INTO profiles(user_id,bio) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET bio=excluded.bio',user.id,bio);
      return redirect(ctx,path), true;
    }
    const profile = store.get('SELECT bio FROM profiles WHERE user_id=?',user.id);
    memberPage(ctx,'My Profile',`<h2>${e(user.name)}</h2>` + post(csrf,path,area('About you','bio',profile?.bio),'Save profile'));
    return true;
  }
  if (path === '/member') {
    const mode = store.settings('membership_mode','application');
    const application = store.get('SELECT * FROM applications WHERE user_id=?',user.id);
    if (method === 'POST') {
      const data = await form(ctx);
      if (membership?.status === 'suspended' || memberActive(membership)) fail(409,'This account cannot submit a new membership request.');
      if (mode === 'open') {
        store.transaction(() => activate(store,user.id));
      } else if (['application','paid'].includes(mode)) {
        const statement = value(data,'statement',4000,true);
        store.transaction(() => {
          if (store.get('SELECT 1 FROM applications WHERE user_id=?',user.id)) fail(409,'An application is already on file.');
          store.run('INSERT INTO applications(user_id,statement) VALUES (?,?)',user.id,statement);
          store.metric('membership applications');
          store.mail(user.email,'Circle application received','Your application to The Builder’s Circle has been received.');
          const adminEmail = store.settings('notification_email');
          if (adminEmail) store.mail(adminEmail,'New Circle application','Open the membership module to review the new application.');
        });
      } else fail(409,'Membership requires a valid invitation.');
      return redirect(ctx,path), true;
    }
    if (!canAccess('member',user,membership)) {
      const state = membership?.status === 'suspended' ? 'Your membership is suspended.' :
        membership?.payment_status === 'pending' ? 'Your application was approved. Payment is pending.' :
        application ? `Your application status is ${application.status}.` :
          mode === 'invitation' ? 'Access is by invitation. Follow the link sent to your verified email address.' : '';
      const applicationForm = !state && (mode === 'open' ? post(csrf,path,'','Activate membership') :
        post(csrf,path,area('What are you building, and what would you like to develop in the Circle?','statement','',true),'Submit application'));
      html(ctx,simple('Membership access', (state ? notice(state) : '') + (applicationForm || '') + button('About the Circle','/circle','outline'),'The Builder’s Circle'),
        {title:'Membership access',privatePage:true});
    } else {
      const updates = store.all(`SELECT title,slug,kind FROM entries WHERE status='published' AND datetime(published_at)<=datetime('now')
        AND kind IN ('teachings','sessions','announcements','resources') AND access!='admin' ORDER BY datetime(published_at) DESC LIMIT 8`);
      const upcoming = store.all(`SELECT title,slug,starts FROM events WHERE status='published' AND datetime(starts)>=datetime('now') ORDER BY starts LIMIT 4`);
      const base = {teachings:'teachings',sessions:'sessions',resources:'library',announcements:'announcements'};
      memberPage(ctx,'Member overview',notice(`Membership status: active${membership?.expires ? ' · Expires ' + date(membership.expires) : ''}`) +
        '<h2>Recent additions</h2>' + (updates.length ? `<ul>${updates.map(item => `<li><a href="/member/${base[item.kind]}/${item.slug}">${e(item.title)}</a></li>`).join('')}</ul>` : empty('No new member content has been published.')) +
        '<h2>Upcoming events</h2>' + (upcoming.length ? `<ul>${upcoming.map(item => `<li><a href="/events/${item.slug}">${e(item.title)}</a> · ${date(item.starts)}</li>`).join('')}</ul>` : empty('There are no upcoming events.')));
    }
    return true;
  }
  return false;
}
export function activate(store,userId) {
  const previous = store.get('SELECT * FROM memberships WHERE user_id=?',userId);
  if (previous?.status === 'suspended') fail(409,'A suspended membership requires administrator review.');
  store.run(`INSERT INTO memberships(user_id,status) VALUES (?,'active')
    ON CONFLICT(user_id) DO UPDATE SET status='active',payment_status='not_required',expires=NULL,updated_at=CURRENT_TIMESTAMP`,userId);
  if (!memberActive(previous)) store.metric('membership conversions');
}
