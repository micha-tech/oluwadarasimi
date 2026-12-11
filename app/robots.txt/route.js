import { hostedOrigin } from '../../src/hosted-public.mjs';
import { robotsText } from '../../src/public-pages.mjs';

export const dynamic = 'force-dynamic';

export function GET() {
  return new Response(robotsText(hostedOrigin()), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  });
}
