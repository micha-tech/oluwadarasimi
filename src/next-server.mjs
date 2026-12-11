import { randomBytes } from 'node:crypto';
import next from 'next';
import { loadConfig, root } from './config.mjs';
import { createPlatform } from './server.mjs';
import { withPage } from './page-context.mjs';
import { pageMetadata } from './views.mjs';

const dev = process.argv.includes('--dev');
const config = loadConfig();
const app = next({ dev, dir: root, hostname: config.host, port: config.port });
await app.prepare();
const frameworkRequest = app.getRequestHandler();

function documentPolicy(nonce) {
  return [
    "default-src 'none'",
    `script-src 'self' 'nonce-${nonce}'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: http: data:",
    "font-src 'self'",
    "media-src 'self'",
    `connect-src 'self'${dev ? ' ws: wss:' : ''}`,
    "frame-src https://www.youtube-nocookie.com https://www.instagram.com https://www.tiktok.com",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'"
  ].join('; ');
}

async function renderPage(ctx, result) {
  const { req, res } = ctx;
  const nonce = randomBytes(18).toString('base64');
  const policy = documentPolicy(nonce);
  req.headers['content-security-policy'] = policy;
  res.setHeader('Content-Security-Policy', policy);
  res.setHeader('Cache-Control', 'private, no-store');
  res.statusCode = result.status;
  if (result.status !== 200) {
    // Next renders these error documents as ordinary pages. Preserve the
    // platform status when Next's middleware resets the response to 200.
    const writeHead = res.writeHead;
    res.writeHead = function (status, ...args) {
      return writeHead.call(this, status === 200 ? result.status : status, ...args);
    };
  }
  if (req.method === 'HEAD') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end();
    return;
  }
  // The platform has already consumed and validated writes. Render their
  // result as a document; this is not a Next Server Action request.
  if (req.method !== 'GET') {
    req.method = 'GET';
    for (const header of ['content-type', 'content-length', 'transfer-encoding', 'next-action']) {
      delete req.headers[header];
    }
  }
  const page = {
    markup: result.markup,
    path: ctx.url.pathname,
    siteUrl: config.siteUrl,
    metadata: pageMetadata(ctx, result.options),
    user: ctx.user && { staff: ctx.user.role !== 'user' },
    nonce
  };
  await withPage(page, () => frameworkRequest(req, res));
}

const { server } = createPlatform(config, { renderPage, frameworkRequest });
server.listen(config.port, config.host, () => {
  console.log(`The Builder · http://${config.host}:${server.address().port}`);
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(() => process.exit(0)));
}
