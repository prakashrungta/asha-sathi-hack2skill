import { NextResponse } from 'next/server';

const GATEWAY_URL = process.env.GATEWAY_URL || process.env.NEXT_PUBLIC_GATEWAY_HTTP_URL || 'http://localhost:8080';

export async function forwardToGateway(pathname: string, req?: Request) {
  const url = `${GATEWAY_URL}${pathname}`;
  try {
    const init: RequestInit = {
      method: req ? req.method : 'GET',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store'
    };

    if (req && req.method !== 'GET' && req.method !== 'HEAD') {
      const body = await req.json().catch(() => ({}));
      init.body = JSON.stringify(body);
    }

    const res = await fetch(url, init);
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Gateway connection error' }, { status: 502 });
  }
}
