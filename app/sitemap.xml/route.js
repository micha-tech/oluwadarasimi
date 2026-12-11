import { hostedOrigin, hostedStore } from '../../src/hosted-public.mjs';
import { sitemapXml } from '../../src/public-pages.mjs';

export const dynamic = 'force-dynamic';

export function GET() {
  return new Response(sitemapXml(hostedOrigin(), hostedStore()), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' }
  });
}
