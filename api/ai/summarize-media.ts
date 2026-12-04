import { GenericReq, GenericRes, handleAiSummarizeMedia, sendJson } from '../_lib/aiCore.js';

export default async function handler(req: GenericReq, res: GenericRes): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }
  await handleAiSummarizeMedia(req, res);
}
