import { NextRequest } from 'next/server';
import { forwardToGateway } from '@/lib/apiProxy';

export async function POST(req: NextRequest) {
  return forwardToGateway('/api/visits/confirm', req);
}
