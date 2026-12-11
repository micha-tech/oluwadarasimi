import { NextResponse } from 'next/server';

export function proxy(request) {
  if (request.method === 'GET' || request.method === 'HEAD') return NextResponse.next();

  // The persistent Node server handles writes before Next sees them. A direct
  // request to the hosted Next runtime has no writable platform database.
  return new NextResponse('Online submissions are currently unavailable.', {
    status: 503,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}
