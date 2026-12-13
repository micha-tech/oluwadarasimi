import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { loadConfig } from './config.mjs';
import { openStore } from './store.mjs';
import { digest, expiry, now } from './security.mjs';
import { eventDate } from './events.mjs';
import { link } from './views.mjs';

export function queueReminders(store, config) {
  return store.transaction(() => {
    const rows = store.all(`SELECT r.id,r.email,e.title,e.slug,e.starts,e.online_url FROM registrations r
      JOIN events e ON e.id=r.event_id LEFT JOIN event_reminders sent ON sent.registration_id=r.id
      WHERE r.status='confirmed' AND e.status='published' AND sent.registration_id IS NULL AND e.starts>? AND e.starts<=?`,
      now(),expiry(24));
    for (const row of rows) {
      store.run('INSERT INTO event_reminders(registration_id) VALUES (?)',row.id);
      const venue = link(row.online_url);
      store.mail(row.email,'Event reminder · ' + row.title,`${row.title}\n${eventDate(row.starts)}\n${venue || config.siteUrl + '/events/' + row.slug}`);
    }
    return rows.length;
  });
}
export function resendProvider(config) {
  return async row => {
    const response = await fetch('https://api.resend.com/emails',{
      method:'POST', signal:AbortSignal.timeout(12000),
      headers:{Authorization:'Bearer ' + config.mailKey,'Content-Type':'application/json',
        'Idempotency-Key':'builder/' + digest(config.siteUrl + ':' + row.id + ':' + row.created_at + ':' + row.recipient)},
      body:JSON.stringify({from:config.mailFrom,to:[row.recipient],subject:row.subject,text:row.body,
        ...(row.reply_to ? {reply_to:row.reply_to} : {})})
    });
    const accepted = response.ok;
    await response.body?.cancel();
    if (!accepted) throw new Error('Email provider returned HTTP ' + response.status);
  };
}
export async function deliverOutbox(store,send) {
  const rows = store.all(`SELECT m.* FROM outbox m WHERE sent_at IS NULL
    AND (kind='transactional' OR EXISTS(SELECT 1 FROM subscribers s WHERE s.email=m.recipient AND s.active=1))
    ORDER BY (last_error IS NOT NULL),id LIMIT 50`);
  for (const row of rows) {
    if (row.kind === 'marketing' && !store.get('SELECT 1 FROM subscribers WHERE email=? AND active=1',row.recipient)) continue;
    try {
      await send(row);
      store.run('UPDATE outbox SET sent_at=CURRENT_TIMESTAMP,last_error=NULL,body=\'\' WHERE id=?',row.id);
    } catch (error) {
      store.run('UPDATE outbox SET last_error=? WHERE id=?',String(error.message).slice(0,200),row.id);
    }
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = loadConfig();
  if (!config.mailKey || !config.mailFrom) throw new Error('Set RESEND_API_KEY and MAIL_FROM before starting the mail worker.');
  const store = openStore(config);
  const send = resendProvider(config);
  do {
    queueReminders(store,config);
    await deliverOutbox(store,send);
    if (process.argv.includes('--watch')) await sleep(35000);
  } while (process.argv.includes('--watch'));
  store.database.close();
}
