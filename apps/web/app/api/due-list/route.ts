import { NextRequest } from 'next/server';
import { forwardToGateway } from '@/lib/apiProxy';

export async function GET(req: NextRequest) {
  const search = req.nextUrl.search;
  return forwardToGateway(`/api/due-list${search}`, req);
}
