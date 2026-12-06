import { NextRequest } from 'next/server';
import { forwardToGateway } from '@/lib/apiProxy';

export async function GET(req: NextRequest) {
  return forwardToGateway('/api/reports/monthly', req);
}
