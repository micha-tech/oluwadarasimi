import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';

test('a standard Next.js deployment renders the public site without the custom server', { timeout: 30000 }, async t => {
  const child = spawn(process.execPath, [
    'node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','0'
  ], {
    env: {
      ...process.env, SITE_URL: '', VERCEL_PROJECT_PRODUCTION_URL: 'builder.example.test',
      NEXT_TELEMETRY_DISABLED: '1', AUDIT_REGISTRATION_OPEN:'1',
      AUDIT_FORM_URL:'https://forms.example.test/january', AUDIT_PRIVACY_NOTICE:'Test privacy', AUDIT_TERMS:'Test terms'
    },
    stdio: ['ignore','pipe','pipe']
  });
  let logs = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { logs += chunk; });
  t.after(async () => {
    if (child.exitCode === null) {
      const closed = once(child,'close');
      child.kill('SIGTERM');
      await closed;
    }
  });

  let origin;
  for (let attempt = 0; attempt < 120; attempt++) {
    const ready = logs.match(/Local:\s+http:\/\/(?:127\.0\.0\.1|localhost):(\d+)/);
    if (ready && ready[1] !== '0') {
      origin = 'http://127.0.0.1:' + ready[1];
      break;
    }
    if (child.exitCode !== null) break;
    await new Promise(resolve => setTimeout(resolve,100));
  }
  assert.ok(origin, logs || 'Standard Next.js server did not start.');
  const get = path => fetch(origin + path, { redirect: 'manual' });

  const home = await get('/');
  assert.equal(home.status,200);
  const html = await home.text();
  assert.match(html, /class="home-page"/);
  assert.match(html, /Build People/);
  assert.match(html, /portrait-cream-1024\.webp/);
  assert.match(html, /portrait-story-profile\.webp/);
  assert.match(html, /ant-btn/);
  assert.match(html, /rel="canonical" href="https:\/\/builder\.example\.test\//);
  assert.doesNotMatch(html, /action="\/subscribe"/);
  for (const path of ['/about','/circle','/journal','/resources','/events?view=calendar','/media','/privacy']) {
    assert.equal((await get(path)).status,200,path);
  }
  assert.equal((await get('/missing')).status,404);
  const audit = await (await get('/personal-audit')).text();
  assert.match(audit,/https:\/\/forms\.example\.test\/january/);
  assert.doesNotMatch(audit, /name="_csrf"/);
  assert.equal((await get('/thank-you')).status,404);
  assert.equal((await get('/assets/portrait-hero.webp')).headers.get('content-type'),'image/webp');
  assert.match(await (await get('/contact')).text(),/Online enquiries are currently unavailable/);
  assert.match(await (await get('/admin')).text(),/Administration is unavailable/);
  assert.match(await (await get('/robots.txt')).text(),/https:\/\/builder\.example\.test\/sitemap\.xml/);
  assert.match(await (await get('/sitemap.xml')).text(),/<loc>https:\/\/builder\.example\.test\/about<\/loc>/);

  const post = await fetch(origin + '/subscribe',{
    method: 'POST', body: new URLSearchParams({ email: 'fixture@example.test', consent: '1' })
  });
  assert.equal(post.status,503);
  assert.match(await post.text(),/currently unavailable/);
});
