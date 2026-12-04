import { GenericReq, GenericRes, handleAiStatus, sendJson } from '../_lib/aiCore.js';

export default async function handler(req: GenericReq, res: GenericRes): Promise<void> {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }
  await handleAiStatus(req, res);
}
