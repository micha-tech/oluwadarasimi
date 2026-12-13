import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

test('production Next.js renders Ant controls and preserves platform HTTP workflows', { timeout: 45000 }, async t => {
  const dataDir = mkdtempSync(join(tmpdir(), 'the-builder-next-'));
  const email = 'next-admin@example.test';
  const password = 'local-fixture-password-8420';
  const env = {
    ...process.env,
    HOST: '127.0.0.1',
    PORT: '0',
    SITE_URL: 'http://localhost',
    DATA_DIR: dataDir,
    ADMIN_EMAIL: email,
    ADMIN_PASSWORD: password,
    S3_BUCKET: '',
    AUDIT_REGISTRATION_OPEN:'1',
    AUDIT_FORM_URL:'',
    AUDIT_PRIVACY_NOTICE:'A test-only privacy notice',
    AUDIT_TERMS:'A test-only terms notice',
    AUDIT_NOTICE_VERSION:'fixture-v1',
    AUDIT_REPLY_TO:'replies@example.test',
    MAIL_FROM:'sender@example.test',
    RESEND_API_KEY:'fixture-no-delivery',
    NEXT_TELEMETRY_DISABLED: '1'
  };
  delete env.NODE_ENV;
  const child = spawn(process.execPath, ['src/next-server.mjs'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let logs = '';
  child.stdout.on('data', chunk => { logs += chunk; });
  child.stderr.on('data', chunk => { logs += chunk; });
  t.after(async () => {
    if (child.exitCode === null) {
      const closed = once(child, 'close');
      child.kill('SIGTERM');
      await closed;
    }
    rmSync(dataDir, { recursive: true, force: true });
  });

  let origin;
  for (let attempt = 0; attempt < 150; attempt++) {
    const url = logs.match(/The Builder · (http:\/\/127\.0\.0\.1:\d+)/)?.[1];
    if (url) { origin = url; break; }
    if (child.exitCode !== null) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(origin, logs || 'The Next.js server did not start. Run npm run build first.');

  const cookies = new Map();
  async function request(path, options = {}) {
    const headers = new Headers(options.headers);
    headers.set('cookie', [...cookies].map(([name, value]) => name + '=' + value).join('; '));
    const response = await fetch(origin + path, { ...options, headers, redirect: 'manual' });
    for (const header of response.headers.getSetCookie()) {
      const [name, value] = header.split(';')[0].split('=');
      if (value) cookies.set(name, value);
      else cookies.delete(name);
    }
    return response;
  }
  const submit = (path, data) => request(path, {
    method: 'POST', body: new URLSearchParams({ ...data, _csrf: cookies.get('builder_csrf') || '' })
  });

  const home = await request('/');
  assert.equal(home.status, 200);
  assert.match(home.headers.get('content-security-policy'), /script-src 'self' 'nonce-[^']+'/);
  const homepage = await home.text();
  assert.match(homepage, /class="home-page"/);
  assert.match(homepage, /Build People/);
  assert.match(homepage, /ant-btn/);
  assert.match(homepage, /id="antd-cssinjs"/);
  assert.match(homepage, /rel="canonical" href="http:\/\/localhost\//);
  assert.match(homepage, /<script[^>]*nonce=/);
  const stylesheet = homepage.match(/href="(\/_next\/[^"]+\.css)"/)?.[1];
  assert.ok(stylesheet, 'Expected a Next.js compiled stylesheet.');
  const css = await (await request(stylesheet)).text();
  assert.match(css, /\.site-container/);
  assert.match(css, /\.grid-cols-2/);

  const audit = await request('/personal-audit');
  assert.equal(audit.status,200);
  assert.match(await audit.text(), /Register my interest/);
  const submitted = await submit('/personal-audit',{first_name:'Ada',email:'applicant@example.test',programme:'1'});
  assert.equal(submitted.status,303);
  assert.equal(submitted.headers.get('location'),'/thank-you');
  assert.match(await (await request('/thank-you')).text(),/Your interest has been recorded/);

  const restrictions = await request('/admin');
  assert.equal(restrictions.status, 303);
  const loginPage = await (await request('/login')).text();
  assert.match(loginPage, /type="password"/);
  assert.match(loginPage, /ant-input/);
  assert.match(loginPage, /name="_csrf" value="[\w-]{43}"/);
  assert.match(loginPage, /Member access/);
  assert.equal((await submit('/login', { email, password: 'wrong' })).status, 401);

  const login = await submit('/login', { email, password, next: '/admin' });
  assert.equal(login.status, 303);
  assert.equal(login.headers.get('location'), '/admin');
  assert.ok(cookies.has('builder_session'));
  assert.match(await (await request('/admin')).text(), /Platform overview/);

  const article = await submit('/admin/journal/new', {
    title: 'Next migration fixture', body: 'Original text', access: 'public', status: 'published'
  });
  assert.equal(article.status, 303);
  assert.match(await (await request('/journal/next-migration-fixture')).text(), /Original text/);
  assert.match(await (await request('/sitemap.xml')).text(), /next-migration-fixture/);

  const upload = new FormData();
  upload.set('_csrf', cookies.get('builder_csrf'));
  upload.set('file', new Blob(['%PDF-1.7\nfixture']), 'fixture.pdf');
  const uploaded = await request('/admin/uploads', { method: 'POST', body: upload });
  assert.equal(uploaded.status, 303);
  const asset = new URL(uploaded.headers.get('location'), origin).searchParams.get('uploaded');
  assert.equal((await request('/admin/assets/' + asset, { headers: { Range: 'bytes=0-7' } })).status, 206);

  assert.equal((await submit('/logout', {})).status, 303);
  assert.equal((await request('/admin/assets/' + asset)).status, 404);
  assert.equal((await request('/missing')).status, 404);
  assert.equal((await submit('/subscribe', { email: 'reader@example.test' })).status, 422);
  assert.match(await (await submit('/subscribe', { email: 'reader@example.test', consent: '1' })).text(), /Subscription received/);
  assert.doesNotMatch(logs, /Page rendering failed|Request failed/);
});
