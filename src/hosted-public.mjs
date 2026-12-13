import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createStore, loadMigrations } from './database.mjs';
import { content, publicKinds } from './content.mjs';
import { events } from './events.mjs';
import { communications } from './communications.mjs';
import { html, HttpError } from './http.mjs';
import { publicRoute } from './public-pages.mjs';
import { launchSettings } from './launch-copy.mjs';
import { personalAudit } from './personal-audit.mjs';
import { button, notice, pageMetadata, simple } from './views.mjs';

let publicStore;

export function hostedStore() {
  publicStore ??= createStore(new DatabaseSync(':memory:'), loadMigrations(join(process.cwd(), 'migrations')), { analytics: false });
  return publicStore;
}

export function hostedOrigin() {
  const hosted = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  return new URL(process.env.SITE_URL || (hosted ? 'https://' + hosted : 'http://localhost:3000')).origin;
}

const unavailable = {
  contact: ['Get in touch', 'Online enquiries are currently unavailable.'],
  login: ['Member access', 'Online account access is currently unavailable.'],
  register: ['Create an account', 'Online registration is currently unavailable.'],
  account: ['My account', 'Online account access is currently unavailable.'],
  member: ['Membership access', 'Online membership services are currently unavailable.'],
  admin: ['Administration', 'Administration is unavailable on this deployment.'],
  forgot: ['Reset your password', 'Online account access is currently unavailable.'],
  reset: ['Reset your password', 'Online account access is currently unavailable.'],
  verify: ['Verify your email', 'Online account access is currently unavailable.'],
  invite: ['Membership invitation', 'Online membership services are currently unavailable.']
};

export async function hostedPage(segments = [], query = {}) {
  const [section] = segments;
  const siteUrl = hostedOrigin();
  const url = new URL('/' + segments.map(encodeURIComponent).join('/'), siteUrl);
  for (const [key, values] of Object.entries(query)) {
    for (const value of Array.isArray(values) ? values : [values]) {
      if (value !== undefined) url.searchParams.append(key, value);
    }
  }
  const ctx = {
    config: { siteUrl, publicOnly: true, ...launchSettings() },
    url, method: 'GET', renderPage: true,
    store: hostedStore(), user: null, membership: null
  };
  try {
    if (Object.hasOwn(unavailable,section)) {
      const [title, text] = unavailable[section];
      html(ctx,simple(title,notice(text) + button('Return to the homepage','/','outline')),{title,privatePage:true});
    } else {
      const handled = (section !== 'robots.txt' && section !== 'sitemap.xml' && publicRoute(ctx)) ||
        await personalAudit(ctx) ||
        (section === 'privacy' && await communications(ctx)) ||
        (section === 'events' && segments[1] !== 'cancel' && await events(ctx)) ||
        (publicKinds.includes(section) && content(ctx));
      if (!handled) return null;
    }
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) return null;
    throw error;
  }
  return {
    path: url.pathname, siteUrl, user: null, markup: ctx.page.markup,
    metadata: pageMetadata(ctx, ctx.page.options)
  };
}
