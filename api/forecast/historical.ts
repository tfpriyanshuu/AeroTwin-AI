import type { IncomingMessage, ServerResponse } from 'node:http';
import { forwardToCloudRun } from '../_lib/cloudRunProxy.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await forwardToCloudRun({
    req,
    res,
    allowedMethod: 'GET',
    upstreamPath: '/api/forecast/historical',
  });
}
